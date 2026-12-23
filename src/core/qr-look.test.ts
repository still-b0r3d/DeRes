import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { qrTestPicture, type QrTestPicture } from '../test/qr-pictures'
import { averageSquares, DEFAULT_QR_LOOK, hexRgb, QR_BORDER, qrLook, qrMarks, qrSquares, type QrLookSettings } from './qr-look'

const FIXTURES = new URL('../test/qr-look-fixtures.json', import.meta.url)

const look = (patch: Partial<QrLookSettings> = {}, kind: QrTestPicture = 'waves', w = 200, h = 160) => {
  const s = { ...DEFAULT_QR_LOOK, ...patch }
  return qrLook(averageSquares(qrTestPicture(kind, w, h), w, h, s.squares, s.framing), s)
}
const plain = (value: number, n = 21) => new Uint8Array(n * n * 3).fill(value)

describe('QR Art: the squares', () => {
  it('only comes in the sizes real codes come in', () => {
    expect([1, 21, 22, 23, 24, 97, 98, 99, 177, 500].map(qrSquares)).toEqual([21, 21, 21, 25, 25, 97, 97, 101, 177, 177])
  })

  it('averages the picture, cropped or fitted, and puts white where there is none', () => {
    const red = new Uint8ClampedArray(40 * 20 * 4)
    for (let i = 0; i < red.length; i += 4) red.set([255, 0, 0, 255], i)
    const fill = averageSquares(red, 40, 20, 21, 'fill')
    expect([...fill.slice(0, 3)]).toEqual([255, 0, 0])
    const fit = averageSquares(red, 40, 20, 21, 'fit')
    expect([...fit.slice(0, 3)]).toEqual([255, 255, 255])
    expect([...fit.slice((10 * 21 + 10) * 3, (10 * 21 + 10) * 3 + 3)]).toEqual([255, 0, 0])
    // see-through is white too
    expect([...averageSquares(new Uint8ClampedArray(8 * 8 * 4), 8, 8, 21, 'fill').slice(0, 3)]).toEqual([255, 255, 255])
  })

  it('still works on a picture smaller than its squares', () => {
    expect(look({ squares: 177 }, 'waves', 3, 2).size).toBe(177 + QR_BORDER * 2)
    expect(look({ squares: 21 }, 'waves', 1, 1).dark.length).toBe(29 * 29)
  })
})

describe('QR Art: the marks', () => {
  const at = (grid: Int8Array, n: number, x: number, y: number) => grid[y * n + x]

  it('has three big corners with a light line round them, and none in the fourth', () => {
    for (const n of [21, 97, 177]) {
      const m = qrMarks(n, 'corners')
      for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
        expect(at(m, n, x, y)).toBe(1)
        expect(at(m, n, x + 1, y + 1)).toBe(0)
        expect(at(m, n, x + 3, y + 3)).toBe(1)
      }
      expect(at(m, n, 7, 0)).toBe(0)
      expect(at(m, n, n - 1, n - 1)).toBe(-1)
    }
  })

  it('puts the small squares where real codes have them', () => {
    // (centres on row 6, 6 left out where it's a corner; from the QR code standard's own table)
    const centres = (n: number) => {
      const m = qrMarks(n, 'all')
      const out: number[] = []
      for (let c = 9; c < n - 7; c++) {
        // on the bottom row of them: a dark dot, light round it, dark round that
        const y = n - 7
        if (at(m, n, c, y) === 1 && at(m, n, c - 1, y) === 0 && at(m, n, c + 1, y) === 0 && at(m, n, c, y - 1) === 0 && at(m, n, c - 2, y - 2) === 1) out.push(c)
      }
      if (at(m, n, n - 7, n - 7) === 1 && at(m, n, n - 6, n - 7) === 0) out.push(n - 7)
      return [...new Set(out)]
    }
    expect(centres(25)).toEqual([18])
    expect(centres(45)).toEqual([22, 38])
    expect(centres(73)).toEqual([26, 46, 66])
    expect(centres(77)).toEqual([26, 48, 70])
    expect(centres(145)).toEqual([34, 60, 86, 112, 138])
    expect(centres(177)).toEqual([30, 58, 86, 114, 142, 170])
  })

  it('leaves them out when asked, and never lets the picture over them', () => {
    expect([...qrMarks(41, 'none')].every((v) => v === -1)).toBe(true)
    const s = { ...DEFAULT_QR_LOOK, squares: 41, border: false }
    for (const value of [0, 255]) {
      const l = qrLook(plain(value, 41), s)
      const m = qrMarks(41, 'all')
      m.forEach((v, i) => {
        if (v >= 0) expect(l.dark[i]).toBe(v)
      })
    }
  })
})

describe('QR Art: the picture and the code', () => {
  const only = { squares: 21, marks: 'none', border: false, detail: 0, brightness: 0, contrast: 0 } as const

  it('is the picture alone at 0% code, and no picture at all at 100%', () => {
    const s = { ...DEFAULT_QR_LOOK, ...only }
    expect(qrLook(plain(255), { ...s, code: 0 }).darkPercent).toBe(0)
    expect(qrLook(plain(0), { ...s, code: 0 }).darkPercent).toBe(100)
    const a = qrLook(plain(255), { ...s, code: 100 })
    const b = qrLook(plain(0), { ...s, code: 100 })
    expect(a.dark).toEqual(b.dark)
    expect(a.darkPercent).toBeGreaterThan(40)
    expect(a.darkPercent).toBeLessThan(60)
  })

  it('keeps grey grey in every dither that can', () => {
    for (const dither of ['floyd', 'bayer4'] as const) {
      const l = qrLook(plain(128, 97), { ...DEFAULT_QR_LOOK, ...only, squares: 97, code: 0, dither })
      expect(Math.abs(l.darkPercent - 50)).toBeLessThanOrEqual(2)
    }
  })

  it('another seed is another code, and the same seed the same', () => {
    expect(look({ seed: 1 }).dark).toEqual(look({ seed: 1 }).dark)
    expect(look({ seed: 1 }).dark).not.toEqual(look({ seed: 2 }).dark)
    // (a seed that would start the row of numbers at 0, where it would stay)
    expect(look({ seed: 0x9e3779b9, code: 100 }).darkPercent).toBeGreaterThan(30)
  })

  it('has two colours, or the picture’s own: dark ones dark, light ones light', () => {
    const two = look({ dark: '#081820', light: '#e0f8d0' })
    const colours = new Set<string>()
    for (let i = 0; i < two.rgb.length; i += 3) colours.add([...two.rgb.slice(i, i + 3)].join())
    expect([...colours].sort()).toEqual(['224,248,208', '8,24,32'])
    const own = look({ ink: 'picture' }, 'blocks')
    const bright = (i: number) => (54 * own.rgb[i * 3] + 183 * own.rgb[i * 3 + 1] + 19 * own.rgb[i * 3 + 2]) / 256
    own.dark.forEach((d, i) => (d ? expect(bright(i)).toBeLessThan(80) : expect(bright(i)).toBeGreaterThan(198)))
    expect(hexRgb('#0a1b2c')).toEqual([10, 27, 44])
  })
})

// The PC program has the same pictures and has to come to the same squares.
describe('QR Art: the check pictures it shares with b0r3d DeRes for Windows', () => {
  const cases: { picture: QrTestPicture; width: number; height: number; settings: QrLookSettings }[] = [
    { picture: 'waves', width: 200, height: 160, settings: { ...DEFAULT_QR_LOOK } },
    { picture: 'blocks', width: 320, height: 200, settings: { ...DEFAULT_QR_LOOK, squares: 21, marks: 'corners', border: false } },
    { picture: 'see-through', width: 90, height: 300, settings: { ...DEFAULT_QR_LOOK, squares: 57, framing: 'fit', dither: 'atkinson', invert: true } },
    { picture: 'waves', width: 511, height: 257, settings: { ...DEFAULT_QR_LOOK, squares: 177, ink: 'picture', contrast: 85, brightness: 33, detail: 100, seed: 4294967295 } },
    { picture: 'blocks', width: 64, height: 64, settings: { ...DEFAULT_QR_LOOK, squares: 145, dither: 'bayer4', contrast: -60, code: 45, seed: 7 } },
    { picture: 'see-through', width: 33, height: 17, settings: { ...DEFAULT_QR_LOOK, squares: 77, dither: 'none', marks: 'none', ink: 'picture', dark: '#1c281a', light: '#879b6f' } },
    { picture: 'waves', width: 1000, height: 40, settings: { ...DEFAULT_QR_LOOK, squares: 25, detail: 0, brightness: -100, contrast: 100, code: 0 } }
  ]
  const made = cases.map((c) => {
    const l = qrLook(averageSquares(qrTestPicture(c.picture, c.width, c.height), c.width, c.height, c.settings.squares, c.settings.framing), c.settings)
    return { ...c, size: l.size, darkPercent: l.darkPercent, sha256: createHash('sha256').update(l.dark).update(l.rgb).digest('hex') }
  })

  it('comes out as it always has (a change here is a change for both programs)', () => {
    if (process.env.WRITE_QR_FIXTURES) writeFileSync(FIXTURES, JSON.stringify(made, null, 2) + '\n')
    expect(made).toEqual(JSON.parse(readFileSync(FIXTURES, 'utf8')))
  })
})
