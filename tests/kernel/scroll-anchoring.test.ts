import { createKernel } from '../../src/kernel/kernel.js'
import type { KernelOptions } from '../../src/types.js'
import { installFrames, scrollContainer } from './dynamic-size-frames.js'

// Items above the viewport measured at a size other than their estimate (which also moves the estimate of every
// unmeasured item) used to move the content on screen by thousands of pixels.

let frames: ReturnType<typeof installFrames>
beforeEach(() => {
  frames = installFrames()
})
afterEach(() => frames.restore())

function scrolled(options: Partial<KernelOptions> = {}) {
  const container = scrollContainer()
  const kernel = createKernel({ itemCount: 1000, estimatedItemHeight: 50, ...options })
  kernel.attach(container.el)
  container.el.scrollTop = 5010
  container.el.dispatchEvent(new Event('scroll'))
  frames.frame()
  const anchor = kernel.getVisibleRange().startIndex
  return { kernel, onScreen: () => kernel.getItemOffset(anchor) - container.top() }
}

describe('scroll anchoring', () => {
  it('keeps the first visible item in place when items above it are measured', () => {
    const { kernel, onScreen } = scrolled()
    const before = onScreen()
    for (let i = 90; i < 100; i++) kernel.measureItem(i, 80)
    expect(onScreen()).toBe(before)
    kernel.measureItem(99, 20)
    expect(onScreen()).toBe(before)
    kernel.destroy()
  })

  it('can be turned off', () => {
    const { kernel, onScreen } = scrolled({ scrollAnchoring: false })
    const before = onScreen()
    kernel.measureItem(99, 80)
    expect(onScreen()).not.toBe(before)
    kernel.destroy()
  })
})
