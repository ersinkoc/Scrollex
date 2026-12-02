import { vi } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel.js'
import { debugPanel } from '../../../src/plugins/optional/debug-panel/debug-panel.js'
import type { DebugPanelAPI } from '../../../src/plugins/optional/debug-panel/types.js'

// The README keeps the debug panel plugin outside the list. show() / toggle() while its list was not mounted started
// the FPS animation-frame loop and the stats interval, which then ran until the panel was hidden.

let frames = 0
const realRaf = globalThis.requestAnimationFrame
const realCancel = globalThis.cancelAnimationFrame
beforeEach(() => {
  frames = 0
  globalThis.requestAnimationFrame = () => ++frames
  globalThis.cancelAnimationFrame = () => {
    frames = 0
  }
})
afterEach(() => {
  vi.restoreAllMocks()
  globalThis.requestAnimationFrame = realRaf
  globalThis.cancelAnimationFrame = realCancel
})

describe('debugPanel while not installed', () => {
  it('does not monitor until it is installed', () => {
    const setInterval = vi.spyOn(globalThis, 'setInterval')
    const panel = debugPanel({ enabled: false })
    const api = panel.api as DebugPanelAPI
    const kernel = createKernel({ itemCount: 10 })
    kernel.register(panel)
    kernel.unregister('debug-panel')

    api.show()
    expect(api.isVisible()).toBe(true)
    expect(frames).toBe(0)
    expect(setInterval).not.toHaveBeenCalled()

    kernel.register(panel)
    expect(frames).toBe(1)
    expect(setInterval).toHaveBeenCalledTimes(1)
    kernel.destroy()
  })
})
