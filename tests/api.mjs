import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const sample =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aC3sAAAAASUVORK5CYII='
let upstream, server, port, seen
before(async () => {
  upstream = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const f = await new Response(Buffer.concat(chunks), {
      headers: { 'Content-Type': req.headers['content-type'] },
    }).formData()
    seen = {
      path: req.url,
      auth: req.headers.authorization,
      prompt: f.get('prompt'),
      model: f.get('model'),
      size: f.get('image').size,
    }
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ data: [{ b64_json: sample }] }))
  })
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  server = spawn(process.execPath, ['server/index.mjs'], {
    env: {
      ...process.env,
      PORT: '0',
      AI_BASE_URL: 'http://127.0.0.1:' + upstream.address().port + '/v1',
      AI_MODEL: 'test-model',
      AI_API_KEY: 'test-provider',
      AI_ACCESS_TOKEN: 'test-access',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const [line] = await once(server.stdout, 'data')
  port = Number(line.toString().trim().split(' ').at(-1))
})
after(async () => {
  if (server && server.exitCode === null) {
    const stopped = once(server, 'exit')
    server.kill()
    await stopped
  }
  if (upstream) await new Promise((resolve) => upstream.close(resolve))
})
const url = (path) => 'http://127.0.0.1:' + port + path
test('status показывает только параметры подключения', async () => {
  const r = await fetch(url('/api/status'))
  assert.deepEqual(await r.json(), { configured: true, auth: true })
})
test('запрос без ключа студии отклоняется', async () => {
  const r = await fetch(url('/api/edit'), { method: 'POST' })
  assert.equal(r.status, 401)
})
test('адаптер отправляет PNG, модель и промпт и возвращает изображение', async () => {
  const form = new FormData()
  const png = Buffer.from(sample, 'base64')
  form.set('image', new Blob([png], { type: 'image/png' }), 'photo.png')
  form.set('prompt', 'Мягкий свет')
  const r = await fetch(url('/api/edit'), {
    method: 'POST',
    headers: { Authorization: 'Bearer test-access' },
    body: form,
  })
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), png)
  assert.deepEqual(seen, {
    path: '/v1/images/edits',
    auth: 'Bearer test-provider',
    prompt: 'Мягкий свет',
    model: 'test-model',
    size: png.length,
  })
})
