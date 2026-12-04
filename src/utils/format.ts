export function formatDuration(ms: number): string {
  if (!ms || ms < 0)
    return '--:--'
  return formatClock(Math.round(ms / 1000))
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatCount(n: number): string {
  if (!n)
    return '0'
  if (n >= 1e8)
    return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}亿`
  if (n >= 1e4)
    return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}万`
  return String(n)
}

export function formatDate(ts: number): string {
  if (!ts)
    return ''
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 长时长（播放队列总计）：793 分钟 → 13 小时 13 分 */
export function formatSpan(ms: number): string {
  const totalMinutes = Math.round(ms / 60000)
  if (ms > 0 && ms < 60000)
    return `${Math.round(ms / 1000)} 秒`
  if (totalMinutes < 60)
    return `${totalMinutes} 分钟`
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`
}
