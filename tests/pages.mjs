import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { chromium } from '@playwright/test'

// Use a project subpath to catch accidentally root-relative asset and API requests.
test('Pages loads under /imagestudio/ and keeps AI offline', async () => {
  const baseURL = 'http://127.0.0.1:4174/imagestudio/'
  const server = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--outDir',
      'dist-pages',
      '--base',
      '/imagestudio/',
      '--host',
      '127.0.0.1',
      '--port',
      '4174',
      '--strictPort',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  let browser
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw Error('Vite preview exited')
      if (
        await fetch(baseURL)
          .then((r) => r.ok)
          .catch(() => false)
      )
        break
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
    const page = await browser.newPage()
    const requested = [],
      failures = []
    page.on('request', (r) => {
      if (r.url().startsWith('http')) requested.push(r.url())
    })
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) failures.push(r.url())
    })
    await page.goto(baseURL)
    assert.match(await page.title(), /^imagestudio/)
    await page.waitForFunction(() => {
      const c = document.querySelector('.canvas-box canvas')
      return c?.width === 1600 && c.getContext('2d').getImageData(800, 400, 1, 1).data[3] === 255
    })
    await page.getByRole('button', { name: 'AI Studio Доработка изображения' }).click()
    await page.getByText('В демоверсии AI отключён.', { exact: false }).waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Доработать', exact: true }).isDisabled(),
      true,
    )
    assert.ok(requested.includes(baseURL + 'assets/alpine.jpg'))
    assert.ok(requested.includes(baseURL + 'imagestudio.svg'))
    assert.deepEqual(
      requested.filter((url) => !url.startsWith(baseURL) || url.includes('/api/')),
      [],
    )
    assert.deepEqual(failures, [])
  } finally {
    await browser?.close()
    if (server.exitCode === null) {
      const exit = once(server, 'exit')
      server.kill()
      await exit
    }
  }
})
