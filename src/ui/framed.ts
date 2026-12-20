// This site in a window of b0r3d 95, the Windows 95 desktop on b0r3d.org: its browser, b0r3d
// Navigator, shows it in a frame. GitHub and most big sites refuse to be shown in one, so a plain
// link to them left that window blank. In a frame, a link off the b0r3d web goes to Navigator
// instead, which asks what to do with it as it does for an address typed into it, and in any other
// frame it opens a new tab. On its own, in a tab of its own, the site's links stay as they are.

const isB0r3d = (host: string): boolean => /(^|\.)b0r3d\.(org|download)$/i.test(host)
const isB0r3dOrigin = (origin: string): boolean => origin.startsWith('https://') && isB0r3d(origin.slice(8))

/** A link's address if it leads off the b0r3d web, or null (b0r3d's sites, this one, mail, files). */
export function outsideAddress(href: string, here: string): string | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  return isB0r3d(url.hostname) || url.host === here ? null : url.href
}

/** Looks after the page's links while it's shown in a frame (does nothing in a tab of its own). */
export function watchFramedLinks(win: Window = window): void {
  if (win.parent === win) return
  // b0r3d Navigator's address, once it has answered
  let navigator: string | null = null
  win.addEventListener('message', (e) => {
    if (e.source !== win.parent || !isB0r3dOrigin(e.origin)) return
    if ((e.data as { b0r3d?: unknown } | null)?.b0r3d === 'navigator') navigator = e.origin
  })
  win.parent.postMessage({ b0r3d: 'page' }, '*')

  win.document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]')
    const href = link ? outsideAddress(link.href, win.location.host) : null
    if (!link || !href) return
    if (navigator) {
      e.preventDefault()
      win.parent.postMessage({ b0r3d: 'outside-link', href }, navigator)
    } else {
      link.target = '_blank'
      link.relList.add('noopener')
    }
  })
}
