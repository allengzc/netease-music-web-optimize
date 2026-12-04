/**
 * 同源 API 封装。
 *
 * 内容脚本跑在 music.163.com 上，直接 fetch 相对路径即可带上站点 cookie，
 * 既不需要绕 CORS，也不需要后台代理（这点和 B 站那套完全不同）。
 */

const API_ORIGIN = 'https://music.163.com'

export interface Track {
  id: number
  name: string
  artists: string
  artistIds: number[]
  album: string
  albumId: number
  cover: string
  duration: number
  fee: number
  mvId?: number
  /** 播放地址，按需懒加载 */
  url?: string
  /** -110 = 无版权 / 需要 VIP */
  urlCode?: number
}

export interface Playlist {
  id: number
  name: string
  cover: string
  playCount: number
  trackCount: number
  creator: string
  creatorId: number
  description: string
  tags: string[]
  createTime: number
  updateTime: number
  /** 榜单更新频率，如「每天更新」 */
  updateFrequency?: string
}

interface RawSong {
  id: number
  name: string
  ar?: { id: number, name: string }[]
  artists?: { id: number, name: string }[]
  al?: { id: number, name: string, picUrl: string }
  album?: { id: number, name: string, picUrl: string }
  dt?: number
  duration?: number
  fee?: number
  mv?: number
  mvid?: number
}

interface RawPlaylist {
  id: number
  name: string
  coverImgUrl: string
  picUrl?: string
  playCount: number
  trackCount: number
  creator?: { nickname: string, userId: number }
  description?: string
  tags?: string[]
  createTime?: number
  updateTime?: number
  updateFrequency?: string
  tracks?: RawSong[]
  trackIds?: { id: number }[]
}

/**
 * 站点个别接口（尤其是 CDN 回源重试时）会把响应体重复拼两遍：
 * `{...}{...}`，直接 JSON.parse 会炸。这里做一次容错解析，只取第一个完整对象。
 */
function parseJsonLoose<T>(text: string): T {
  try {
    return JSON.parse(text) as T
  }
  catch {
    let depth = 0
    let inString = false
    let escaped = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (inString) {
        if (escaped)
          escaped = false
        else if (ch === '\\')
          escaped = true
        else if (ch === '"')
          inString = false
        continue
      }
      if (ch === '"') {
        inString = true
        continue
      }
      if (ch === '{') {
        depth++
      }
      else if (ch === '}') {
        depth--
        if (depth === 0)
          return JSON.parse(text.slice(0, i + 1)) as T
      }
    }
    throw new Error('无法解析接口响应')
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API_ORIGIN + path, {
    credentials: 'include',
    ...init,
    headers: {
      'Referer': API_ORIGIN + '/',
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`)
  return parseJsonLoose<T>(await res.text())
}

export function normalizeTrack(raw: RawSong): Track {
  const artists = raw.ar ?? raw.artists ?? []
  const album = raw.al ?? raw.album
  return {
    id: raw.id,
    name: raw.name,
    artists: artists.map(a => a.name).join(' / ') || '未知歌手',
    artistIds: artists.map(a => a.id),
    album: album?.name ?? '',
    albumId: album?.id ?? 0,
    cover: toHttps(album?.picUrl ?? ''),
    duration: raw.dt ?? raw.duration ?? 0,
    fee: raw.fee ?? 0,
    mvId: raw.mv ?? raw.mvid,
  }
}

export function normalizePlaylist(raw: RawPlaylist): Playlist {
  return {
    id: raw.id,
    name: raw.name,
    cover: toHttps(raw.coverImgUrl ?? raw.picUrl ?? ''),
    playCount: raw.playCount ?? 0,
    trackCount: raw.trackCount ?? 0,
    creator: raw.creator?.nickname ?? '网易云音乐',
    creatorId: raw.creator?.userId ?? 0,
    description: raw.description ?? '',
    tags: raw.tags ?? [],
    createTime: raw.createTime ?? 0,
    updateTime: raw.updateTime ?? 0,
    updateFrequency: raw.updateFrequency ?? '',
  }
}

/** 推荐歌单（匿名可用） */
export async function getPersonalizedPlaylists(limit = 12): Promise<Playlist[]> {
  const data = await request<{ result: RawPlaylist[] }>(`/api/personalized/playlist?limit=${limit}`)
  return (data.result ?? []).map(normalizePlaylist)
}

/** 推荐新歌（匿名可用） */
export async function getNewSongs(limit = 12): Promise<{ track: Track, playCount: number }[]> {
  const data = await request<{ result: { id: number, name: string, picUrl: string, song: RawSong }[] }>(
    `/api/personalized/newsong?limit=${limit}`,
  )
  return (data.result ?? []).map(item => ({
    track: normalizeTrack({ ...item.song, al: { id: item.song.album?.id ?? 0, name: item.song.album?.name ?? '', picUrl: item.picUrl } }),
    playCount: (item.song as any).popularity ?? 0,
  }))
}

/** 全部榜单（匿名可用） */
export async function getToplists(): Promise<Playlist[]> {
  const data = await request<{ list: RawPlaylist[] }>('/api/toplist/detail')
  return (data.list ?? []).map(normalizePlaylist)
}

export async function getPlaylistDetail(id: string | number): Promise<{ playlist: Playlist, tracks: Track[] }> {
  const data = await request<{ playlist: RawPlaylist & { trackIds: { id: number }[] } }>(
    `/api/v6/playlist/detail?id=${id}`,
  )
  const raw = data.playlist
  const tracks = (raw.tracks ?? []).map(normalizeTrack)
  // v6 只内联前 10 首，其余用 trackIds 补
  const missing = (raw.trackIds ?? []).map(t => t.id).filter(tid => !tracks.some(t => t.id === tid))
  if (missing.length) {
    const extra = await getSongDetails(missing)
    const map = new Map(extra.map(t => [t.id, t]))
    const ordered: Track[] = []
    for (const { id: tid } of raw.trackIds) {
      const found = map.get(tid) ?? tracks.find(t => t.id === tid)
      if (found)
        ordered.push(found)
    }
    return { playlist: normalizePlaylist(raw), tracks: ordered.length ? ordered : tracks }
  }
  return { playlist: normalizePlaylist(raw), tracks }
}

/** 批量歌曲详情，按 id 顺序返回 */
export async function getSongDetails(ids: number[]): Promise<Track[]> {
  const out: Track[] = []
  const chunkSize = 200
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const data = await request<{ songs: RawSong[] }>(
      `/api/song/detail?ids=${encodeURIComponent(`[${chunk.join(',')}]`)}`,
    )
    out.push(...(data.songs ?? []).map(normalizeTrack))
  }
  return out
}

export async function getSongDetail(id: string | number): Promise<Track | null> {
  const [track] = await getSongDetails([Number(id)])
  return track ?? null
}

export interface LyricResult {
  lrc: string
  translation: string
}

export async function getLyric(id: number): Promise<LyricResult> {
  const data = await request<{ lrc?: { lyric: string }, tlyric?: { lyric: string } }>(
    `/api/song/lyric?id=${id}&lv=1&kv=1&tv=-1`,
  )
  return {
    lrc: data.lrc?.lyric ?? '',
    translation: data.tlyric?.lyric ?? '',
  }
}

/** 取播放地址；level 见 utils/quality.ts */
export async function getSongUrl(id: number, level = 'exhigh'): Promise<{
  url: string
  code: number
  br: number
  level: string
  type: string
  size: number
}> {
  const data = await request<{
    data: { url: string | null, code: number, br: number, level?: string, type?: string, size?: number }[]
  }>(`/api/song/enhance/player/url/v1?id=${id}&ids=${encodeURIComponent(`[${id}]`)}&level=${level}&encodeType=flac`)
  const item = data.data?.[0]
  return {
    url: toHttps(item?.url ?? ''),
    code: item?.code ?? 0,
    br: item?.br ?? 0,
    level: item?.level ?? '',
    type: item?.type ?? '',
    size: item?.size ?? 0,
  }
}

export async function getPrivateFm(signal?: AbortSignal): Promise<Track[]> {
  const result = await request<{ code: number, data?: RawSong[] }>('/api/v1/radio/get', {
    method: 'POST',
    body: new URLSearchParams({ imageFm: '1' }),
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  })
  if (result.code !== 200 || !Array.isArray(result.data))
    throw new Error('私人漫游暂时不可用')
  return result.data.filter(song => song?.id).map(normalizeTrack)
}

export interface RecentPlay {
  track: Track
  playedAt: number
}

export async function getRecentSongs(signal: AbortSignal, limit = 300): Promise<RecentPlay[]> {
  const result = await request<{
    code: number
    data?: { list?: { data?: RawSong, playTime?: number }[] }
  }>('/api/play-record/song/list', {
    method: 'POST',
    body: new URLSearchParams({ limit: String(limit) }),
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  })
  if (result.code === 401 || result.code === 301 || result.code === -460)
    throw new Error('登录已失效，请重新登录网易云音乐。')
  if (result.code !== 200 || !Array.isArray(result.data?.list))
    throw new Error('网易云播放记录暂时不可用。')
  return result.data.list.flatMap((row) => {
    if (!row?.data?.id)
      return []
    const playedAt = Number(row.playTime)
    return [{ track: normalizeTrack(row.data), playedAt: playedAt > 0 && playedAt <= 8.64e15 ? playedAt : 0 }]
  }).sort((first, second) => second.playedAt - first.playedAt).slice(0, limit)
}

export interface SearchResult {
  songs: Track[]
  playlists: Playlist[]
  artists: { id: number, name: string, picUrl: string, albumSize: number }[]
}

export async function searchSongs(keyword: string, limit = 6): Promise<Track[]> {
  const data = await request<{ result?: { songs?: RawSong[] } }>(
    `/api/cloudsearch/pc?s=${encodeURIComponent(keyword)}&type=1&limit=${limit}`,
  )
  return (data.result?.songs ?? []).map(normalizeTrack)
}

export async function search(keyword: string, limit = 30): Promise<SearchResult> {
  const types: [string, number][] = [['songs', 1], ['playlists', 1000], ['artists', 100]]
  const results = await Promise.allSettled(types.map(([, type]) =>
    request<{ result: any }>(`/api/cloudsearch/pc?s=${encodeURIComponent(keyword)}&type=${type}&limit=${limit}`),
  ))
  if (results.every(result => result.status === 'rejected'))
    throw new Error('搜索服务暂时不可用')
  const empty: SearchResult = { songs: [], playlists: [], artists: [] }
  const pick = (i: number) => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<any>).value.result : null
  const songs = pick(0)?.songs ?? []
  const playlists = pick(1)?.playlists ?? []
  const artists = pick(2)?.artists ?? []
  if (!songs.length && !playlists.length && !artists.length)
    return empty
  return {
    songs: songs.map(normalizeTrack),
    playlists: playlists.map(normalizePlaylist),
    artists: artists.map((a: any) => ({
      id: a.id,
      name: a.name,
      picUrl: a.picUrl ?? a.img1v1Url ?? '',
      albumSize: a.albumSize ?? 0,
    })),
  }
}

export interface AlbumDetail {
  id: number
  name: string
  cover: string
  artist: string
  publishTime: number
  description: string
  tracks: Track[]
}

export async function getAlbumDetail(id: string | number): Promise<AlbumDetail | null> {
  const data = await request<{
    album?: {
      id: number
      name: string
      picUrl: string
      blurPicUrl?: string
      artist?: { name: string }
      artists?: { name: string }[]
      publishTime: number
      description: string
      songs?: RawSong[]
    }
  }>(`/api/album/${id}`)
  const raw = data.album
  if (!raw)
    return null
  return {
    id: raw.id,
    name: raw.name,
    cover: raw.picUrl ?? raw.blurPicUrl ?? '',
    artist: raw.artist?.name ?? raw.artists?.map(a => a.name).join(' / ') ?? '',
    publishTime: raw.publishTime ?? 0,
    description: raw.description ?? '',
    tracks: (raw.songs ?? []).map(normalizeTrack),
  }
}

export interface ArtistDetail {
  id: number
  name: string
  picUrl: string
  albumSize: number
  musicSize: number
  briefDesc: string
}

export async function getArtist(id: string | number): Promise<ArtistDetail | null> {
  const data = await request<{
    artist?: {
      id: number
      name: string
      picUrl: string
      img1v1Url: string
      albumSize: number
      musicSize: number
      briefDesc: string
    }
  }>(`/api/artist/${id}`)
  const raw = data.artist
  if (!raw)
    return null
  return {
    id: raw.id,
    name: raw.name,
    picUrl: raw.picUrl ?? raw.img1v1Url ?? '',
    albumSize: raw.albumSize ?? 0,
    musicSize: raw.musicSize ?? 0,
    briefDesc: raw.briefDesc ?? '',
  }
}

export async function getArtistTopSongs(id: string | number, limit = 50): Promise<Track[]> {
  const data = await request<{ songs: RawSong[] }>(`/api/artist/top/song?id=${id}`)
  return (data.songs ?? []).slice(0, limit).map(normalizeTrack)
}

export interface AccountInfo {
  userId: number
  nickname: string
  /** 注意：接口直接给完整 URL（https://p3.music.126.net/...），不要再拼域名 */
  avatarUrl: string
  backgroundUrl?: string
  vipType: number
  signature?: string
  followeds?: number
  follows?: number
}

export async function getAccount(): Promise<AccountInfo | null> {
  const data = await request<{ profile?: AccountInfo | null }>('/api/nuser/account/get')
  return data.profile ?? null
}

export async function getUserPlaylists(uid: number): Promise<Playlist[]> {
  const data = await request<{ playlist: RawPlaylist[] }>(`/api/user/playlist?uid=${uid}&limit=100`)
  return (data.playlist ?? []).map(normalizePlaylist)
}

/** 每日推荐，需要登录 */
export async function getDailyRecommendSongs(): Promise<Track[]> {
  const data = await request<{ data?: { dailySongs: RawSong[] } }>('/api/v3/discovery/recommend/songs')
  return (data.data?.dailySongs ?? []).map(normalizeTrack)
}

export interface Comment {
  id: number
  content: string
  likedCount: number
  user: { nickname: string, avatarUrl: string }
  time: number
}

export async function getComments(songId: number, limit = 20): Promise<{ hot: Comment[], total: number }> {
  const data = await request<{ hotComments?: any[], total: number }>(
    `/api/v1/resource/comments/R_SO_4_${songId}?limit=${limit}&offset=0`,
  )
  const map = (c: any): Comment => ({
    id: c.commentId,
    content: c.content ?? '',
    likedCount: c.likedCount ?? 0,
    user: { nickname: c.user?.nickname ?? '', avatarUrl: c.user?.avatarUrl ?? '' },
    time: c.time ?? 0,
  })
  return { hot: (data.hotComments ?? []).map(map), total: data.total ?? 0 }
}

/** 接口里的资源地址常常是 http，页面是 https，需要统一升级协议 */
export function toHttps(url: string): string {
  return url.replace(/^http:\/\//i, 'https://')
}

export function coverUrl(url: string, size = 300): string {
  if (!url)
    return ''
  return `${toHttps(url)}?param=${size}y${size}`
}
