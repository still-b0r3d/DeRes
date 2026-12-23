// QR Art: a picture drawn the way a QR code looks. It isn't a code and doesn't
// scan (qr.b0r3d.org makes the ones that do): it's the squares, the three big
// corners and the restless pattern in between, with a picture showing through.
//
// The steps: the picture is averaged into as many squares as asked for, its
// brightness, contrast and detail are set, some squares become made-up "code",
// the rest become only dark and light (dithered), and the marks of a real code
// go on top. Every step is in whole numbers, or rounded with floor(x + 0.5),
// so b0r3d DeRes for Windows makes the same picture square for square
// (src/test/qr-look-fixtures.json holds the two together).

export type QrMarks = 'all' | 'corners' | 'none'
export type QrDither = 'floyd' | 'atkinson' | 'bayer4' | 'none'
export type QrInk = 'two' | 'picture'
export type QrFraming = 'fill' | 'fit'

export interface QrLookSettings {
  /** Squares across, without the border: 21 to 177 in steps of 4, the sizes real codes come in. */
  squares: number
  framing: QrFraming
  /** The three corners with the dotted lines and small squares, the corners alone, or nothing. */
  marks: QrMarks
  /** Four light squares all the way round, as on a real code. */
  border: boolean
  brightness: number
  contrast: number
  detail: number
  dither: QrDither
  /** 0 to 100: how much of it is made up, so the plain parts look like code too. */
  code: number
  /** Which made-up code: another number, another pattern. */
  seed: number
  invert: boolean
  /** Two colours, or the picture's own (dark squares darkened, light ones lightened). */
  ink: QrInk
  dark: string
  light: string
}

export const QR_MIN_SQUARES = 21
export const QR_MAX_SQUARES = 177
export const QR_BORDER = 4

export const DEFAULT_QR_LOOK: Readonly<QrLookSettings> = {
  squares: 97,
  framing: 'fill',
  marks: 'all',
  border: true,
  brightness: -10,
  contrast: 20,
  detail: 60,
  dither: 'floyd',
  code: 12,
  seed: 1995,
  invert: false,
  ink: 'two',
  dark: '#000000',
  light: '#ffffff'
}

/** Two colours to pick at a time: a machine's darkest and lightest. */
export const QR_COLOURS: readonly { id: string; name: string; dark: string; light: string }[] = [
  { id: 'bw', name: 'Black and white', dark: '#000000', light: '#ffffff' },
  { id: 'gameboy', name: 'Game Boy', dark: '#081820', light: '#e0f8d0' },
  { id: 'virtualboy', name: 'Virtual Boy', dark: '#000000', light: '#ff0000' },
  { id: 'nokia', name: 'Nokia 3310', dark: '#1c281a', light: '#879b6f' },
  { id: 'receipt', name: 'Receipt', dark: '#232323', light: '#f3f0e8' },
  { id: 'b0r3d', name: 'b0r3d', dark: '#131313', light: '#00ff9d' }
]

export interface QrLook {
  /** Squares across, the border included. */
  size: number
  /** size × size, 1 where it's dark. */
  dark: Uint8Array
  /** size × size × 3: every square's colour. */
  rgb: Uint8Array
  /** How many of the squares are dark, in percent (the border left out). */
  darkPercent: number
}

/** The nearest number of squares a real code could have. */
export function qrSquares(n: number): number {
  const v = Math.floor((n - 17) / 4 + 0.5)
  return 17 + 4 * Math.min(40, Math.max(1, v))
}

/** A picture averaged into squares × squares: each one's colour (3 bytes), and white where there's no picture. */
export function averageSquares(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, squares: number, framing: QrFraming): Uint8Array {
  const out = new Uint8Array(squares * squares * 3)
  const side = framing === 'fit' ? Math.max(width, height) : Math.min(width, height)
  const left = Math.floor((width - side) / 2)
  const top = Math.floor((height - side) / 2)
  const from = (i: number) => Math.floor((i * side) / squares)
  for (let y = 0; y < squares; y++) {
    const y0 = top + from(y)
    const y1 = Math.max(y0 + 1, top + from(y + 1))
    for (let x = 0; x < squares; x++) {
      const x0 = left + from(x)
      const x1 = Math.max(x0 + 1, left + from(x + 1))
      let r = 0
      let g = 0
      let b = 0
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          if (px < 0 || py < 0 || px >= width || py >= height) {
            r += 255
            g += 255
            b += 255
            continue
          }
          const p = (py * width + px) * 4
          const a = rgba[p + 3]
          // on white, where it's see-through
          r += a === 255 ? rgba[p] : Math.floor((rgba[p] * a + 255 * (255 - a) + 127) / 255)
          g += a === 255 ? rgba[p + 1] : Math.floor((rgba[p + 1] * a + 255 * (255 - a) + 127) / 255)
          b += a === 255 ? rgba[p + 2] : Math.floor((rgba[p + 2] * a + 255 * (255 - a) + 127) / 255)
        }
      }
      const n = (y1 - y0) * (x1 - x0)
      const half = Math.floor(n / 2)
      const o = (y * squares + x) * 3
      out[o] = Math.floor((r + half) / n)
      out[o + 1] = Math.floor((g + half) / n)
      out[o + 2] = Math.floor((b + half) / n)
    }
  }
  return out
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)
const round = (v: number) => Math.floor(v + 0.5)
const luma = (r: number, g: number, b: number) => (54 * r + 183 * g + 19 * b + 128) >> 8

/** The marks: -1 where the picture goes, else 0 (light) or 1 (dark). */
export function qrMarks(squares: number, marks: QrMarks): Int8Array {
  const grid = new Int8Array(squares * squares).fill(-1)
  if (marks === 'none') return grid
  const put = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && y >= 0 && x < squares && y < squares) grid[y * squares + x] = dark ? 1 : 0
  }
  const version = (squares - 17) / 4
  if (marks === 'all') {
    // the small squares: a grid of them, but for the three corners
    if (version >= 2) {
      const count = Math.floor(version / 7) + 2
      const step = version === 32 ? 26 : Math.ceil((squares - 13) / (2 * count - 2)) * 2
      const at = [6]
      for (let k = count - 2; k >= 0; k--) at.push(squares - 7 - k * step)
      for (const cy of at) {
        for (const cx of at) {
          const corner = (cx === 6 && cy === 6) || (cx === 6 && cy === squares - 7) || (cx === squares - 7 && cy === 6)
          if (corner) continue
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
          }
        }
      }
    }
    // the dotted lines between the corners
    for (let i = 8; i < squares - 8; i++) {
      put(i, 6, i % 2 === 0)
      put(6, i, i % 2 === 0)
    }
  }
  // the big ones, with a light line round them
  for (const [cx, cy] of [
    [3, 3],
    [squares - 4, 3],
    [3, squares - 4]
  ]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        put(cx + dx, cy + dy, ring !== 2 && ring !== 4)
      }
    }
  }
  return grid
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** The averaged squares through the settings: which are dark, and what colour each one is. */
export function qrLook(averages: Uint8Array, s: QrLookSettings): QrLook {
  const n = s.squares
  const marks = qrMarks(n, s.marks)

  // How bright each square is, with the detail that averaging blurred brought back
  const flat = new Int32Array(n * n)
  for (let i = 0; i < n * n; i++) flat[i] = luma(averages[i * 3], averages[i * 3 + 1], averages[i * 3 + 2])
  const factor = s.contrast >= 0 ? 1 + s.contrast / 50 : 1 + s.contrast / 100
  const value = new Int32Array(n * n)
  // The made-up code: whole squares of it, dark or light by chance. (Mixed into the picture before the
  // dithering, it came out as an even sprinkle, and a real code is clumpy.) -1 where the picture goes.
  const made = new Int8Array(n * n).fill(-1)
  let random = (s.seed ^ 0x9e3779b9) >>> 0 || 1
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      let around = 0
      for (let dy = -1; dy <= 1; dy++) {
        const row = Math.min(n - 1, Math.max(0, y + dy)) * n
        for (let dx = -1; dx <= 1; dx++) around += flat[row + Math.min(n - 1, Math.max(0, x + dx))]
      }
      let v = clamp(flat[i] + round(((9 * flat[i] - around) * s.detail) / 300))
      v = clamp(round((v - 128) * factor + 128 + s.brightness * 1.28))
      if (s.invert) v = 255 - v
      value[i] = v
      // xorshift32: the same row of numbers in any language
      random ^= random << 13
      random ^= random >>> 17
      random ^= random << 5
      random >>>= 0
      if (marks[i] < 0 && (random >>> 24) * 100 < s.code * 256) made[i] = (random >>> 16) & 1
    }
  }

  // Dark or light, nothing in between. In sixteenths, so the errors stay whole numbers.
  const light = new Uint8Array(n * n)
  if (s.dither === 'bayer4' || s.dither === 'none') {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const limit = s.dither === 'none' ? 128 : BAYER4[(y & 3) * 4 + (x & 3)] * 16 + 8
        const i = y * n + x
        light[i] = made[i] >= 0 ? made[i] : value[i] >= limit ? 1 : 0
      }
    }
  } else {
    const left = new Int32Array(n * n)
    for (let i = 0; i < n * n; i++) left[i] = value[i] * 16
    const add = (x: number, y: number, e: number) => {
      if (x >= 0 && x < n && y < n) left[y * n + x] += e
    }
    for (let y = 0; y < n; y++) {
      // there and back again, or the errors all lean one way
      const step = y % 2 === 0 ? 1 : -1
      for (let k = 0; k < n; k++) {
        const x = step === 1 ? k : n - 1 - k
        const i = y * n + x
        if (marks[i] >= 0) continue // a mark hides it: nothing to make up for
        if (made[i] >= 0) {
          light[i] = made[i]
          continue
        }
        const on = left[i] >= 2040
        light[i] = on ? 1 : 0
        const e = left[i] - (on ? 4080 : 0)
        if (s.dither === 'floyd') {
          const a = (e * 7) >> 4
          const b = (e * 3) >> 4
          const c = (e * 5) >> 4
          add(x + step, y, a)
          add(x - step, y + 1, b)
          add(x, y + 1, c)
          add(x + step, y + 1, e - a - b - c)
        } else {
          const part = e >> 3
          add(x + step, y, part)
          add(x + 2 * step, y, part)
          add(x - step, y + 1, part)
          add(x, y + 1, part)
          add(x + step, y + 1, part)
          add(x, y + 2, part)
        }
      }
    }
  }

  const pad = s.border ? QR_BORDER : 0
  const size = n + pad * 2
  const dark = new Uint8Array(size * size)
  const rgb = new Uint8Array(size * size * 3)
  const inkDark = hexRgb(s.dark)
  const inkLight = hexRgb(s.light)
  for (let i = 0; i < size * size; i++) rgb.set(inkLight, i * 3)
  let darkCount = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const isDark = marks[i] >= 0 ? marks[i] === 1 : light[i] === 0
      const o = (y + pad) * size + x + pad
      dark[o] = isDark ? 1 : 0
      if (isDark) darkCount++
      if (s.ink === 'two' || marks[i] >= 0) rgb.set(isDark ? inkDark : inkLight, o * 3)
      else rgb.set(ownColour(averages[i * 3], averages[i * 3 + 1], averages[i * 3 + 2], isDark), o * 3)
    }
  }
  return { size, dark, rgb, darkPercent: round((100 * darkCount) / (n * n)) }
}

/** A square's own colour, dark enough for a dark one or light enough for a light one. */
function ownColour(r: number, g: number, b: number, dark: boolean): [number, number, number] {
  const y = luma(r, g, b)
  if (dark) {
    if (y <= 72) return [r, g, b]
    const part = (c: number) => Math.floor((c * 72) / y)
    return [part(r), part(g), part(b)]
  }
  if (y >= 208) return [r, g, b]
  const part = (c: number) => 255 - Math.floor(((255 - c) * 47) / (255 - y))
  return [clamp(part(r)), clamp(part(g)), clamp(part(b))]
}

export function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
