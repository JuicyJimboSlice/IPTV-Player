// Cloudflare Worker for IPTV-Player.
//  • Serves the app and its files (icons etc.) live from GitHub, so app updates arrive automatically
//  • /p?u=<url>  stream proxy for channels that won't play directly (HTTP-only, blocked by CORS,
//                or needing a Referer / User-Agent). HLS playlists are rewritten so every
//                segment also goes through the proxy.
//                Optional: &r=<referer>  &ua=<user-agent>  &raw=1 (don't rewrite; used for M3U lists)
//  • /ping answers "ok" so you can check the Worker is running
//
// Setup: Cloudflare dashboard → Workers & Pages → Create → Worker → Edit code → paste this file → Deploy.
// The app only uses the proxy as a fallback, so most channels stream straight from their source.

const REPO_RAW = 'https://raw.githubusercontent.com/JuicyJimboSlice/IPTV-Player/main'
const TYPES = { html:'text/html; charset=utf-8', js:'text/javascript', css:'text/css', png:'image/png',
                svg:'image/svg+xml', ico:'image/x-icon', json:'application/json', webmanifest:'application/manifest+json' }

// Don't let the proxy reach private / local network addresses
const PRIVATE_HOST = /^(localhost|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:|\[?fe80:|metadata\.)/i

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname === '/ping') {
        return new Response('ok - IPTV-Player Worker is running', { headers: { 'Content-Type': 'text/plain' } })
      }

      if (url.pathname === '/p') return proxy(request, url)

      // The app and its files, straight from the GitHub repo
      if (request.method === 'GET') {
        const path = url.pathname === '/' ? '/index.html' : url.pathname
        if (!/^\/[\w.-]+$/.test(path)) return new Response('Not found', { status: 404 })
        const r = await fetch(REPO_RAW + path, { cf: { cacheTtl: 60, cacheEverything: true } })
        if (!r.ok) return new Response(r.status === 404 ? 'Not found' : 'Could not load from GitHub (' + r.status + ')', { status: r.status === 404 ? 404 : 502 })
        const type = TYPES[path.split('.').pop().toLowerCase()] || 'application/octet-stream'
        return new Response(r.body, { headers: {
          'Content-Type': type,
          'Cache-Control': path === '/index.html' ? 'no-cache' : 'public, max-age=3600',
          'Referrer-Policy': 'no-referrer',
        } })
      }
      return new Response('Not found', { status: 404 })
    } catch (e) {
      return new Response('Worker error: ' + (e && e.message), { status: 502, headers: { 'Content-Type': 'text/plain' } })
    }
  },
}

async function proxy(request, url) {
  // Only the app itself may use the proxy. Media requests from Safari's own player
  // carry no Sec-Fetch-Site, so those are let through; other websites' scripts are refused.
  const site = request.headers.get('Sec-Fetch-Site')
  if (site === 'cross-site') return new Response('Forbidden', { status: 403 })
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 })

  const target = url.searchParams.get('u') || ''
  let t
  try { t = new URL(target) } catch { return new Response('Bad url', { status: 400 }) }
  if (!/^https?:$/.test(t.protocol) || PRIVATE_HOST.test(t.hostname)) return new Response('Bad url', { status: 400 })

  const referer = url.searchParams.get('r') || ''
  const ua = url.searchParams.get('ua') || ''
  const raw = url.searchParams.get('raw') === '1'

  const headers = { 'User-Agent': ua || 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
  if (referer) { headers['Referer'] = referer; try { headers['Origin'] = new URL(referer).origin } catch {} }
  const range = request.headers.get('Range')
  if (range) headers['Range'] = range

  const upstream = await fetch(t.href, { method: request.method, headers, redirect: 'follow' })
  const finalUrl = upstream.url || t.href
  const ctype = (upstream.headers.get('Content-Type') || '').toLowerCase()

  const looksPlaylist = !raw && (/mpegurl/.test(ctype) || /\.m3u8?(\?|$)/i.test(new URL(finalUrl).pathname + '?'))
  if (looksPlaylist && upstream.ok && request.method === 'GET') {
    const text = await upstream.text()
    if (text.trimStart().startsWith('#EXTM3U')) {
      const extra = (referer ? '&r=' + encodeURIComponent(referer) : '') + (ua ? '&ua=' + encodeURIComponent(ua) : '')
      const wrap = u => {
        try { return '/p?u=' + encodeURIComponent(new URL(u, finalUrl).href) + extra } catch { return u }
      }
      const out = text.split(/\r?\n/).map(line => {
        const l = line.trim()
        if (!l) return line
        if (l.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, u) => 'URI="' + wrap(u) + '"')
        return wrap(l)
      }).join('\n')
      return new Response(out, { status: 200, headers: {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-store',
      } })
    }
    return new Response(text, { status: upstream.status, headers: { 'Content-Type': ctype || 'text/plain', 'Cache-Control': 'no-store' } })
  }

  const out = new Headers()
  for (const h of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'Cache-Control', 'Last-Modified', 'ETag']) {
    const v = upstream.headers.get(h)
    if (v) out.set(h, v)
  }
  if (raw) out.set('Cache-Control', 'no-store')
  return new Response(upstream.body, { status: upstream.status, headers: out })
}
