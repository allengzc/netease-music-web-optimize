/**
 * 运行在页面主世界（MAIN world）的守卫脚本。
 *
 * 我们把 UI 整个换掉了，但站点自己的 frame.js 仍在监听 hashchange / popstate，
 * 会把 #/my/ 改写成 #/my/m/music/playlist?id=...，于是点一次「我的」页面会自己抖两下。
 * 这里在页面脚本执行之前，把这两类事件的注册拦掉；内容脚本（隔离世界）有自己的
 * window 包装，不受影响，照常监听 popstate。
 */
export default defineContentScript({
  matches: ['*://music.163.com/*'],
  runAt: 'document_start',
  allFrames: false,
  world: 'MAIN',
  main() {
    const BLOCKED = new Set(['hashchange', 'popstate'])

    // 只在被接管的页面装守卫，登录页等保持原样
    const path = location.pathname.replace(/\/+$/, '') || '/'
    const roots = ['/discover', '/playlist', '/song', '/album', '/artist', '/search', '/my', '/radio', '/daily']
    const supported = path === '/' || roots.some(root => path === root || path.startsWith(`${root}/`))
    if (!supported)
      return

    const nativeAdd = window.addEventListener.bind(window)
    const nativeRemove = window.removeEventListener.bind(window)

    window.addEventListener = function (this: Window, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
      if (BLOCKED.has(String(type).toLowerCase()))
        return
      return nativeAdd(type, listener, options)
    } as typeof window.addEventListener

    window.removeEventListener = function (this: Window, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) {
      if (BLOCKED.has(String(type).toLowerCase()))
        return
      return nativeRemove(type, listener, options)
    } as typeof window.removeEventListener

    // 站点若用 window.onhashchange = fn 的写法，同样让它失效
    for (const key of ['onhashchange', 'onpopstate'] as const) {
      try {
        Object.defineProperty(window, key, {
          configurable: true,
          get: () => null,
          set: () => {},
        })
      }
      catch {}
    }

    // 标记一下，方便排查「守卫有没有装上」
    try {
      Object.defineProperty(window, '__ncwRouterGuard', { value: true, configurable: true })
    }
    catch {}
  },
})
