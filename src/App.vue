<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'

import { getAccount, getUserPlaylists } from '~/utils/api'
import type { AccountInfo, Playlist } from '~/utils/api'
import { currentRoute, navigate, startRouter } from '~/utils/router'
import type { Route } from '~/utils/router'
import { canNext, canPrevious, initPlayer, next, player, prev, seek, setVolume, startRadio, toggle } from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import { toast } from '~/composables/useToast'
import PlayerBar from '~/components/PlayerBar.vue'
import SideBar from '~/components/SideBar.vue'
import NowPlaying from '~/components/NowPlaying.vue'
import Toasts from '~/components/Toasts.vue'
import TopBar from '~/components/TopBar.vue'
import AlbumView from '~/views/AlbumView.vue'
import ArtistView from '~/views/ArtistView.vue'
import DailyView from '~/views/DailyView.vue'
import HomeView from '~/views/HomeView.vue'
import MineView from '~/views/MineView.vue'
import PlaylistView from '~/views/PlaylistView.vue'
import QueueView from '~/views/QueueView.vue'
import SearchView from '~/views/SearchView.vue'
import SettingsView from '~/views/SettingsView.vue'
import SongView from '~/views/SongView.vue'
import ToplistView from '~/views/ToplistView.vue'

const account = ref<AccountInfo | null>(null)
const playlists = ref<Playlist[]>([])
const loadingPlaylists = ref(false)
const playlistError = ref(false)
let libraryRequest = 0

const showPlayer = computed(() => currentRoute.value.name === 'player' || currentRoute.value.name === 'radio')
const playerPanel = ref<'lyric' | 'record'>('lyric')
const queueRoute = computed(() => currentRoute.value.name === 'queue')
const queueReturnsToDeck = computed(() => queueRoute.value && history.state?.fromPlayer === true)
const browsingRoute = shallowRef<Route>({ name: 'home' })

const systemDark = ref(false)
const appEl = ref<HTMLElement | null>(null)
const mainEl = ref<HTMLElement | null>(null)
const scrollMemory = new Map<string, number>()
let restoreFocus: HTMLElement | null = null
let colorScheme: MediaQueryList | undefined
let stopRouter: (() => void) | undefined
let stopPlayer: (() => void) | undefined

const dark = computed(() => {
  if (settings.theme === 'dark')
    return true
  if (settings.theme === 'light')
    return false
  return systemDark.value
})

const themeStyle = computed(() => {
  const accent = !dark.value && settings.accent === '#e9b768' ? '#8b5919' : settings.accent
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(accent.slice(start, start + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  return {
    '--ncw-accent': accent,
    '--ncw-accent-soft': `${accent}23`,
    '--ncw-accent-strong': accent,
    '--ncw-on-accent': luminance > 0.179 ? '#090e0b' : '#fff',
    '--ncw-content-max': settings.contentWidth ? `${settings.contentWidth}px` : '100%',
  }
})

const viewKey = computed(() => {
  const r = browsingRoute.value
  switch (r.name) {
    case 'playlist':
    case 'song':
    case 'album':
    case 'artist':
      return `${r.name}-${r.id}`
    case 'search':
      return `search-${r.keyword}`
    case 'mine':
      return `mine-${r.tab}`
    default:
      return r.name
  }
})

const currentView = computed(() => {
  switch (browsingRoute.value.name) {
    case 'toplist': return ToplistView
    case 'playlist': return PlaylistView
    case 'song': return SongView
    case 'album': return AlbumView
    case 'artist': return ArtistView
    case 'search': return SearchView
    case 'mine': return MineView
    case 'daily': return DailyView
    case 'settings': return SettingsView
    default: return HomeView
  }
})

const viewProps = computed(() => {
  const r = browsingRoute.value
  switch (r.name) {
    case 'playlist':
    case 'song':
    case 'album':
    case 'artist':
      return { id: r.id }
    case 'search':
      return { keyword: r.keyword }
    case 'mine':
      return { tab: r.tab, account: account.value, playlists: playlists.value, loadingPlaylists: loadingPlaylists.value, playlistError: playlistError.value }
    case 'daily':
      return { account: account.value }
    default:
      return {}
  }
})

async function refreshAccount(): Promise<void> {
  try {
    const nextAccount = await getAccount()
    const changed = nextAccount?.userId !== account.value?.userId
    account.value = nextAccount
    if (changed) {
      libraryRequest++
      playlists.value = []
      playlistError.value = false
      loadingPlaylists.value = false
    }
    if (nextAccount && (changed || !playlists.value.length))
      void loadPlaylists(nextAccount.userId)
  }
  catch {}
}

async function loadPlaylists(uid: number): Promise<void> {
  const request = ++libraryRequest
  loadingPlaylists.value = true
  playlistError.value = false
  try {
    const nextPlaylists = await getUserPlaylists(uid)
    if (request === libraryRequest)
      playlists.value = nextPlaylists
  }
  catch {
    if (request === libraryRequest)
      playlistError.value = true
  }
  finally {
    if (request === libraryRequest)
      loadingPlaylists.value = false
  }
}

function reloadLibrary(): void {
  if (account.value)
    void loadPlaylists(account.value.userId)
}

function login(): void {
  window.open('https://music.163.com/login?targetUrl=https%3A%2F%2Fmusic.163.com%2F', '_blank', 'noopener,noreferrer')
  toast('已打开网易云登录页，登录后回到这里会自动同步')
}

function toggleTheme(): void {
  settings.theme = dark.value ? 'light' : 'dark'
}

function rememberFocus(): void {
  const root = appEl.value?.getRootNode()
  const active = root instanceof ShadowRoot || root instanceof Document ? root.activeElement : null
  restoreFocus = active instanceof HTMLElement && mainEl.value?.closest('.ncw-shell')?.contains(active) ? active : null
}

function openPlayer(): void {
  if (showPlayer.value)
    return
  if (!queueRoute.value)
    rememberFocus()
  navigate('/player', { state: { ncwFocusEntry: 'player' } })
}

function closeFocus(view: 'player' | 'queue'): void {
  if (history.state?.ncwFocusEntry === view)
    history.back()
  else
    navigate('/', { replace: true })
}

async function browse(path: string): Promise<void> {
  navigate(path)
  await nextTick()
  mainEl.value?.focus({ preventScroll: true })
}

function showLyrics(): void {
  if (showPlayer.value && playerPanel.value === 'lyric') {
    closeFocus('player')
    return
  }
  playerPanel.value = 'lyric'
  openPlayer()
}

function toggleQueue(): void {
  if (queueRoute.value) {
    closeFocus('queue')
    return
  }
  if (!showPlayer.value)
    rememberFocus()
  navigate('/queue', { state: { ncwFocusEntry: 'queue', fromPlayer: showPlayer.value } })
}

function openRadio(): void {
  playerPanel.value = 'lyric'
  openPlayer()
  void startRadio()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
    return
  if (event.key === 'Escape') {
    if (showPlayer.value) {
      event.preventDefault()
      closeFocus('player')
    }
    else if (queueRoute.value) {
      event.preventDefault()
      void toggleQueue()
    }
    return
  }

  const target = event.composedPath()[0]
  if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable))
    return

  switch (event.code) {
    case 'Space':
      if (event.repeat || (target instanceof Element && target.closest('button, a, summary')))
        return
      event.preventDefault()
      void toggle()
      break
    case 'ArrowLeft':
      if (queueRoute.value && !event.shiftKey)
        return
      event.preventDefault()
      if (event.shiftKey && canPrevious.value)
        void prev()
      else if (!event.shiftKey)
        seek(Math.max(0, player.currentTime - 5))
      break
    case 'ArrowRight':
      if (queueRoute.value && !event.shiftKey)
        return
      event.preventDefault()
      if (event.shiftKey && canNext.value)
        void next()
      else if (!event.shiftKey)
        seek(player.currentTime + 5)
      break
    case 'ArrowUp':
      if (queueRoute.value && !showPlayer.value)
        return
      event.preventDefault()
      setVolume(player.volume + 0.05)
      break
    case 'ArrowDown':
      if (queueRoute.value && !showPlayer.value)
        return
      event.preventDefault()
      setVolume(player.volume - 0.05)
      break
    case 'KeyL':
      if (!event.repeat)
        showLyrics()
      break
    case 'KeyQ':
      if (!event.repeat)
        toggleQueue()
      break
    case 'Slash':
      event.preventDefault()
      if (showPlayer.value || queueRoute.value)
        void browse('/search').then(() => window.dispatchEvent(new Event('ncw:focus-search')))
      else
        window.dispatchEvent(new Event('ncw:focus-search'))
      break
  }
}

function onScroll(): void {
  if (!mainEl.value)
    return
  scrollMemory.set(viewKey.value, mainEl.value.scrollTop)
}

function onFocus(): void {
  void refreshAccount()
}

watch(viewKey, (key) => {
  if (mainEl.value)
    mainEl.value.scrollTop = scrollMemory.get(key) ?? 0
}, { flush: 'post' })

watch(currentRoute, route => {
  if (route.name !== 'player' && route.name !== 'radio' && route.name !== 'queue')
    browsingRoute.value = route
}, { flush: 'sync' })
watch(currentRoute, route => {
  if (route.name === 'radio') {
    playerPanel.value = 'lyric'
    navigate('/player', { replace: true })
    void startRadio()
  }
}, { flush: 'post' })
watch([showPlayer, queueRoute], ([deck, queue], [wasDeck, wasQueue]) => {
  if (deck)
    appEl.value?.querySelector<HTMLElement>('[data-ncw-focus-entry]')?.focus({ preventScroll: true })
  else if (!queue && (wasDeck || wasQueue))
    (restoreFocus?.isConnected ? restoreFocus : mainEl.value)?.focus({ preventScroll: true })
}, { flush: 'post' })
watch(playerPanel, panel => {
  try { sessionStorage.setItem('ncw:player-panel', panel) }
  catch {}
})

function onThemeChange(): void {
  systemDark.value = colorScheme?.matches ?? false
}

onMounted(() => {
  try {
    if (sessionStorage.getItem('ncw:player-panel') === 'record')
      playerPanel.value = 'record'
  }
  catch {}
  stopPlayer = initPlayer()
  stopRouter = startRouter()
  void refreshAccount()
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('focus', onFocus)
  colorScheme = window.matchMedia('(prefers-color-scheme: dark)')
  onThemeChange()
  colorScheme.addEventListener('change', onThemeChange)
})

onBeforeUnmount(() => {
  stopPlayer?.()
  stopRouter?.()
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('focus', onFocus)
  colorScheme?.removeEventListener('change', onThemeChange)
})
</script>

<template>
  <div
    id="ncw-app"
    ref="appEl"
    :data-theme="dark ? 'dark' : 'light'"
    :style="themeStyle"
  >
    <div class="ncw-workspace">
      <div class="ncw-shell" :inert="showPlayer || queueRoute" :aria-hidden="showPlayer || queueRoute ? 'true' : undefined">
        <SideBar
          :account="account"
          :playlists="playlists"
          :loading-playlists="loadingPlaylists"
          @open-settings="browse('/settings')"
          @open-radio="openRadio"
        />
        <div class="ncw-browser">
          <TopBar
            :account="account"
            :dark="dark"
            @toggle-theme="toggleTheme"
            @open-settings="browse('/settings')"
            @refresh-account="refreshAccount"
            @login="login"
          />
          <main ref="mainEl" class="ncw-scroll relative min-h-0 flex-1" tabindex="-1" @scroll.passive="onScroll">
            <KeepAlive include="PlaylistView" :max="5">
              <component
                :is="currentView"
                :key="viewKey"
                v-bind="viewProps"
                @login="login"
                @open-player="openPlayer"
                @reload-library="reloadLibrary"
              />
            </KeepAlive>
          </main>
        </div>
      </div>
      <NowPlaying v-if="showPlayer" v-model:tab="playerPanel" :dark="dark" @close="closeFocus('player')" @browse="browse" />
      <QueueView v-if="queueRoute" :dark="dark" :return-to-deck="queueReturnsToDeck" @back="toggleQueue" @browse="browse" />
    </div>

    <PlayerBar :expanded="showPlayer" :lyrics-active="showPlayer && playerPanel === 'lyric'" :queue-active="queueRoute" @toggle-player="showPlayer ? closeFocus('player') : openPlayer()" @open-lyrics="showLyrics" @open-queue="toggleQueue" />

    <Toasts />
  </div>
</template>
