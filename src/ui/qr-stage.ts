import type { QrLook } from '../core/qr-look'
import { h, show } from './dom'

// QR Art's preview: one canvas pixel per square, shown as big as it fits by a
// whole number of screen pixels, so every square is the same size.

export class QrStage {
  readonly el: HTMLElement
  private readonly box: HTMLElement
  private readonly canvas: HTMLCanvasElement
  private readonly statusMsg: HTMLElement
  private readonly readout: HTMLElement
  private look: QrLook | null = null

  constructor() {
    this.canvas = h('canvas', { class: 'qr-canvas', 'data-testid': 'qr-canvas', role: 'img', 'aria-label': 'QR Art preview' })
    this.canvas.hidden = true
    this.statusMsg = h('p', { class: 'stage-msg', hidden: true })
    this.readout = h('p', { class: 'readout', 'data-testid': 'qr-readout' })
    this.box = h('div', { class: 'stage qr-stage' }, this.statusMsg, this.canvas)
    this.el = h('div', { class: 'qr-stage-container' }, this.box, h('div', { class: 'readout-row' }, this.readout))
    window.addEventListener('resize', () => this.fit())
  }

  show(look: QrLook): void {
    this.look = look
    const { size } = look
    this.canvas.width = size
    this.canvas.height = size
    const image = new ImageData(size, size)
    for (let i = 0; i < size * size; i++) {
      image.data[i * 4] = look.rgb[i * 3]
      image.data[i * 4 + 1] = look.rgb[i * 3 + 1]
      image.data[i * 4 + 2] = look.rgb[i * 3 + 2]
      image.data[i * 4 + 3] = 255
    }
    this.canvas.getContext('2d')!.putImageData(image, 0, 0)
    this.canvas.hidden = false
    show(this.statusMsg, false)
    this.fit()
  }

  /** What's under the picture. */
  setReadout(text: string): void {
    this.readout.textContent = text
  }

  private fit(): void {
    if (!this.look || !this.box.clientWidth) return
    const dpr = window.devicePixelRatio || 1
    const room = Math.min(this.box.clientWidth, this.box.clientHeight) - 24
    const times = Math.max(1, Math.floor((room * dpr) / this.look.size))
    const css = `${(this.look.size * times) / dpr}px`
    this.canvas.style.width = css
    this.canvas.style.height = css
  }

  message(text: string): void {
    this.look = null
    this.canvas.hidden = true
    this.readout.textContent = ''
    this.statusMsg.textContent = text
    this.statusMsg.classList.remove('problem')
    show(this.statusMsg, true)
  }

  problem(text: string): void {
    this.statusMsg.textContent = text
    this.statusMsg.classList.add('problem')
    show(this.statusMsg, true)
  }
}
