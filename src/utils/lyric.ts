export interface LyricLine {
  /** 秒 */
  time: number
  text: string
  translation: string
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

function parseToLines(lrc: string): { time: number, text: string }[] {
  const out: { time: number, text: string }[] = []
  if (!lrc)
    return out
  for (const rawLine of lrc.split('\n')) {
    TIME_TAG.lastIndex = 0
    const tags = [...rawLine.matchAll(TIME_TAG)]
    if (!tags.length)
      continue
    const text = rawLine.replace(TIME_TAG, '').trim()
    for (const tag of tags) {
      const min = Number(tag[1])
      const sec = Number(tag[2])
      const frac = tag[3] ? Number(`0.${tag[3]}`) : 0
      out.push({ time: min * 60 + sec + frac, text })
    }
  }
  return out.sort((a, b) => a.time - b.time)
}

/** 把 lrc + 翻译合并成带翻译的逐行歌词 */
export function parseLyric(lrc: string, translation = ''): LyricLine[] {
  const main = parseToLines(lrc)
  const trans = new Map<number, string>()
  for (const line of parseToLines(translation)) {
    if (line.text)
      trans.set(Math.round(line.time * 100), line.text)
  }
  return main.map(line => ({
    time: line.time,
    text: line.text,
    translation: trans.get(Math.round(line.time * 100)) ?? '',
  }))
}

/** 二分查找当前行下标 */
export function findActiveLine(lines: LyricLine[], time: number): number {
  if (!lines.length)
    return -1
  let lo = 0
  let hi = lines.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= time + 0.05) {
      ans = mid
      lo = mid + 1
    }
    else {
      hi = mid - 1
    }
  }
  return ans
}
