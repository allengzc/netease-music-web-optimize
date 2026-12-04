export type AudioLevel = 'standard' | 'higher' | 'exhigh' | 'lossless' | 'hires' | 'jymaster'

export interface LevelMeta {
  key: AudioLevel
  label: string
  short: string
  desc: string
}

export const LEVELS: LevelMeta[] = [
  { key: 'standard', label: '标准音质', short: '标准', desc: '128 kbps · MP3' },
  { key: 'higher', label: '较高音质', short: '较高', desc: '192 kbps · MP3' },
  { key: 'exhigh', label: '极高音质', short: '极高', desc: '320 kbps · MP3' },
  { key: 'lossless', label: '无损音质', short: '无损', desc: 'FLAC · 需黑胶 VIP' },
  { key: 'hires', label: 'Hi-Res 音质', short: 'Hi-Res', desc: '24bit / 96kHz · 需 VIP' },
  { key: 'jymaster', label: '超清母带', short: '母带', desc: '母带级 · 需 VIP' },
]

export const LEVEL_MAP: Record<AudioLevel, LevelMeta> = LEVELS.reduce((acc, item) => {
  acc[item.key] = item
  return acc
}, {} as Record<AudioLevel, LevelMeta>)

/** 接口回传的 level（可能被降级）→ 展示名 */
export function levelLabel(level?: string, br?: number): string {
  if (level && LEVEL_MAP[level as AudioLevel])
    return LEVEL_MAP[level as AudioLevel].short
  if (!br)
    return ''
  if (br >= 900000)
    return '无损'
  if (br >= 320000)
    return '极高'
  if (br >= 190000)
    return '较高'
  return '标准'
}

/** 是否比目标档位高（用于判断要不要去找解析服务补） */
export function levelRank(level?: string): number {
  const order: AudioLevel[] = ['standard', 'higher', 'exhigh', 'lossless', 'hires', 'jymaster']
  const idx = order.indexOf((level ?? '') as AudioLevel)
  return idx < 0 ? 0 : idx
}
