import { readonly, ref } from 'vue'

export type Route =
  | { name: 'home' }
  | { name: 'toplist' }
  | { name: 'playlist', id: number }
  | { name: 'song', id: number }
  | { name: 'album', id: number }
  | { name: 'artist', id: number }
  | { name: 'search', keyword: string }
  | { name: 'mine', tab: 'collections' | 'recent' }
  | { name: 'radio' }
  | { name: 'daily' }
  | { name: 'player' }
  | { name: 'queue' }
  | { name: 'settings' }
  | { name: 'unknown', path: string }

const route = ref<Route>({ name: 'home' })
export const currentRoute = readonly(route)


function readPath(): string {
  // 两套等价写法：/playlist?id=1 与 #/playlist?id=1
  const raw = location.hash.replace(/^#/, '') || location.pathname + location.search
  if (!raw.startsWith('/'))
    return `/${raw}`
  return raw
}

function query(path: string, key: string): string {
  const q = path.split('?')[1] ?? ''
  return new URLSearchParams(q).get(key) ?? ''
}

export function parse(path: string): Route {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/'
  if (clean === '/' || clean === '/discover' || clean === '/home')
    return { name: 'home' }
  if (clean === '/discover/toplist' || clean === '/toplist')
    return { name: 'toplist' }
  if (clean === '/my' || clean.startsWith('/my/'))
    return { name: 'mine', tab: clean === '/my/recent' ? 'recent' : 'collections' }
  if (clean === '/radio' || clean === '/fm')
    return { name: 'radio' }
  if (clean === '/daily')
    return { name: 'daily' }
  if (clean === '/player' || clean === '/queue' || clean === '/settings')
    return { name: clean.slice(1) as 'player' | 'queue' | 'settings' }
  if (clean === '/playlist') {
    const id = Number(query(path, 'id'))
    return id ? { name: 'playlist', id } : { name: 'unknown', path }
  }
  if (clean === '/song') {
    const id = Number(query(path, 'id'))
    return id ? { name: 'song', id } : { name: 'unknown', path }
  }
  if (clean === '/album') {
    const id = Number(query(path, 'id'))
    return id ? { name: 'album', id } : { name: 'unknown', path }
  }
  if (clean === '/artist') {
    const id = Number(query(path, 'id'))
    return id ? { name: 'artist', id } : { name: 'unknown', path }
  }
  if (clean === '/search') {
    return { name: 'search', keyword: query(path, 'keyword') || query(path, 's') }
  }
  return { name: 'unknown', path }
}

export function refreshRoute(): void {
  const next = parse(readPath())
  const a = JSON.stringify(next)
  const b = JSON.stringify(route.value)
  if (a !== b)
    route.value = next
}

export function navigate(path: string, options?: { replace?: boolean, state?: Record<string, unknown> }): void {
  const target = `#${path.startsWith('/') ? path : `/${path}`}`
  if (location.hash === target) {
    refreshRoute()
    return
  }
  if (options?.replace)
    history.replaceState(options.state ?? null, '', target)
  else
    history.pushState(options?.state ?? null, '', target)
  refreshRoute()
}

/**
 * 站点自己的路由脚本仍会改写地址栏（比如把 #/my 换成 #/my/m/music/playlist?id=...），
 * 拦是拦不干净的，所以这边干脆不与它争：只盯着地址栏做路由解析，
 * 只要解析结果没变就不重渲染，用户看不到任何跳动。
 */
export function startRouter(): () => void {
  refreshRoute()
  window.addEventListener('popstate', refreshRoute)
  window.addEventListener('hashchange', refreshRoute)
  const monitor = setInterval(refreshRoute, 150)
  return () => {
    clearInterval(monitor)
    window.removeEventListener('popstate', refreshRoute)
    window.removeEventListener('hashchange', refreshRoute)
  }
}
