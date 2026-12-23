import { expect, test, type Page } from '@playwright/test'
import { download, freshPage } from './helpers'

// QR Art: a picture that looks like a QR code, and doesn't scan.

test.beforeEach(async ({ page }) => {
  await freshPage(page)
  await page.getByTestId('tab-qr').click()
})

const slide = (page: Page, id: string, value: number) =>
  page.locator(id).evaluate((el, v) => {
    ;(el as HTMLInputElement).value = String(v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
const press = (page: Page, name: string) => page.locator('#qr-controls-col').getByRole('button', { name, exact: true }).click()

test('starts on the open picture, and the resolution slider changes it', async ({ page }) => {
  await expect(page.getByTestId('qr-readout')).toContainText('97×97 squares')
  await expect(page.getByTestId('qr-readout')).toContainText('doesn’t scan')
  const canvas = page.getByTestId('qr-canvas')
  await expect(canvas).toHaveJSProperty('width', 105)
  await slide(page, '#qr-squares', 41)
  await expect(page.getByTestId('qr-readout')).toContainText('41×41 squares')
  await expect(canvas).toHaveJSProperty('width', 49)
  await page.getByLabel('Light border all the way round').uncheck()
  await expect(canvas).toHaveJSProperty('width', 41)
})

test('saves a crisp PNG in its two colours, at the size it says', async ({ page }) => {
  await press(page, 'Game Boy')
  await press(page, '4×')
  await expect(page.getByTestId('qr-size')).toHaveText('420×420 px')
  const { bytes, download: file } = await download(page, page.getByTestId('qr-download-png'))
  expect(file.suggestedFilename()).toBe('rukus-qr-art-420x420.png')
  const png = await page.evaluate(async (list) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(list)], { type: 'image/png' }))
    const c = document.createElement('canvas')
    c.width = bitmap.width
    c.height = bitmap.height
    const g = c.getContext('2d')!
    g.drawImage(bitmap, 0, 0)
    const { data, width, height } = g.getImageData(0, 0, c.width, c.height)
    const colours = new Set<string>()
    let uneven = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        colours.add([data[i], data[i + 1], data[i + 2]].join())
        // every square is 4×4 of one colour
        if (data[i] !== data[((y - (y % 4)) * width + (x - (x % 4))) * 4]) uneven++
      }
    }
    return { width, height, uneven, colours: [...colours].sort(), corner: [0, 16, 20, 24].map((p) => data[(p * width + p) * 4]) }
  }, [...bytes])
  expect(png).toEqual({ width: 420, height: 420, uneven: 0, colours: ['224,248,208', '8,24,32'], corner: [224, 8, 224, 8] })
})

test('the code: none of it, only it, and another one', async ({ page }) => {
  const picture = () => page.getByTestId('qr-canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL())
  const first = await picture()
  await page.getByTestId('qr-shuffle').click()
  expect(await picture()).not.toBe(first)
  await slide(page, '#qr-code', 0)
  const plain = await picture()
  await page.getByTestId('qr-shuffle').click()
  expect(await picture()).toBe(plain)
})

test('remembers its settings, and Reset puts them back', async ({ page }) => {
  await slide(page, '#qr-squares', 57)
  await press(page, 'Corners only')
  await page.reload()
  await page.getByTestId('tab-qr').click()
  await expect(page.getByTestId('qr-readout')).toContainText('57×57 squares')
  await expect(page.locator('#qr-controls-col').getByRole('button', { name: 'Corners only' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('qr-reset-settings').click()
  await page.getByTestId('qr-reset-settings').click()
  await expect(page.getByTestId('qr-readout')).toContainText('97×97 squares')
})

test('takes a new picture, and says a GIF is only its first frame', async ({ page }) => {
  const canvas = page.getByTestId('qr-canvas')
  const before = await canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL())
  await page.locator('#qr-controls-col').getByRole('button', { name: 'Cat nap' }).click()
  await expect(page.getByTestId('qr-picture-info')).toContainText('cat-nap')
  await expect.poll(() => canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL())).not.toBe(before)
  await expect(page.getByText('uses an animated GIF’s first frame')).toBeHidden()
  await page.locator('#qr-controls-col').getByRole('button', { name: 'Neon cube' }).click()
  await expect(page.getByText('uses an animated GIF’s first frame')).toBeVisible()
})

test('fits a phone, with every square the same size', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const measure = () =>
    page.getByTestId('qr-canvas').evaluate((c) => {
      const b = c.getBoundingClientRect()
      const perSquare = (b.width * devicePixelRatio) / (c as HTMLCanvasElement).width
      return { whole: Math.abs(perSquare - Math.round(perSquare)) < 0.01, inside: b.right <= 360 && b.left >= 0, sideways: document.documentElement.scrollWidth > innerWidth }
    })
  await expect.poll(measure).toEqual({ whole: true, inside: true, sideways: false })
})
