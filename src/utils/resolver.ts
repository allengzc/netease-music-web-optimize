/**
 * 可选的「高音质 / 解锁」解析服务，兼容 Suxiaoqinx/Netease_url 的 HTTP 接口。
 *
 * 该服务用自带黑胶会员 Cookie 走 eapi 取播放地址，能拿到官方 /api 拿不到的无损、Hi-Res。
 * 服务端开了 CORS（Access-Control-Allow-Origin: *），且 http://127.0.0.1 在 https 页面里
 * 属于可信来源，所以内容脚本可以直接请求，不需要后台代理。
 */

export interface ResolverOptions {
  baseUrl: string
  level: string
}

export interface ResolverResult {
  url: string
  level?: string
  size?: string
  name?: string
  artists?: string
  album?: string
}

const TIMEOUT = 6000

function normalizeBase(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    if (!res.ok)
      throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as T
  }
  finally {
    clearTimeout(timer)
  }
}

export async function resolverHealth(baseUrl: string): Promise<{ ok: boolean, message: string }> {
  const base = normalizeBase(baseUrl)
  if (!base)
    return { ok: false, message: '未填写服务地址' }
  try {
    const data = await requestJson<{ success?: boolean, data?: { version?: string, uptime?: string } }>(
      `${base}/health`,
    )
    if (data?.success === false)
      return { ok: false, message: '服务返回异常' }
    const version = data?.data?.version ? ` v${data.data.version}` : ''
    const uptime = data?.data?.uptime ? ` · 运行 ${data.data.uptime}` : ''
    return { ok: true, message: `服务正常${version}${uptime}` }
  }
  catch (e) {
    const message = e instanceof Error && e.name === 'AbortError' ? '连接超时' : '连接失败，检查地址与服务状态'
    return { ok: false, message }
  }
}

export async function resolveSongUrl(
  baseUrl: string,
  songId: number | string,
  level: string,
): Promise<ResolverResult | null> {
  const base = normalizeBase(baseUrl)
  if (!base)
    return null

  try {
    const data = await requestJson<{
      success?: boolean
      data?: { url?: string, level?: string, size?: string, name?: string, ar_name?: string, al_name?: string }
    }>(`${base}/song`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: String(songId), level, type: 'json' }),
    })
    const payload = data?.data
    if (!payload?.url)
      return null
    return {
      url: payload.url.replace(/^http:\/\//i, 'https://'),
      level: payload.level,
      size: payload.size,
      name: payload.name,
      artists: payload.ar_name,
      album: payload.al_name,
    }
  }
  catch {
    return null
  }
}
