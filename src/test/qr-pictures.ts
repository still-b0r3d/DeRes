// Made-up pictures for QR Art's checks, in whole numbers, so b0r3d DeRes for
// Windows can make the very same ones.
export type QrTestPicture = 'waves' | 'blocks' | 'see-through'

export function qrTestPicture(kind: QrTestPicture, width: number, height: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      if (kind === 'blocks') {
        const on = ((x >> 4) + (y >> 3)) % 3
        px[o] = on === 0 ? 240 : 30
        px[o + 1] = on === 1 ? 200 : 40
        px[o + 2] = on === 2 ? 220 : 60
        px[o + 3] = 255
      } else {
        px[o] = (x * 3 + y) & 255
        px[o + 1] = (x + y * 2) & 255
        px[o + 2] = ((x * y) >> 4) & 255
        px[o + 3] = kind === 'see-through' ? (x * 5 + y * 3) & 255 : 255
      }
    }
  }
  return px
}
