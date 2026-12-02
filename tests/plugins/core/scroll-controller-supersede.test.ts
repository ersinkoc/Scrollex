import { vi } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel.js'
import { scrollControllerPlugin } from '../../../src/plugins/core/scroll-controller.js'
import type { ScrollControllerAPI } from '../../../src/plugins/core/scroll-controller.js'
import type { Kernel } from '../../../src/types.js'

// The scroll controller runs its own animation loop next to the kernel's. A scroll request made through the kernel
// (a component ref, a hook, keyboardNav's Home/End) while a controller animation was running was overridden by the
// animation's next frame, and a smooth kernel scroll was cancelled by it: the older request won.

let frames = new Map<number, FrameRequestCallback>()
let nextId = 0
let now = 1000
const realRaf = globalThis.requestAnimationFrame
const realCancel = globalThis.cancelAnimationFrame
beforeEach(() => {
  frames = new Map()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    frames.set(++nextId, cb)
    return nextId
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    frames.delete(id)
  }
})
afterEach(() => {
  vi.restoreAllMocks()
  globalThis.requestAnimationFrame = realRaf
  globalThis.cancelAnimationFrame = realCancel
})

// One frame; a callback cancelled by an earlier callback of the same frame does not run (as in a browser)
function frame(): void {
  now += 16
  for (const [id, cb] of [...frames.entries()]) {
    if (!frames.has(id)) continue
    frames.delete(id)
    cb(now)
  }
}
function flush(): void {
  for (let i = 0; i < 200 && frames.size > 0; i++) frame()
}

function setup() {
  let top = 0
  const el = document.createElement('div')
  Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => (top = v) })
  Object.defineProperty(el, 'clientHeight', { get: () => 400 })
  Object.defineProperty(el, 'clientWidth', { get: () => 300 })
  const kernel = createKernel({ itemCount: 1000, estimatedItemHeight: 50 })
  kernel.attach(el)
  const plugin = scrollControllerPlugin()
  kernel.register(plugin)
  return { kernel, api: plugin.api as ScrollControllerAPI, top: () => top }
}

const smooth = { behavior: 'smooth' as const, duration: 300 }

describe('scroll controller: a newer kernel scroll request wins', () => {
  const requests: Array<[string, (k: Kernel) => void]> = [
    ['scrollTo', (k) => k.scrollTo(500)],
    ['smooth scrollTo', (k) => k.scrollTo(500, smooth)],
    ['scrollToIndex', (k) => k.scrollToIndex(10, { align: 'start' })],
    ['setScrollPosition', (k) => k.setScrollPosition({ scrollTop: 500 })],
  ]

  for (const [name, request] of requests) {
    it(`stops the controller animation on kernel ${name}`, () => {
      const { kernel, api, top } = setup()
      api.scrollTo(3000, smooth)
      frame()
      request(kernel)
      flush()
      expect(top()).toBe(500)
      expect(api.isAnimating()).toBe(false)
      kernel.destroy()
    })
  }

  it('still supersedes a running kernel animation itself', () => {
    const { kernel, api, top } = setup()
    kernel.scrollTo(3000, smooth)
    frame()
    api.scrollTo(800, smooth)
    flush()
    expect(top()).toBe(800)
    kernel.destroy()
  })
})
