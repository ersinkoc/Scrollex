import { createKernel } from '../../src/kernel/kernel.js'
import { scrollControllerPlugin } from '../../src/plugins/core/scroll-controller.js'
import type { ScrollControllerAPI } from '../../src/plugins/core/scroll-controller.js'
import { installFrames, scrollContainer, settle } from './dynamic-size-frames.js'

// scrollToIndex with estimated sizes: the items the scroll lands on (and the ones a smooth scroll passes) are measured
// at their real size and move the item away from where the scroll put it. The kernel keeps the first visible item in
// place (scroll anchoring) and re-targets an index scroll until the item stays at its alignment.

let frames: ReturnType<typeof installFrames>
beforeEach(() => {
  frames = installFrames()
})
afterEach(() => frames.restore())

// the first screen is measured at the estimate; the items further down are taller
const size = (i: number) => (i < 100 ? 50 : 120)

function run(via: 'kernel' | 'controller', behavior: 'auto' | 'smooth'): number {
  const container = scrollContainer()
  const kernel = createKernel({ itemCount: 1000, estimatedItemHeight: 50 })
  kernel.attach(container.el)
  const plugin = scrollControllerPlugin()
  kernel.register(plugin)
  settle(frames, container, kernel, size)
  const options = { align: 'start' as const, behavior, duration: 300 }
  if (via === 'kernel') kernel.scrollToIndex(200, options)
  else (plugin.api as ScrollControllerAPI).scrollToIndex(200, options)
  settle(frames, container, kernel, size)
  const miss = Math.round(kernel.getItemOffset(200) - container.top())
  kernel.destroy()
  return miss
}

describe('scrollToIndex with dynamic sizes', () => {
  for (const via of ['kernel', 'controller'] as const) {
    for (const behavior of ['auto', 'smooth'] as const) {
      it(`ends at the item (${via}, ${behavior})`, () => {
        expect(run(via, behavior)).toBe(0)
      })
    }
  }

  it('stops re-targeting on a newer scroll request', () => {
    const container = scrollContainer()
    const kernel = createKernel({ itemCount: 1000, estimatedItemHeight: 50 })
    kernel.attach(container.el)
    kernel.scrollToIndex(300, { align: 'start' })
    frames.frame()
    kernel.scrollTo(321)
    settle(frames, container, kernel, () => 50)
    expect(container.top()).toBe(321)
    kernel.destroy()
  })
})
