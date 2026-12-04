import { reactive, watch } from 'vue'
import { browser } from 'wxt/browser'

import type { AudioLevel } from '~/utils/quality'

export interface Settings {
  theme: 'auto' | 'light' | 'dark'
  accent: string
  /** 内容区最大宽度，0 = 铺满 */
  contentWidth: number
  /** 官方接口音质偏好 */
  level: AudioLevel
  /** 播放页背景跟随封面 */
  ambientBackground: boolean
  /** 歌词显示翻译 */
  lyricTranslation: boolean
  lyricOffsets: Record<number, number>
  queueLayout: 'rack' | 'list'
  /** 解析服务（Netease_url） */
  resolverEnabled: boolean
  resolverUrl: string
  resolverLevel: AudioLevel
}

const DEFAULTS: Settings = {
  theme: 'auto',
  accent: '#e9b768',
  contentWidth: 1440,
  level: 'exhigh',
  ambientBackground: true,
  lyricTranslation: true,
  lyricOffsets: {},
  queueLayout: 'rack',
  resolverEnabled: false,
  resolverUrl: 'http://127.0.0.1:5000',
  resolverLevel: 'lossless',
}

const STORAGE_KEY = 'ncw:settings:v2'

export const settings = reactive<Settings>({ ...DEFAULTS })

let hydrated = false

export async function hydrateSettings(): Promise<void> {
  if (hydrated)
    return
  hydrated = true
  try {
    const stored = await browser.storage.local.get(STORAGE_KEY)
    const value = stored?.[STORAGE_KEY] as Partial<Settings> | undefined
    if (value)
      Object.assign(settings, value)
  }
  catch {
    // storage 不可用时退化为内存态
  }
  try {
    const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as { revision: string, value: Settings } | null
    if (pending?.value)
      Object.assign(settings, pending.value)
  }
  catch {}
}

export function startSettingsPersistence(): void {
  let pending: { revision: string, value: Settings } | undefined
  let saveTimer: ReturnType<typeof setTimeout> | undefined

  function flush(): void {
    clearTimeout(saveTimer)
    const snapshot = pending
    if (!snapshot)
      return
    void browser.storage.local.set({ [STORAGE_KEY]: snapshot.value }).then(() => {
      if (snapshot === pending)
        pending = undefined
      try {
        const next = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as { revision?: string } | null
        if (next?.revision === snapshot.revision)
          sessionStorage.removeItem(STORAGE_KEY)
      }
      catch {}
    }).catch(() => {})
  }

  watch(settings, () => {
    pending = { revision: `${Date.now()}-${Math.random().toString(36).slice(2)}`, value: { ...settings, lyricOffsets: { ...settings.lyricOffsets } } }
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending)) }
    catch {}
    clearTimeout(saveTimer)
    saveTimer = setTimeout(flush, 200)
  }, { deep: true, flush: 'sync' })
  window.addEventListener('pagehide', flush)
}
