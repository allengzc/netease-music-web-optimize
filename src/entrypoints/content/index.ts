import '~/assets/main.css'
import 'uno.css'
import { createApp } from 'vue'
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root'
import { defineContentScript } from 'wxt/utils/define-content-script'

import App from '~/App.vue'
import { hydrateSettings, startSettingsPersistence } from '~/composables/useSettings'

const STYLE_ID = 'ncw-takeover-style'

/** 只有这些页面由插件接管；登录 / 新版 SPA / 外链播放器等保持原样，避免把功能弄坏 */
const SUPPORTED_ROOTS = ['/discover', '/playlist', '/song', '/album', '/artist', '/search', '/my', '/radio', '/daily']

function isSupported(pathname: string): boolean {
  if (pathname.startsWith('/st/') || pathname.startsWith('/outchain') || pathname.startsWith('/login') || pathname.startsWith('/reg'))
    return false
  const normalized = pathname.replace(/\/+$/, '') || '/'
  if (normalized === '/')
    return true
  return SUPPORTED_ROOTS.some(root => normalized === root || normalized.startsWith(`${root}/`))
}

function waitForBody(): Promise<void> {
  if (document.body)
    return Promise.resolve()
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (document.body) {
        observer.disconnect()
        resolve()
      }
    })
    observer.observe(document.documentElement, { childList: true, subtree: true })
  })
}

/**
 * 接管原生页面：
 * - 隐藏 body（原生顶栏 / 红条导航 / 内容 iframe / 官方播放条全在里面）
 * - 直接移除内容 iframe，省掉每次路由切换几百 KB 的无谓加载
 * - 卸载时复原，避免插件被禁用后留下一片空白
 */
function takeOver(): () => void {
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    html { overflow: hidden !important; }
    /* 用 visibility 而不是 display：站点自己的脚本要量取播放条几何位置，
       display:none 会让它算出一堆 0 并抛出 NaN 音量；visibility 保留布局又不显示。 */
    body { visibility: hidden !important; }
    iframe#g_iframe, iframe.g-iframe { display: none !important; }
  `
  document.head?.appendChild(style)

  // 不直接删 iframe：站点自己的脚本会去取 contentWindow，删掉会一路报错。
  // 换成 about:blank 并吞掉后续 src 赋值，既保留元素又能阻断内容页加载。
  for (const el of Array.from(document.querySelectorAll('iframe#g_iframe, iframe.g-iframe')) as HTMLIFrameElement[]) {
    try {
      el.src = 'about:blank'
      Object.defineProperty(el, 'src', {
        configurable: true,
        get: () => 'about:blank',
        set: () => {},
      })
    }
    catch {
      el.remove()
    }
  }

  return () => {
    style.remove()
  }
}

export default defineContentScript({
  matches: ['*://music.163.com/*'],
  runAt: 'document_start',
  allFrames: false,
  cssInjectionMode: 'ui',
  async main(ctx) {
    if (window.top !== window.self)
      return
    if (!isSupported(location.pathname))
      return

    await waitForBody()
    if (!document.body)
      return

    const restore = takeOver()

    await hydrateSettings()
    startSettingsPersistence()

    const ui = await createShadowRootUi(ctx, {
      name: 'ncw-app',
      position: 'inline',
      anchor: 'html',
      append: 'last',
      onMount(container, _shadow, shadowHost) {
        // display:contents 会让宿主不参与命中测试（elementFromPoint 只返回宿主本身），
        // 部分自动化/辅助工具会因此点不中元素；改成正常的 fixed 容器更可靠。
        shadowHost.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483000; display: block;'
        shadowHost.setAttribute('aria-hidden', 'false')

        const app = createApp(App)
        app.mount(container)
        return app
      },
      onRemove(app) {
        app?.unmount()
        restore()
      },
    })

    ui.mount()
  },
})
