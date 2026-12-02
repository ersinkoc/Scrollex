import { vi } from 'vitest'
import type { Kernel } from '../../src/types.js'

/**
 * Deterministic animation frames for the dynamic-size tests: requestAnimationFrame callbacks run only when frame()
 * is called, and a callback cancelled by an earlier one of the same frame does not run (as in a browser).
 */
export function installFrames() {
  const queue = new Map<number, FrameRequestCallback>()
  let nextId = 0
  let now = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const realRaf = globalThis.requestAnimationFrame
  const realCancel = globalThis.cancelAnimationFrame
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    queue.set(++nextId, cb)
    return nextId
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    queue.delete(id)
  }
  return {
    pending: () => queue.size,
    frame() {
      now += 16
      for (const [id, cb] of [...queue.entries()]) {
        if (!queue.has(id)) continue
        queue.delete(id)
        cb(now)
      }
    },
    flush() {
      for (let i = 0; i < 200 && queue.size > 0; i++) this.frame()
    },
    restore() {
      vi.restoreAllMocks()
      globalThis.requestAnimationFrame = realRaf
      globalThis.cancelAnimationFrame = realCancel
    },
  }
}

export function scrollContainer() {
  let top = 0
  const el = document.createElement('div')
  Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => (top = v) })
  Object.defineProperty(el, 'scrollLeft', { get: () => 0, set: () => {} })
  Object.defineProperty(el, 'clientHeight', { get: () => 400 })
  Object.defineProperty(el, 'clientWidth', { get: () => 400 })
  return { el, top: () => top }
}

/**
 * Browser + React stand-in: each frame fires the scroll event for a changed position, runs the frame callbacks, then
 * renders the kernel's render range and measures the rendered items that have no measurement yet.
 */
export function settle(
  frames: ReturnType<typeof installFrames>,
  container: ReturnType<typeof scrollContainer>,
  kernel: Kernel,
  size: (index: number) => number
): void {
  let last = NaN
  let quiet = 0
  for (let n = 0; n < 300 && quiet < 3; n++) {
    if (container.top() !== last) {
      last = container.top()
      container.el.dispatchEvent(new Event('scroll'))
    }
    const busy = frames.pending() > 0
    frames.frame()
    let measured = false
    const range = kernel.getRenderRange()
    for (let i = range.startIndex; i <= range.endIndex; i++) {
      if (kernel.getCachedHeight(i) === undefined) {
        kernel.measureItem(i, size(i))
        measured = true
      }
    }
    quiet = !busy && !measured && container.top() === last ? quiet + 1 : 0
  }
}
