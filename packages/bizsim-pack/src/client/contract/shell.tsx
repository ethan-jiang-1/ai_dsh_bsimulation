import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { ID } from './constants.ts'
import studioCss from './studio.css?inline'
import surfaceCss from './surface.css?inline'

export const STUDIO_CSS: string = studioCss.trimEnd()
export const SURFACE_CSS: string = `${surfaceCss}${STUDIO_CSS}`

export const SHELL: Readonly<{
  root: CSSProperties
  header: CSSProperties
  headerRow: CSSProperties
  headerTitle: CSSProperties
  headerMeta: CSSProperties
  body: CSSProperties
  content: CSSProperties
}> = {
  root: {
    height: '100%',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    fontSize: 13,
    lineHeight: 1.45,
  },
  header: {
    flex: '0 0 38px',
    height: '38px',
    minHeight: '38px',
    display: 'flex',
    alignItems: 'center',
    boxSizing: 'border-box',
    padding: '0 16px',
  },
  headerRow: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  headerTitle: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  headerMeta: { flexShrink: 0, opacity: 0.65, fontSize: 11, whiteSpace: 'nowrap' },
  body: {
    flex: '1 1 auto',
    minHeight: 0,
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    scrollbarGutter: 'stable',
  },
  content: {
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: 720,
    margin: '0 auto',
    padding: '8px 16px 16px',
    overflowWrap: 'anywhere',
  },
}

export interface CockpitShellProps {
  kind?: string | undefined
  header?: ReactNode | undefined
  children?: ReactNode | undefined
}

export function CockpitShell(props: CockpitShellProps): ReactElement {
  return (
    <div style={SHELL.root} data-bizsim-shell={props.kind ?? 'cockpit'}>
      {props.header ? <div style={SHELL.header}>{props.header}</div> : null}
      <div style={SHELL.body} data-bizsim-body="">
        <div style={SHELL.content}>{props.children}</div>
      </div>
    </div>
  )
}

interface MinimalHeadDocument {
  querySelectorAll?: ((selector: string) => Iterable<Element>) | undefined
  getElementById?: ((id: string) => Element | null) | undefined
  head?: HTMLElement | null | undefined
  createElement: (tag: string) => HTMLElement
}

export function removeSurfaceStyles(): void {
  if (typeof document === 'undefined') return
  const doc: MinimalHeadDocument = document
  if (typeof doc.querySelectorAll === 'function') {
    for (const el of doc.querySelectorAll(`style[data-plugin="${ID}"], #bizsim-surface`)) {
      el.remove()
    }
    return
  }
  const byId = typeof doc.getElementById === 'function' ? doc.getElementById('bizsim-surface') : null
  if (byId?.parentNode) byId.parentNode.removeChild(byId)
}

export function injectSurfaceStyles(): (() => void) | undefined {
  if (typeof document === 'undefined') return undefined
  const doc: MinimalHeadDocument = document
  if (!doc.head) return undefined
  if (typeof doc.getElementById === 'function' && doc.getElementById('bizsim-surface')) return () => { removeSurfaceStyles() }
  const style = doc.createElement('style')
  style.id = 'bizsim-surface'
  style.setAttribute('data-plugin', ID)
  style.setAttribute('data-plugin-css', `${ID}/surface.css`)
  style.textContent = SURFACE_CSS
  doc.head.appendChild(style)
  return () => { removeSurfaceStyles() }
}
