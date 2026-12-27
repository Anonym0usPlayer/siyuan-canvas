import {
  describe,
  expect,
  it,
} from 'vitest'

import {
  getCanvasIconMarkup,
  hardenStrokeOnlySvgFill,
} from '@/components/canvas/canvas-icon'

describe('canvas-icon', () => {
  it('adds fill none to stroke-only iconpark shapes without changing filled shapes', () => {
    const hardened = hardenStrokeOnlySvgFill(getCanvasIconMarkup('zoom-in'))

    expect(hardened).toContain('fill="none"')
    expect(hardened).toContain('style="fill:none"')
  })

  it('adds an important fill none guard to the root svg', () => {
    const hardened = hardenStrokeOnlySvgFill(getCanvasIconMarkup('zoom-in'))

    expect(hardened).toMatch(/<svg[^>]*style="[^"]*fill:none!important/)
  })

  it('preserves icons that intentionally use currentColor fills', () => {
    const hardened = hardenStrokeOnlySvgFill(getCanvasIconMarkup('center'))

    expect(hardened).toContain('<path d="M24 26C25.1046 26 26 25.1046 26 24C26 22.8954 25.1046 22 24 22C22.8954 22 22 22.8954 22 24C22 25.1046 22.8954 26 24 26Z" fill="currentColor"/>')
  })

  it('returns valid markup for text icon without falling back to help', () => {
    const textMarkup = getCanvasIconMarkup('text')
    const helpMarkup = getCanvasIconMarkup('help')

    expect(textMarkup).not.toBe(helpMarkup)
    expect(textMarkup).toContain('viewBox="0 0 24 24"')
    expect(textMarkup).toContain('d="M12 4v16"')
  })

  it('uses compact 24px outline icons for the bottom toolbar', () => {
    for (const name of ['text', 'file', 'connect', 'group'] as const) {
      const markup = getCanvasIconMarkup(name)

      expect(markup, name).toContain('viewBox="0 0 24 24"')
      expect(markup, name).toContain('stroke-width="1.7"')
      expect(markup, name).not.toContain('viewBox="0 0 48 48"')
    }
  })

  it('uses compact 24px outline icons for the right command rail', () => {
    for (const name of ['search', 'settings', 'zoom-in', 'zoom-out', 'reset-viewport', 'fit-view', 'undo', 'redo', 'help'] as const) {
      const markup = getCanvasIconMarkup(name)

      expect(markup, name).toContain('viewBox="0 0 24 24"')
      expect(markup, name).toContain('stroke-width="1.7"')
      expect(markup, name).not.toContain('viewBox="0 0 48 48"')
    }
  })

  it('uses compact 24px outline icons for the selection and edge toolbars', () => {
    const names = [
      'play',
      'delete',
      'color',
      'focus',
      'refresh',
      'ai-search',
      'decompose',
      'sprout',
      'convert',
      'convert-to-text',
      'edit',
      'relayout',
      'group',
      'align',
      'edge-label',
      'edge-direction',
      'direction-none',
      'direction-single',
      'direction-both',
      'left-align',
      'right-align',
      'top-align',
      'bottom-align',
      'center-horizontal',
      'center-vertical',
      'arrange-row',
      'arrange-column',
      'arrange-grid',
      'distribute-horizontal',
      'distribute-vertical',
      'stretch-horizontal',
      'stretch-vertical',
    ] as const

    for (const name of names) {
      const markup = getCanvasIconMarkup(name)

      expect(markup, name).toContain('viewBox="0 0 24 24"')
      expect(markup, name).toContain('stroke-width="1.7"')
      expect(markup, name).toContain('stroke-linecap="round"')
      expect(markup, name).toContain('stroke-linejoin="round"')
      expect(markup, name).not.toContain('viewBox="0 0 48 48"')
    }
  })

  it('uses the matching axis for horizontal and vertical centering', () => {
    expect(getCanvasIconMarkup('center-horizontal')).toContain('d="M12 3v18"')
    expect(getCanvasIconMarkup('center-vertical')).toContain('d="M3 12h18"')
  })

  it('preserves intentional filled accents in compact toolbar icons', () => {
    const hardened = hardenStrokeOnlySvgFill(getCanvasIconMarkup('ai-search'))

    expect(hardened).toContain('fill="currentColor" stroke="none"')
  })
})
