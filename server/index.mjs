import http from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { timingSafeEqual, createHash } from 'node:crypto'
const root = fileURLToPath(new URL('../dist/', import.meta.url)),
  port = Number(process.env.PORT || 3000)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json',
}
const json = (r, status, obj) => {
  r.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  r.end(JSON.stringify(obj))
}
const hash = (s) => createHash('sha256').update(s).digest()
let active = 0
async function edit(req, res) {
  if (!process.env.AI_API_KEY) return json(res, 503, { error: 'AI-провайдер ещё не подключён' })
  const access = process.env.AI_ACCESS_TOKEN
  if (access && !timingSafeEqual(hash(req.headers.authorization ?? ''), hash('Bearer ' + access)))
    return json(res, 401, { error: 'Проверьте ключ доступа к студии' })
  if (req.headers['sec-fetch-site'] === 'cross-site')
    return json(res, 403, { error: 'Запрос с другого сайта отклонён' })
  if (active >= 2) return json(res, 429, { error: 'Сервис занят. Повторите запрос позже' })
  active++
  try {
    const chunks = []
    let total = 0
    for await (const chunk of req) {
      total += chunk.length
      if (total > 25 * 1024 * 1024)
        return json(res, 413, { error: 'Максимальный размер запроса — 25 МБ' })
      chunks.push(chunk)
    }
    let form
    try {
      form = await new Response(Buffer.concat(chunks), {
        headers: { 'content-type': req.headers['content-type'] ?? '' },
      }).formData()
    } catch {
      return json(res, 400, { error: 'Некорректная форма' })
    }
    const image = form.get('image'),
      prompt = form.get('prompt')
    if (
      !(image instanceof Blob) ||
      image.type !== 'image/png' ||
      !image.size ||
      typeof prompt !== 'string' ||
      !prompt.trim() ||
      prompt.length > 4000
    )
      return json(res, 400, { error: 'Передайте PNG и описание изменения' })
    const body = new FormData()
    body.set('image', image, 'image.png')
    body.set('prompt', prompt)
    body.set('model', process.env.AI_MODEL || 'gpt-image-1')
    const endpoint =
      (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '') + '/images/edits'
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.AI_API_KEY },
      body,
      signal: AbortSignal.timeout(180000),
    })
    if (!upstream.ok)
      return json(res, 502, {
        error:
          'Провайдер отклонил запрос (HTTP ' +
          upstream.status +
          '). Проверьте модель, ключ и квоту.',
      })
    const result = await upstream.json(),
      encoded = result.data?.[0]?.b64_json
    if (typeof encoded !== 'string')
      return json(res, 502, { error: 'Провайдер должен вернуть изображение в data[0].b64_json' })
    const bytes = Buffer.from(encoded, 'base64')
    if (!bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
      return json(res, 502, { error: 'Провайдер должен вернуть PNG' })
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' })
    res.end(bytes)
  } catch {
    return json(res, 502, { error: 'Не удалось получить изображение от провайдера' })
  } finally {
    active--
  }
}
const server = http.createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if (path === '/api/status' && req.method === 'GET')
      return json(res, 200, {
        configured: !!process.env.AI_API_KEY,
        auth: !!process.env.AI_ACCESS_TOKEN,
      })
    if (path === '/api/edit' && req.method === 'POST') return await edit(req, res)
    if (!['GET', 'HEAD'].includes(req.method))
      return json(res, 405, { error: 'Метод не поддерживается' })
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path))
    if (!file.startsWith(resolve(root) + sep)) return json(res, 404, { error: 'Файл не найден' })
    const info = await stat(file)
    if (!info.isFile()) return json(res, 404, { error: 'Файл не найден' })
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': /[-_][A-Za-z0-9_-]{8}\./.test(file)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    })
    if (req.method === 'HEAD') res.end()
    else
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
  } catch {
    if (!res.headersSent) json(res, 404, { error: 'Файл не найден' })
    else res.destroy()
  }
})
server.listen(port, '0.0.0.0', () =>
  console.log('imagestudio listening on ' + server.address().port),
)
