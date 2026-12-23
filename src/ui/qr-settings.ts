import { DEFAULT_QR_LOOK, qrSquares, type QrDither, type QrFraming, type QrInk, type QrLookSettings, type QrMarks } from '../core/qr-look'

// QR Art's settings, remembered in localStorage between visits, and checked
// field by field when they're read back (as the other tabs' are).

export const QR_STORAGE_KEY = 'b0r3d_qr_art_settings'

const MARKS: readonly QrMarks[] = ['all', 'corners', 'none']
const DITHERS: readonly QrDither[] = ['floyd', 'atkinson', 'bayer4', 'none']
const INKS: readonly QrInk[] = ['two', 'picture']
const FRAMINGS: readonly QrFraming[] = ['fill', 'fit']

const whole = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : fallback
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback)
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const colour = (v: unknown, fallback: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback)

/** QR Art settings checked field by field: anything missing or odd keeps base's value. */
export function checkQrSettings(loaded: unknown, base: QrLookSettings = DEFAULT_QR_LOOK): QrLookSettings {
  const l = (loaded && typeof loaded === 'object' ? loaded : {}) as Record<string, unknown>
  return {
    squares: qrSquares(whole(l.squares, 21, 177, base.squares)),
    framing: oneOf(l.framing, FRAMINGS, base.framing),
    marks: oneOf(l.marks, MARKS, base.marks),
    border: bool(l.border, base.border),
    brightness: whole(l.brightness, -100, 100, base.brightness),
    contrast: whole(l.contrast, -100, 100, base.contrast),
    detail: whole(l.detail, 0, 100, base.detail),
    dither: oneOf(l.dither, DITHERS, base.dither),
    code: whole(l.code, 0, 100, base.code),
    seed: whole(l.seed, 0, 0xffffffff, base.seed),
    invert: bool(l.invert, base.invert),
    ink: oneOf(l.ink, INKS, base.ink),
    dark: colour(l.dark, base.dark),
    light: colour(l.light, base.light)
  }
}

export function loadQrSettings(): QrLookSettings {
  try {
    const raw = localStorage.getItem(QR_STORAGE_KEY)
    if (raw) return checkQrSettings(JSON.parse(raw))
  } catch {
    // Storage disabled, or not JSON.
  }
  return { ...DEFAULT_QR_LOOK }
}

export function saveQrSettings(settings: QrLookSettings): void {
  try {
    localStorage.setItem(QR_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage disabled or quota
  }
}
