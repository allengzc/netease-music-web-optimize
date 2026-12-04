import { computed, reactive, watch } from 'vue'

import { getLyric, getPrivateFm, getSongUrl } from '~/utils/api'
import type { Track } from '~/utils/api'
import { findActiveLine, parseLyric } from '~/utils/lyric'
import type { LyricLine } from '~/utils/lyric'
import { levelLabel, levelRank } from '~/utils/quality'
import { resolveSongUrl } from '~/utils/resolver'
import { settings } from './useSettings'
import { toast } from './useToast'

export const PLAY_MODES = [
  { key: 'sequence', label: '顺序播放', icon: 'sequence', help: '最后一首播完停止' },
  { key: 'order', label: '列表循环', icon: 'repeat', help: '最后一首播完回到开头' },
  { key: 'repeatOne', label: '单曲循环', icon: 'repeatOne', help: '重复播放当前歌曲' },
  { key: 'shuffle', label: '随机播放', icon: 'shuffle', help: '按队列显示的随机顺序播放' },
] as const
export type PlayMode = typeof PLAY_MODES[number]['key']

interface AudioSource {
  url: string
  br: number
  level: string
  format: string
  source: 'official' | 'resolver'
}

const URL_TTL = 8 * 60 * 1000
const QUEUE_KEY = 'ncw:queue:v1'
const POSITION_KEY = 'ncw:playback:v1'
const urlCache = new Map<number, { data: AudioSource, expires: number }>()
const sourcePreference = computed(() => JSON.stringify([
  settings.level, settings.resolverEnabled, settings.resolverUrl, settings.resolverLevel,
]))

export const player = reactive({
  queue: [] as Track[],
  index: -1,
  playing: false,
  loading: false,
  wantsPlay: false,
  error: '',
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  mode: 'order' as PlayMode,
  session: 'library' as 'library' | 'radio',
  lyric: [] as LyricLine[],
  lyricLoading: false,
  lyricError: false,
  currentLevel: '',
  currentBr: 0,
  format: '',
  source: '' as '' | 'official' | 'resolver',
  shuffleOrder: [] as number[],
})

export const radio = reactive({ loading: false, error: '' })

export const currentTrack = computed(() => player.queue[player.index] ?? null)
export const playbackOrder = computed(() => player.mode === 'shuffle'
  ? player.shuffleOrder
  : player.queue.map((_, index) => index))
export const upNextIndex = computed(() => {
  const index = adjacentIndex(1)
  return index === player.index ? -1 : index
})
export const canNext = computed(() => upNextIndex.value >= 0 || (player.session === 'radio' && !radio.loading))
export const canPrevious = computed(() => {
  const previous = adjacentIndex(-1)
  return previous >= 0 && previous !== player.index && player.index >= 0
})
export const lyricOffset = computed(() => settings.lyricOffsets[currentTrack.value?.id ?? 0] ?? 0)
export const activeLyricIndex = computed(() => findActiveLine(player.lyric, player.currentTime + lyricOffset.value))
const activeMode = computed(() => PLAY_MODES.find(mode => mode.key === player.mode) ?? PLAY_MODES[1])
export const modeLabel = computed(() => activeMode.value.label)
export const qualityLabel = computed(() => levelLabel(player.currentLevel, player.currentBr))
export const playbackStatus = computed(() => {
  if (player.error)
    return '播放未就绪'
  if (player.loading)
    return '载入中'
  if (player.playing)
    return '正在播放'
  if (player.session === 'radio' && radio.loading && player.wantsPlay)
    return '正在获取推荐'
  return currentTrack.value ? '已暂停' : '待机'
})

let audio: HTMLAudioElement | null = null
let selection = 0
let audioSelection = -1
let lyricRequest = 0
let playAttempt = 0
let lastVolume = 0.8
let libraryMode: PlayMode = 'order'
let radioRequest: AbortController | null = null

function hasSource(): boolean {
  return audioSelection === selection && Boolean(audio?.hasAttribute('src'))
}

function getAudio(): HTMLAudioElement {
  if (audio)
    return audio
  const element = new Audio()
  element.preload = 'auto'
  element.volume = player.volume

  element.addEventListener('timeupdate', () => {
    if (hasSource())
      player.currentTime = element.currentTime
  })
  element.addEventListener('durationchange', () => {
    if (hasSource())
      player.duration = Number.isFinite(element.duration) ? element.duration : 0
  })
  element.addEventListener('pause', () => {
    if (hasSource() && element.paused && !element.ended) {
      player.playing = false
      player.loading = false
      player.wantsPlay = false
    }
  })
  element.addEventListener('waiting', () => {
    if (hasSource() && player.wantsPlay)
      player.loading = true
  })
  element.addEventListener('playing', () => {
    if (hasSource() && !element.paused) {
      player.playing = true
      player.loading = false
    }
  })
  element.addEventListener('ended', () => {
    if (hasSource() && element.ended)
      handleEnded()
  })
  element.addEventListener('error', () => {
    if (hasSource() && element.error) {
      const track = currentTrack.value
      if (track)
        urlCache.delete(track.id)
      fail('音频暂时无法播放，请重试')
    }
  })

  audio = element
  return element
}

function resetTrackState(): void {
  audioSelection = -1
  if (audio?.hasAttribute('src')) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  Object.assign(player, {
    playing: false,
    loading: false,
    wantsPlay: false,
    error: '',
    currentTime: 0,
    duration: 0,
    lyric: [],
    lyricLoading: false,
    lyricError: false,
    currentLevel: '',
    currentBr: 0,
    format: '',
    source: '',
  })
}

function updateMediaSession(track: Track | null): void {
  if (!navigator.mediaSession || typeof MediaMetadata === 'undefined')
    return
  navigator.mediaSession.metadata = track ? new MediaMetadata({
    title: track.name,
    artist: track.artists,
    album: track.album,
    artwork: track.cover ? [{ src: `${track.cover}?param=512y512`, sizes: '512x512' }] : [],
  }) : null
}

function bindMediaSessionHandlers(): void {
  const session = navigator.mediaSession
  if (!session)
    return
  function bind(action: MediaSessionAction, handler: MediaSessionActionHandler): void {
    try {
      session.setActionHandler(action, handler)
    }
    catch {}
  }
  bind('play', () => { void resume() })
  bind('pause', pause)
  bind('nexttrack', () => { void next() })
  bind('previoustrack', () => { void prev() })
  bind('seekto', ({ seekTime }) => {
    if (seekTime !== undefined)
      seek(seekTime)
  })
}

function fail(message: string): void {
  player.playing = false
  player.loading = false
  player.wantsPlay = false
  if (player.error !== message)
    toast(message, 'warn')
  player.error = message
}

async function startAudio(token: number): Promise<void> {
  const element = getAudio()
  const attempt = ++playAttempt
  try {
    await element.play()
  }
  catch (error) {
    if (token !== selection || attempt !== playAttempt || !player.wantsPlay || player.error)
      return
    fail(error instanceof DOMException && error.name === 'NotAllowedError'
      ? '浏览器暂停了自动播放，请点击播放继续'
      : '音频暂时无法播放，请重试')
  }
}

function handleEnded(): void {
  player.playing = false
  player.loading = false
  if (!player.wantsPlay)
    return
  if (player.session === 'radio') {
    void next()
  }
  else if (player.mode === 'repeatOne' || (player.queue.length === 1 && player.mode !== 'sequence')) {
    seek(0)
    void resume()
  }
  else if (canNext.value) {
    void next()
  }
  else {
    pause()
  }
}

export async function loadCurrentLyric(): Promise<void> {
  const track = currentTrack.value
  if (!track)
    return
  const token = selection
  const request = ++lyricRequest
  player.lyricLoading = true
  player.lyricError = false
  try {
    const { lrc, translation } = await getLyric(track.id)
    if (token === selection && request === lyricRequest)
      player.lyric = parseLyric(lrc, translation)
  }
  catch {
    if (token === selection && request === lyricRequest)
      player.lyricError = true
  }
  finally {
    if (token === selection && request === lyricRequest)
      player.lyricLoading = false
  }
}

async function resolveUrl(track: Track): Promise<AudioSource | null> {
  const cached = urlCache.get(track.id)
  if (cached && cached.expires > Date.now())
    return cached.data

  const preference = sourcePreference.value
  const { level, resolverEnabled, resolverUrl, resolverLevel } = settings
  let best: AudioSource | null = null
  let officialFailed = false
  try {
    const official = await getSongUrl(track.id, level)
    if (official.url && official.code === 200) {
      best = {
        url: official.url,
        br: official.br,
        level: official.level,
        format: official.type,
        source: 'official',
      }
    }
  }
  catch {
    officialFailed = true
  }

  if (resolverEnabled && (!best || levelRank(best.level) < levelRank(resolverLevel))) {
    const resolved = await resolveSongUrl(resolverUrl, track.id, resolverLevel)
    if (resolved?.url) {
      best = {
        url: resolved.url,
        br: 0,
        level: resolved.level ?? resolverLevel,
        format: '',
        source: 'resolver',
      }
    }
  }

  if (best && preference === sourcePreference.value) {
    urlCache.delete(track.id)
    urlCache.set(track.id, { data: best, expires: Date.now() + URL_TTL })
    const oldest = urlCache.keys().next().value
    if (urlCache.size > 300 && oldest !== undefined)
      urlCache.delete(oldest)
  }
  if (!best && officialFailed)
    throw new Error('播放地址加载失败')
  return best
}

async function loadTrack(index: number, autoplay: boolean, skips: number, position = 0): Promise<void> {
  const track = player.queue[index]
  if (!track)
    return

  cancelRadioRequest()
  const token = ++selection
  resetTrackState()
  player.index = index
  player.currentTime = position
  player.loading = true
  player.wantsPlay = autoplay
  updateMediaSession(track)
  void loadCurrentLyric()

  try {
    const resolved = await resolveUrl(track)
    if (token !== selection)
      return
    if (!resolved) {
      if (skips > 0 && player.wantsPlay && upNextIndex.value >= 0) {
        toast(`《${track.name}》暂无可播放音源，已跳过`, 'warn')
        await loadTrack(upNextIndex.value, true, skips - 1)
      }
      else {
        fail('暂无可播放音源，可能受账号或版权限制')
      }
      return
    }

    player.currentLevel = resolved.level
    player.currentBr = resolved.br
    player.format = resolved.format
    player.source = resolved.source

    const element = getAudio()
    audioSelection = token
    element.src = resolved.url
    if (position > 0)
      element.currentTime = position
    if (player.wantsPlay)
      await startAudio(token)
    else
      player.loading = false
  }
  catch {
    if (token === selection)
      fail('播放地址加载失败，请重试')
  }
}

function adjacentIndex(direction: number): number {
  const order = playbackOrder.value
  if (!order.length)
    return -1
  const position = order.indexOf(player.index)
  if (position < 0)
    return order[0]
  const target = position + direction
  if (player.mode === 'sequence')
    return order[target] ?? -1
  return order[(target + order.length) % order.length]
}

function rebuildShuffle(anchor: number): void {
  const order = player.queue.map((_, index) => index).filter(index => index !== anchor)
  for (let position = order.length - 1; position > 0; position--) {
    const other = Math.floor(Math.random() * (position + 1))
    ;[order[position], order[other]] = [order[other], order[position]]
  }
  player.shuffleOrder = anchor >= 0 ? [anchor, ...order] : order
}

export function playAt(index: number): Promise<void> {
  return loadTrack(index, true, Math.min(3, player.queue.length - 1))
}

export function playQueue(tracks: Track[], start = 0, mode = libraryMode): void {
  if (!tracks.length)
    return
  const index = Math.max(0, Math.min(start, tracks.length - 1))
  player.session = 'library'
  radio.error = ''
  player.queue = [...tracks]
  player.mode = mode
  rebuildShuffle(index)
  void playAt(index)
}

function cancelRadioRequest(): void {
  if (radioRequest) {
    radioRequest.abort()
    radioRequest = null
    radio.loading = false
  }
}

async function loadRadio(start: boolean): Promise<void> {
  if (radioRequest)
    return
  const request = new AbortController()
  radioRequest = request
  radio.loading = true
  radio.error = ''
  const seen = new Set(start ? [] : player.queue.slice(-40).map(track => track.id))
  try {
    let batch: Track[] = []
    for (let attempt = 0; attempt < 2 && !batch.length; attempt++) {
      const incoming = await getPrivateFm(request.signal)
      if (radioRequest !== request)
        return
      batch = incoming.filter((track) => {
        if (seen.has(track.id))
          return false
        seen.add(track.id)
        return true
      })
    }
    if (!batch.length) {
      radio.error = '暂时没有新推荐，请稍后再试。'
      return
    }
    if (start) {
      player.session = 'radio'
      player.mode = 'sequence'
      player.queue = []
    }
    const nextIndex = player.queue.length
    player.queue.push(...batch)
    rebuildShuffle(nextIndex)
    radioRequest = null
    radio.loading = false
    await playAt(nextIndex)
  }
  catch {
    if (radioRequest === request)
      radio.error = '无法载入私人漫游，请检查网络后重试。'
  }
  finally {
    if (radioRequest === request) {
      radioRequest = null
      radio.loading = false
      if (!start && audio?.ended)
        pause()
      if (radio.error)
        toast(radio.error, 'warn')
    }
  }
}

export async function startRadio(): Promise<void> {
  if (player.session === 'radio' && currentTrack.value)
    await resume()
  else
    await loadRadio(true)
}

export function playTrackNow(track: Track): void {
  if (currentTrack.value?.id === track.id)
    void toggle()
  else
    playQueue([track])
}

function insertNext(track: Track): void {
  const index = player.index + 1
  player.queue.splice(index, 0, track)
  const order = player.shuffleOrder.map(item => item >= index ? item + 1 : item)
  order.splice(order.indexOf(player.index) + 1, 0, index)
  player.shuffleOrder = order
}

function detachQueueItem(index: number): Track {
  const [track] = player.queue.splice(index, 1)
  if (index < player.index)
    player.index--
  else if (index === player.index)
    player.index = -1
  player.shuffleOrder = player.shuffleOrder.filter(item => item !== index).map(item => item > index ? item - 1 : item)
  return track
}

export function moveToNext(index: number): void {
  if (!player.queue[index] || index === player.index || index === upNextIndex.value)
    return
  insertNext(detachQueueItem(index))
}

export function playNextUp(track: Track): void {
  const index = player.queue.findIndex((queued, position) => position !== player.index && queued.id === track.id)
  if (index >= 0)
    moveToNext(index)
  else
    insertNext(track)
  toast(currentTrack.value ? `下一首：${track.name}` : `已加入队列：${track.name}`)
}

function pause(): void {
  cancelRadioRequest()
  playAttempt++
  player.wantsPlay = false
  player.playing = false
  if (hasSource())
    player.loading = false
  audio?.pause()
}

async function resume(): Promise<void> {
  if (!currentTrack.value) {
    if (playbackOrder.value.length)
      await playAt(playbackOrder.value[0])
    return
  }
  if (player.loading && !hasSource()) {
    player.wantsPlay = true
    return
  }
  if (!hasSource() || audio?.error) {
    await loadTrack(player.index, true, 0, player.currentTime)
    return
  }
  if (audio && !audio.paused && !audio.ended)
    return
  if (audio?.ended && player.session === 'radio') {
    player.wantsPlay = true
    await next()
    return
  }
  if (audio?.ended)
    seek(0)
  player.error = ''
  player.wantsPlay = true
  await startAudio(selection)
}

export async function toggle(): Promise<void> {
  if (player.wantsPlay)
    pause()
  else
    await resume()
}

export async function next(): Promise<void> {
  if (upNextIndex.value >= 0)
    await playAt(upNextIndex.value)
  else if (player.session === 'radio')
    await loadRadio(false)
}

export async function prev(): Promise<void> {
  if (canPrevious.value)
    await playAt(adjacentIndex(-1))
}

export function seek(time: number): void {
  if (!audio || !hasSource() || !player.duration || !Number.isFinite(time))
    return
  const clamped = Math.max(0, Math.min(time, player.duration))
  audio.currentTime = clamped
  player.currentTime = clamped
}

export function seekLyric(time: number): void {
  seek(time - lyricOffset.value)
}

export function setLyricOffset(seconds: number): void {
  const track = currentTrack.value
  if (!track)
    return
  if (seconds === 0)
    delete settings.lyricOffsets[track.id]
  else
    settings.lyricOffsets[track.id] = Math.max(-10, Math.min(10, seconds))
}

export function setVolume(volume: number): void {
  if (!Number.isFinite(volume))
    return
  player.volume = Math.max(0, Math.min(1, volume))
  if (player.volume)
    lastVolume = player.volume
  if (audio)
    audio.volume = player.volume
  try {
    localStorage.setItem('ncw:volume', String(player.volume))
    localStorage.setItem('ncw:last-volume', String(lastVolume))
  }
  catch {}
}

export function toggleMute(): void {
  setVolume(player.volume > 0 ? 0 : lastVolume)
}

export function setMode(mode: PlayMode): void {
  if (player.session === 'radio' || player.mode === mode)
    return
  libraryMode = mode
  player.mode = mode
  if (mode === 'shuffle')
    rebuildShuffle(player.index)
}

export function removeFromQueue(index: number): void {
  if (player.queue[index] && index !== player.index)
    detachQueueItem(index)
}

function clearQueue(): void {
  cancelRadioRequest()
  selection++
  resetTrackState()
  player.queue = []
  player.index = -1
  player.shuffleOrder = []
  player.session = 'library'
  player.mode = libraryMode
  radio.error = ''
  updateMediaSession(null)
}

export function clearUpcoming(): void {
  const track = currentTrack.value
  if (!track) {
    clearQueue()
    return
  }
  cancelRadioRequest()
  player.queue = [track]
  player.index = 0
  rebuildShuffle(0)
  if (audio?.ended)
    pause()
}

watch(sourcePreference, () => urlCache.clear(), { flush: 'sync' })
watch(() => [player.playing, player.index] as const, ([playing, index]) => {
  if (navigator.mediaSession)
    navigator.mediaSession.playbackState = index < 0 ? 'none' : playing ? 'playing' : 'paused'
})

interface StoredQueue {
  revision: string
  tracks: Track[]
  shuffleOrder: number[]
}

interface StoredPosition {
  revision: string
  index: number
  time: number
  active: boolean
  session: 'library' | 'radio'
  mode: PlayMode
  libraryMode: PlayMode
}

function validMode(mode: unknown): mode is PlayMode {
  return PLAY_MODES.some(item => item.key === mode)
}

function restorePlayback(): void {
  try {
    const saved = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? 'null') as StoredQueue | null
    const position = JSON.parse(sessionStorage.getItem(POSITION_KEY) ?? 'null') as StoredPosition | null
    if (!saved || !position || saved.revision !== position.revision || !Array.isArray(saved.tracks) || !saved.tracks.length)
      return
    if (!saved.tracks.every(track => track && Number.isFinite(track.id) && typeof track.name === 'string' && Array.isArray(track.artistIds)))
      return
    const index = Number.isInteger(position.index) && position.index < saved.tracks.length ? Math.max(-1, position.index) : -1
    player.queue = saved.tracks
    player.session = position.session === 'radio' && index >= 0 ? 'radio' : 'library'
    if (validMode(position.libraryMode))
      libraryMode = position.libraryMode
    player.mode = player.session === 'radio' ? 'sequence' : validMode(position.mode) ? position.mode : libraryMode
    const order = saved.shuffleOrder
    if (Array.isArray(order) && order.length === saved.tracks.length && new Set(order).size === order.length && order.every(item => Number.isInteger(item) && item >= 0 && item < saved.tracks.length))
      player.shuffleOrder = order
    else
      rebuildShuffle(index)
    if (index >= 0)
      void loadTrack(index, position.active === true, 0, Number.isFinite(position.time) ? Math.max(0, position.time) : 0)
  }
  catch {}
}

function persistPlayback(): () => void {
  let revision = ''
  let dirty = true
  let timer: ReturnType<typeof setTimeout> | undefined

  function flush(): void {
    clearTimeout(timer)
    timer = undefined
    try {
      if (dirty) {
        revision = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        const queue: StoredQueue = { revision, tracks: player.queue, shuffleOrder: player.shuffleOrder }
        sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
        dirty = false
      }
      const position: StoredPosition = {
        revision, index: player.index, time: player.currentTime, active: player.wantsPlay,
        mode: player.mode, libraryMode, session: player.session,
      }
      sessionStorage.setItem(POSITION_KEY, JSON.stringify(position))
    }
    catch {}
  }

  function schedule(): void {
    timer ??= setTimeout(flush, 1000)
  }

  const stopQueue = watch(() => [player.queue.slice(), player.shuffleOrder], () => {
    dirty = true
    schedule()
  })
  const stopProgress = watch(() => [player.index, player.currentTime, player.wantsPlay, player.mode, player.session], schedule)
  function onHidden(): void {
    if (document.visibilityState === 'hidden')
      flush()
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', onHidden)
  return () => {
    flush()
    stopQueue()
    stopProgress()
    window.removeEventListener('pagehide', flush)
    document.removeEventListener('visibilitychange', onHidden)
  }
}

export function initPlayer(): () => void {
  bindMediaSessionHandlers()
  try {
    const stored = localStorage.getItem('ncw:volume')
    const remembered = Number(localStorage.getItem('ncw:last-volume'))
    if (remembered > 0 && remembered <= 1)
      lastVolume = remembered
    if (stored !== null)
      setVolume(Number(stored))
  }
  catch {}
  restorePlayback()
  return persistPlayback()
}
