import { describe, expect, it } from 'vitest'
import { outsideAddress, watchFramedLinks } from './framed'

const GITHUB = 'https://github.com/still-b0r3d'

describe('a link off the b0r3d web', () => {
  it('is any other site', () => {
    expect(outsideAddress(GITHUB, 'img.b0r3d.org')).toBe(GITHUB)
    expect(outsideAddress('http://example.com', 'img.b0r3d.org')).toBe('http://example.com/')
    expect(outsideAddress('https://notb0r3d.org/', 'img.b0r3d.org')).toBe('https://notb0r3d.org/')
    expect(outsideAddress('https://b0r3d.org.example.com/', 'img.b0r3d.org')).toBe('https://b0r3d.org.example.com/')
  })
  it("isn't one of b0r3d's, this site's own, or not a web address", () => {
    for (const href of ['https://b0r3d.org/', 'https://qr.b0r3d.org/', 'https://b0r3d.download/', 'mailto:still@b0r3d.org', 'blob:https://img.b0r3d.org/1', '', 'nonsense']) {
      expect(outsideAddress(href, 'img.b0r3d.org')).toBeNull()
    }
    expect(outsideAddress('http://127.0.0.1:5190/LICENSE.txt', '127.0.0.1:5190')).toBeNull()
  })
})

// A page in a frame, as far as watchFramedLinks looks at one
function page({ framed = true } = {}) {
  const handlers: Record<string, (e: unknown) => void> = {}
  const posted: [unknown, string][] = []
  const parent = { postMessage: (data: unknown, to: string) => posted.push([data, to]) }
  const win: Record<string, unknown> = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    document: { addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn) },
    location: { host: 'img.b0r3d.org' }
  }
  win.parent = framed ? parent : win
  watchFramedLinks(win as unknown as Window)
  const answer = (origin: string, data: unknown = { b0r3d: 'navigator' }, source: unknown = parent) => handlers.message?.({ source, origin, data })
  const click = (href: string, more: object = {}) => {
    const rel = new Set<string>()
    const link = { href, target: '', relList: { add: (r: string) => rel.add(r) } }
    let followed = true
    handlers.click?.({ button: 0, defaultPrevented: false, target: { closest: () => link }, preventDefault: () => (followed = false), ...more })
    return { followed, target: link.target, rel: [...rel] }
  }
  return { posted, answer, click, listens: Object.keys(handlers) }
}

describe('in a window of b0r3d 95', () => {
  it("says it's there, and hands the link to b0r3d Navigator once it has answered", () => {
    const p = page()
    expect(p.posted).toEqual([[{ b0r3d: 'page' }, '*']])
    p.answer('https://b0r3d.org')
    expect(p.click(GITHUB)).toEqual({ followed: false, target: '', rel: [] })
    expect(p.posted[1]).toEqual([{ b0r3d: 'outside-link', href: GITHUB }, 'https://b0r3d.org'])
  })
  it("leaves the b0r3d web's links, and a click meant for a new tab, to the browser", () => {
    const p = page()
    p.answer('https://b0r3d.org')
    expect(p.click('https://b0r3d.org/')).toEqual({ followed: true, target: '', rel: [] })
    for (const more of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      expect(p.click(GITHUB, more)).toEqual({ followed: true, target: '', rel: [] })
    }
    expect(p.posted).toHaveLength(1)
  })
})

describe('in any other frame', () => {
  it('opens a new tab, and listens to nobody who only says so', () => {
    const p = page()
    const newTab = { followed: true, target: '_blank', rel: ['noopener'] }
    expect(p.click(GITHUB)).toEqual(newTab)
    p.answer('https://example.com')
    p.answer('http://b0r3d.org')
    p.answer('https://b0r3d.org.example.com')
    p.answer('null')
    p.answer('https://b0r3d.org', { b0r3d: 'page' })
    p.answer('https://b0r3d.org', null)
    p.answer('https://b0r3d.org', undefined, {})
    expect(p.click(GITHUB)).toEqual(newTab)
    expect(p.posted).toHaveLength(1)
  })
})

describe('in a tab of its own', () => {
  it('does nothing at all', () => {
    const p = page({ framed: false })
    expect(p.listens).toEqual([])
    expect(p.posted).toEqual([])
  })
})
