import { QR_BORDER, QR_COLOURS, QR_MAX_SQUARES, QR_MIN_SQUARES, type QrDither, type QrFraming, type QrLookSettings, type QrMarks } from '../core/qr-look'
import { h, segmented, show, slider, twoStepButton } from './dom'
import { sampleLinks } from './samples'

/** The sizes a saved picture comes in: how many pixels each square gets. */
export const QR_SCALES = [1, 4, 8, 16] as const
export type QrScale = (typeof QR_SCALES)[number]

export interface QrControlsContext {
  get(): QrLookSettings
  set(patch: Partial<QrLookSettings>): void
  openFile(): void
  loadSample(id?: string): void
  scale(): QrScale
  setScale(scale: QrScale): void
  downloadPng(): void
  /** Every setting back to its default (the picture stays). */
  resetSettings(): void
  picture(): { name: string; origW: number; origH: number; frames: number } | null
}

function section(title: string, open: boolean, ...body: (Node | null)[]): HTMLDetailsElement {
  return h('details', { class: 'sec', open }, h('summary', null, title), h('div', { class: 'sec-body' }, ...body))
}

const signed = (v: number) => (v > 0 ? `+${v}` : String(v))

export function buildQrControls(ctx: QrControlsContext): { el: HTMLElement; sync: () => void; status: (t: string) => void } {
  const set = ctx.set

  const pictureInfo = h('p', { class: 'picture-info', 'data-testid': 'qr-picture-info' })
  const gifNote = h('p', { class: 'hint', hidden: true }, 'QR Art uses an animated GIF’s first frame.')
  const imageSec = section(
    'Image',
    true,
    h('button', { type: 'button', class: 'choose', onclick: () => ctx.openFile() }, 'Choose photo'),
    h(
      'p',
      { class: 'hint' },
      sampleLinks((id) => ctx.loadSample(id)),
      h('span', { class: 'sample-line desktop-only' }, 'Or drop a photo on the page, or paste one.')
    ),
    pictureInfo,
    gifNote
  )

  const squares = slider({
    id: 'qr-squares',
    label: 'Squares across',
    min: QR_MIN_SQUARES,
    max: QR_MAX_SQUARES,
    step: 4,
    format: (v) => `${v}×${v}`,
    onInput: (v) => set({ squares: v })
  })
  const framing = segmented<QrFraming>(
    'QR Art framing',
    [
      { value: 'fill', text: 'Crop to fill' },
      { value: 'fit', text: 'Fit it all in' }
    ],
    (v) => set({ framing: v })
  )
  const marks = segmented<QrMarks>(
    'Marks',
    [
      { value: 'all', text: 'All of them' },
      { value: 'corners', text: 'Corners only' },
      { value: 'none', text: 'None' }
    ],
    (v) => set({ marks: v })
  )
  const border = h('input', { type: 'checkbox', id: 'qr-border', onchange: () => set({ border: border.checked }) })
  const squaresSec = section(
    'Squares',
    true,
    squares.el,
    h('div', { class: 'row' }, h('span', { class: 'row-label' }, 'Framing'), framing.el),
    h('div', { class: 'row' }, h('span', { class: 'row-label' }, 'Marks'), marks.el),
    h('label', { class: 'checkbox-row', for: 'qr-border' }, border, h('span', null, 'Light border all the way round'))
  )

  const code = slider({
    id: 'qr-code',
    label: 'Code',
    min: 0,
    max: 100,
    step: 1,
    format: (v) => `${v}%`,
    onInput: (v) => set({ code: v })
  })
  const codeSec = section(
    'Code',
    true,
    code.el,
    h('p', { class: 'hint' }, 'How much of it is made-up code. 0% is only your picture, 100% is only code.'),
    h(
      'button',
      { type: 'button', class: 'small', 'data-testid': 'qr-shuffle', onclick: () => set({ seed: Math.floor(Math.random() * 0xffffffff) }) },
      'Shuffle the code'
    )
  )

  const brightness = slider({ id: 'qr-brightness', label: 'Brightness', min: -100, max: 100, step: 1, format: signed, onInput: (v) => set({ brightness: v }) })
  const contrast = slider({ id: 'qr-contrast', label: 'Contrast', min: -100, max: 100, step: 1, format: signed, onInput: (v) => set({ contrast: v }) })
  const detail = slider({ id: 'qr-detail', label: 'Detail', min: 0, max: 100, step: 1, format: (v) => `${v}%`, onInput: (v) => set({ detail: v }) })
  const dither = segmented<QrDither>(
    'QR Art dither',
    [
      { value: 'floyd', text: 'Floyd–Steinberg' },
      { value: 'atkinson', text: 'Atkinson' },
      { value: 'bayer4', text: 'Bayer 4×4' },
      { value: 'none', text: 'None' }
    ],
    (v) => set({ dither: v })
  )
  const invert = h('input', { type: 'checkbox', id: 'qr-invert', onchange: () => set({ invert: invert.checked }) })
  const adjustSec = section(
    'Adjust',
    false,
    brightness.el,
    contrast.el,
    detail.el,
    h('div', { class: 'row' }, h('span', { class: 'row-label' }, 'Dither'), dither.el),
    h('label', { class: 'checkbox-row', for: 'qr-invert' }, invert, h('span', null, 'Invert the picture'))
  )

  const presets = segmented<string>(
    'QR Art colours',
    [...QR_COLOURS.map((c) => ({ value: c.id, text: c.name })), { value: 'picture', text: 'The picture’s own' }],
    (v) => {
      const c = QR_COLOURS.find((q) => q.id === v)
      if (c) set({ ink: 'two', dark: c.dark, light: c.light })
      else set({ ink: 'picture', dark: '#000000', light: '#ffffff' })
    }
  )
  const picker = (id: string, label: string, pick: (v: string) => void) => {
    const input = h('input', { type: 'color', id, class: 'qr-colour' })
    input.addEventListener('input', () => pick(input.value.toLowerCase()))
    return { input, el: h('label', { class: 'checkbox-row', for: id }, input, h('span', null, label)) }
  }
  const dark = picker('qr-dark', 'Dark squares', (v) => set({ dark: v }))
  const light = picker('qr-light', 'Light squares', (v) => set({ light: v }))
  const colourSec = section('Colours', false, presets.el, dark.el, light.el)

  const scales = segmented<string>(
    'Pixels per square',
    QR_SCALES.map((s) => ({ value: String(s), text: `${s}×` })),
    (v) => ctx.setScale(Number(v) as QrScale)
  )
  const sizeLine = h('p', { class: 'hint', 'data-testid': 'qr-size' })
  const saveBtn = h('button', { type: 'button', class: 'download', 'data-testid': 'qr-download-png', onclick: () => ctx.downloadPng() }, 'Download PNG')
  const statusEl = h('p', { class: 'status-msg', role: 'status', 'data-testid': 'qr-status' })
  const saveSec = section(
    'Save',
    true,
    h('div', { class: 'row' }, h('span', { class: 'row-label' }, 'Pixels per square'), scales.el),
    sizeLine,
    saveBtn,
    statusEl,
    h(
      'p',
      { class: 'hint' },
      'It looks like a QR code, but it isn’t one: phones won’t read it. ',
      h('a', { href: 'https://qr.b0r3d.org/' }, 'b0r3d QR'),
      ' makes the ones that work.'
    )
  )

  const el = h(
    'div',
    { class: 'controls-col', id: 'qr-controls-col' },
    imageSec,
    squaresSec,
    codeSec,
    adjustSec,
    colourSec,
    saveSec,
    h(
      'div',
      { class: 'reset-row' },
      twoStepButton({ label: 'Reset settings', confirmLabel: 'Reset everything?', testid: 'qr-reset-settings', onConfirm: () => ctx.resetSettings() })
    )
  )

  const sync = () => {
    const s = ctx.get()
    const p = ctx.picture()
    pictureInfo.textContent = p ? `${p.name} · ${p.origW}×${p.origH} px` : 'No picture loaded.'
    show(gifNote, !!p && p.frames > 1)
    squares.set(s.squares)
    framing.set(s.framing)
    marks.set(s.marks)
    border.checked = s.border
    code.set(s.code)
    brightness.set(s.brightness)
    contrast.set(s.contrast)
    detail.set(s.detail)
    dither.set(s.dither)
    invert.checked = s.invert
    presets.set(s.ink === 'picture' ? 'picture' : (QR_COLOURS.find((c) => c.dark === s.dark && c.light === s.light)?.id ?? 'custom'))
    dark.input.value = s.dark
    light.input.value = s.light
    const scale = ctx.scale()
    scales.set(String(scale))
    const px = (s.squares + (s.border ? QR_BORDER * 2 : 0)) * scale
    sizeLine.textContent = `${px}×${px} px`
    saveBtn.disabled = !p
  }

  return {
    el,
    sync,
    status(t) {
      statusEl.textContent = t
    }
  }
}
