import { test, expect, type Page } from '@playwright/test'
async function pixel(page: Page, x: number, y: number) {
  return page
    .locator('canvas')
    .evaluate(
      (c, p) => [...(c as HTMLCanvasElement).getContext('2d')!.getImageData(p.x, p.y, 1, 1).data],
      { x, y },
    )
}
async function point(page: Page, x: number, y: number) {
  const c = page.locator('canvas')
  const r = await c.boundingBox()
  const dim = await c.evaluate((e) => ({
    w: (e as HTMLCanvasElement).width,
    h: (e as HTMLCanvasElement).height,
  }))
  await page.mouse.click(r!.x + (x * r!.width) / dim.w, r!.y + (y * r!.height) / dim.h)
}
test('постер, история, экспорт и сохранение проекта', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect.poll(() => pixel(page, 800, 500)).not.toEqual([0, 0, 0, 0])
  await page.screenshot({ path: 'test-results/workspace.png' })
  await page.getByRole('button', { name: 'Скрыть Горный пейзаж', exact: true }).click()
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Скрыть Горный пейзаж', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click()
  let download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Экспортировать', exact: true }).click()
  expect((await download).suggestedFilename()).toMatch(/\.png$/)
  await page.getByRole('button', { name: 'Файл', exact: true }).click()
  download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Сохранить проект' }).click()
  const project = await download
  expect(project.suggestedFilename()).toMatch(/\.imagestudio$/)
  await project.saveAs('test-results/saved.imagestudio')
  await page.locator('input[type=file]').setInputFiles('test-results/saved.imagestudio')
  await expect(page.locator('.layer-row')).toHaveCount(5)
  expect(errors).toEqual([])
})
test('кисть, маска, восстановление и редактирование отдельного канала', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Файл', exact: true }).click()
  await page.getByRole('button', { name: 'Новый проект', exact: true }).click()
  await page.getByLabel('Ширина, px').fill('100')
  await page.getByLabel('Высота, px').fill('100')
  await page.getByRole('button', { name: 'Создать', exact: true }).click()
  await page.getByRole('button', { name: 'Кисть (B)', exact: true }).click()
  await point(page, 50, 50)
  await expect.poll(() => pixel(page, 50, 50)).toEqual([40, 44, 39, 255])
  await page.getByRole('button', { name: 'Добавить или редактировать маску' }).click()
  await point(page, 50, 50)
  await expect.poll(() => pixel(page, 50, 50)).toEqual([0, 0, 0, 0])
  await page.getByRole('button', { name: 'Кисть (B)', exact: true }).click()
  await point(page, 50, 50)
  await expect.poll(() => pixel(page, 50, 50)).toEqual([40, 44, 39, 255])
  await page.getByRole('button', { name: 'Маска ×' }).click()
  await page.getByRole('button', { name: 'Каналы', exact: true }).click()
  await page.getByRole('button', { name: 'Красный R' }).click()
  await page.getByRole('button', { name: 'Ластик (E)' }).click()
  await point(page, 50, 50)
  await expect.poll(() => pixel(page, 50, 50)).toEqual([0, 0, 0, 255])
  await page.getByRole('button', { name: 'RGB RGB' }).click()
  await expect.poll(() => pixel(page, 50, 50)).toEqual([0, 44, 39, 255])
})
test('мобильный инспектор и AI без провайдера', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByTitle('Панель слоёв').click()
  await page.getByRole('button', { name: 'AI Studio Доработка изображения' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText(/Для подключения задайте/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Доработать', exact: true })).toBeDisabled()
})
test('PSD сохраняет порядок, непрозрачность, маску и пиксели при повторном открытии', async ({
  page,
}) => {
  await page.goto('/')
  await expect.poll(() => pixel(page, 800, 500)).not.toEqual([0, 0, 0, 0])
  await page.getByRole('button', { name: 'Добавить или редактировать маску' }).click()
  await point(page, 800, 500)
  const before = await pixel(page, 800, 500)
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click()
  await page.getByLabel('Формат').selectOption('psd')
  const promise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Экспортировать', exact: true }).click()
  const file = await promise
  await file.saveAs('test-results/roundtrip.psd')
  await page.locator('input[type=file]').setInputFiles('test-results/roundtrip.psd')
  await expect(page.locator('.thumb-paint')).toHaveCount(5)
  await expect(page.locator('.mask-thumb')).toHaveCount(1)
  await expect.poll(() => pixel(page, 800, 500)).toEqual(before)
  await page.getByRole('button', { name: 'Тёплый свет', exact: true }).click()
  await expect(page.getByLabel('Непрозрачность', { exact: true })).toHaveValue('12')
  await expect(page.getByLabel('Режим наложения')).toHaveValue('soft-light')
})
test('коррекция слоя, копирование выделения и обрезка проходят через интерфейс', async ({
  page,
}) => {
  await page.goto('/')
  await expect.poll(() => pixel(page, 800, 500)).not.toEqual([0, 0, 0, 0])
  const initial = await pixel(page, 800, 500)
  await page.getByRole('button', { name: 'Изображение', exact: true }).click()
  await page.getByRole('button', { name: 'Уровни и цвет…' }).click()
  await page.getByRole('slider', { name: 'Насыщенность' }).fill('0')
  await page.getByRole('button', { name: 'Применить' }).click()
  await expect.poll(() => pixel(page, 800, 500)).not.toEqual(initial)
  await page.keyboard.press('Control+z')
  await expect.poll(() => pixel(page, 800, 500)).toEqual(initial)
  const rect = (await page.locator('canvas').boundingBox())!
  async function drag() {
    await page.mouse.move(rect.x + rect.width * 0.2, rect.y + rect.height * 0.2)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width * 0.6, rect.y + rect.height * 0.6, { steps: 4 })
    await page.mouse.up()
  }
  await page.getByRole('button', { name: 'Выделение (M)', exact: true }).click()
  await drag()
  await page.keyboard.press('Control+c')
  await expect(page.getByRole('status')).toHaveText('Фрагмент скопирован')
  await page.keyboard.press('Control+v')
  await expect(page.locator('.layer-row')).toHaveCount(6)
  await page.getByRole('button', { name: 'Кадрирование (C)', exact: true }).click()
  await drag()
  await expect
    .poll(() => page.locator('canvas').evaluate((e) => (e as HTMLCanvasElement).width))
    .toBeLessThan(650)
})
test('ответ AI появляется сверху отдельным слоем', async ({ page }) => {
  const image = await (await page.request.get('/assets/alpine.jpg')).body()
  await page.route('**/api/status', (r) => r.fulfill({ json: { configured: true, auth: false } }))
  await page.route('**/api/edit', (r) => r.fulfill({ contentType: 'image/jpeg', body: image }))
  await page.goto('/')
  await page.getByRole('button', { name: 'AI Studio Доработка изображения' }).click()
  await page.getByLabel('Как доработать изображение?').fill('Туман в долине')
  await page.getByRole('button', { name: 'Доработать', exact: true }).click()
  await expect(page.locator('.layer-row').first()).toContainText('AI · Туман в долине')
  await expect(page.locator('.layer-row.selected')).toContainText('AI · Туман в долине')
  await expect(page.locator('.layer-row')).toHaveCount(6)
})

test('переименование сохраняет старый проект и приоритет нового автосохранения', async ({
  page,
}) => {
  await page.goto('/')
  const key = 'imagestudio.document.v1'
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull()
  const original = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
  const legacy = { ...original, name: 'Прежний проект' }
  await page.evaluate(
    ({ legacy, key }) => {
      localStorage.removeItem(key)
      localStorage.setItem('forma.document.v1', JSON.stringify(legacy))
    },
    { legacy, key },
  )
  await page.reload()
  await expect(page.locator('.doc-tab')).toContainText('Прежний проект.imagestudio')
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull()
  await page.evaluate((k) => {
    const current = JSON.parse(localStorage.getItem(k)!)
    localStorage.setItem(k, JSON.stringify({ ...current, name: 'Новый проект' }))
  }, key)
  await page.reload()
  await expect(page.locator('.doc-tab')).toContainText('Новый проект.imagestudio')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'old.forma',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(legacy)),
    })
  await expect(page.locator('.doc-tab')).toContainText('Прежний проект.imagestudio')
})
