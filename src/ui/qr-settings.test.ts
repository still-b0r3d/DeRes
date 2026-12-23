import { describe, expect, it } from 'vitest'
import { DEFAULT_QR_LOOK } from '../core/qr-look'
import { checkQrSettings } from './qr-settings'

describe('QR Art’s remembered settings', () => {
  it('come back as they were', () => {
    const s = { ...DEFAULT_QR_LOOK, squares: 45, marks: 'corners', code: 80, seed: 12345, ink: 'picture', dark: '#112233' } as const
    expect(checkQrSettings(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })

  it('fall back one by one when they’re odd', () => {
    expect(checkQrSettings(null)).toEqual(DEFAULT_QR_LOOK)
    expect(checkQrSettings({ squares: 9999, marks: 'some', code: -5, dark: 'red', light: '#ABCDEF', dither: 7, border: 'yes', seed: NaN })).toEqual({
      ...DEFAULT_QR_LOOK,
      squares: 177,
      code: 0,
      light: '#abcdef'
    })
    expect(checkQrSettings({ squares: 40 }).squares).toBe(41)
  })
})
