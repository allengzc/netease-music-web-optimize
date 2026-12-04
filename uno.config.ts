import {
  defineConfig,
  presetAttributify,
  presetUno,
} from 'unocss'

/**
 * Shadow DOM 里 rem 会跟着宿主页面的 html font-size 缩放（网易云是 12px 基准），
 * 用 rem 写尺寸会整体缩水，这里统一换算成 px。
 */
const remToPx = (util: any) => {
  util.entries.forEach((entry: [string, string]) => {
    const [, value] = entry
    if (typeof value === 'string' && value.endsWith('rem'))
      entry[1] = `${Number.parseFloat(value) * 16}px`
  })
}

export default defineConfig({
  presets: [presetUno(), presetAttributify()],
  postprocess: remToPx,
  theme: {
    colors: {
      brand: '#ec4141',
    },
  },
  shortcuts: {
    // 图标按钮
    'ncw-iconbtn':
      'grid place-items-center rounded-full text-[var(--ncw-text-2)] transition-colors duration-150 hover:bg-[var(--ncw-soft)] hover:text-[var(--ncw-text)]',
    // 胶囊按钮
    'ncw-pill':
      'inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-13px transition-all duration-150 active:scale-98 cursor-pointer select-none',
    'ncw-pill-primary':
      'ncw-pill bg-[var(--ncw-accent)] text-[var(--ncw-on-accent)] shadow-[0_6px_18px_var(--ncw-accent-soft)] hover:bg-[var(--ncw-accent-strong)]',
    'ncw-pill-ghost':
      'ncw-pill bg-[var(--ncw-soft)] text-[var(--ncw-text)] hover:bg-[var(--ncw-soft-2)]',
    'ncw-pill-outline':
      'ncw-pill border border-[var(--ncw-border-strong)] text-[var(--ncw-text)] hover:bg-[var(--ncw-soft)]',
    // 滚动容器
    'ncw-scroll':
      'overflow-y-auto [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--ncw-scroll)] [&::-webkit-scrollbar-track]:bg-transparent',
    'ncw-xscroll':
      'overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
    // 文本
    'ncw-ellipsis': 'truncate',
    'ncw-meta': 'text-11px text-[var(--ncw-text-3)]',
  },
})
