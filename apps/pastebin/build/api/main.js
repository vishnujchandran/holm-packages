const MAX_BYTES = 64 * 1024
const SLUG_ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const TTL = {
  '10m': 10 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  never: null,
}

const security = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'strict-origin',
  'X-Content-Type-Options': 'nosniff',
}
const htmlHeaders = {
  ...security,
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'",
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
}
function randomSlug(length = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join('')
}
function validSlug(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(value)
}
function now() {
  return Date.now()
}
function expired(paste) {
  return Number.isFinite(paste.expiresAt) && paste.expiresAt <= now()
}
function pasteUrl(url, slug) {
  return new URL('/' + slug, url).toString()
}
function page(title, body) {
  return new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/app.css">
</head>
<body>
${body}
</body>
</html>`, { headers: htmlHeaders })
}
function notFound() {
  return page('Paste not found', `<main class="panel"><a class="brand" href="/">Paste Bin</a><h1>Paste not found</h1><p>The paste does not exist or has expired.</p><p><a href="/">Create a new paste</a></p></main>`)
}
function findPaste(ds, slug) {
  const paste = ds.findOne('pastes', { slug })
  if (!paste) return null
  if (expired(paste)) {
    ds.delete('pastes', { id: paste.id })
    return null
  }
  return paste
}
async function createPaste(request, env, url) {
  const type = request.headers.get('Content-Type') || ''
  let text = ''
  let title = ''
  let ttl = '1d'
  let burnAfterRead = false
  if (type.includes('application/json')) {
    const input = await request.json().catch(() => null)
    if (!input || typeof input !== 'object') return Response.json({ error: 'Invalid JSON' }, { status: 400, headers: security })
    text = String(input.text || '')
    title = String(input.title || '')
    ttl = String(input.ttl || '1d')
    burnAfterRead = input.burnAfterRead === true
  } else if (type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data')) {
    const form = await request.formData()
    text = String(form.get('text') || '')
    title = String(form.get('title') || '')
    ttl = String(form.get('ttl') || '1d')
    burnAfterRead = form.get('burnAfterRead') === 'on'
  } else {
    text = await request.text()
  }
  const bytes = new TextEncoder().encode(text)
  if (!text.trim()) return Response.json({ error: 'Paste text is required' }, { status: 400, headers: security })
  if (bytes.byteLength > MAX_BYTES) return Response.json({ error: 'Paste is too large' }, { status: 413, headers: security })
  if (!(ttl in TTL)) ttl = '1d'
  const ds = env.holm.app.ds
  let slug
  for (let i = 0; i < 10; i++) {
    slug = randomSlug()
    if (!ds.findOne('pastes', { slug })) break
    slug = null
  }
  if (!slug) return Response.json({ error: 'Could not allocate paste id' }, { status: 500, headers: security })
  const deleteToken = randomSlug(18)
  const createdAt = now()
  ds.insert('pastes', {
    slug,
    title: title.slice(0, 120),
    text,
    ttl,
    burnAfterRead,
    deleteToken,
    createdAt,
    expiresAt: TTL[ttl] == null ? null : createdAt + TTL[ttl],
    reads: 0,
  })
  const location = pasteUrl(url, slug)
  if (type.includes('application/json') || !type.includes('form')) {
    return Response.json({ url: location, slug, deleteToken, deleteUrl: location + '?delete=' + deleteToken }, { headers: security })
  }
  return Response.redirect(location, 303)
}
function renderPaste(paste, url) {
  const title = paste.title || paste.slug
  const expires = paste.expiresAt ? new Date(paste.expiresAt).toISOString() : 'never'
  return page(title, `<main class="paste">
<nav><a class="brand" href="/">Paste Bin</a><span class="muted">${escapeHtml(paste.slug)}</span></nav>
<header><h1>${escapeHtml(title)}</h1><p>Expires: ${escapeHtml(expires)}${paste.burnAfterRead ? ' · burn after read' : ''}</p></header>
<pre><code>${escapeHtml(paste.text)}</code></pre>
<footer><a href="/${escapeHtml(paste.slug)}/raw">raw</a><a href="/${escapeHtml(paste.slug)}">permalink</a></footer>
</main>`)
}
function home() {
  return page('Paste Bin', `<main class="home">
<section class="hero"><p class="eyebrow">Rust idea, Holm-native JavaScript port</p><h1>Share text without leaving your node.</h1><p>Create short-lived pastes for code, logs and notes. No external services, no database to run, no container.</p></section>
<form method="post" action="/api/pastes" class="composer">
<label>Title <input name="title" maxlength="120" placeholder="optional"></label>
<label>Paste <textarea name="text" required maxlength="65536" spellcheck="false" placeholder="Paste code, logs or notes here"></textarea></label>
<div class="row"><label>Expires <select name="ttl"><option value="10m">10 minutes</option><option value="1h">1 hour</option><option value="1d" selected>1 day</option><option value="7d">7 days</option><option value="never">Never</option></select></label><label class="check"><input type="checkbox" name="burnAfterRead"> Burn after first read</label></div>
<button>Create paste</button>
</form>
</main>`)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const ds = env.holm.app.ds
    if (request.method === 'GET' && url.pathname === '/') return home()
    if (request.method === 'POST' && url.pathname === '/api/pastes') return createPaste(request, env, url)
    const match = url.pathname.match(/^\/([A-Za-z0-9_-]{4,64})(?:\/(raw))?$/)
    if (match && request.method === 'GET') {
      const slug = match[1]
      const paste = findPaste(ds, slug)
      if (!paste) return notFound()
      if (url.searchParams.get('delete') && url.searchParams.get('delete') === paste.deleteToken) {
        ds.delete('pastes', { id: paste.id })
        return page('Paste deleted', `<main class="panel"><a class="brand" href="/">Paste Bin</a><h1>Paste deleted</h1><p><a href="/">Create another paste</a></p></main>`)
      }
      if (match[2] === 'raw') return new Response(paste.text, { headers: { ...security, 'Content-Type': 'text/plain; charset=utf-8' } })
      if (paste.burnAfterRead) ds.delete('pastes', { id: paste.id })
      else ds.update('pastes', { id: paste.id }, { $inc: { reads: 1 } })
      return renderPaste(paste, url)
    }
    if (request.method === 'DELETE' && match) {
      const paste = findPaste(ds, match[1])
      if (!paste) return Response.json({ ok: true }, { headers: security })
      if (request.headers.get('X-Delete-Token') !== paste.deleteToken) return Response.json({ error: 'Forbidden' }, { status: 403, headers: security })
      ds.delete('pastes', { id: paste.id })
      return Response.json({ ok: true }, { headers: security })
    }
    if (validSlug(url.pathname.slice(1))) return notFound()
    return env.holm.web.fetch(request)
  },
}
