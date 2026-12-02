import { createKernel } from '../../src/kernel/kernel.js'
import { listRendererPlugin } from '../../src/plugins/core/list-renderer.js'
import type { ListRendererAPI } from '../../src/plugins/core/list-renderer.js'
import { scrollControllerPlugin } from '../../src/plugins/core/scroll-controller.js'

function container(scrollTop = 0): HTMLElement {
  const element = document.createElement('div')
  Object.defineProperties(element, {
    clientWidth: { value: 300, configurable: true },
    clientHeight: { value: 400, configurable: true },
    scrollWidth: { value: 300, configurable: true },
    scrollHeight: { value: 5200, configurable: true },
    scrollTop: { value: scrollTop, writable: true, configurable: true },
    scrollLeft: { value: 0, writable: true, configurable: true },
  })
  return element
}

describe('kernel scrollMargin', () => {
  it('should map the scroll container to the list through the margin', () => {
    const kernel = createKernel({
      itemCount: 100,
      estimatedItemHeight: 50,
      overscan: 0,
      scrollMargin: 200,
    })
    const list = listRendererPlugin()
    kernel.register(list)
    kernel.attach(container(300))

    // scrollTop 300 is 100px into the list: items 2..9 (100..500)
    expect(kernel.getVisibleRange().startIndex).toBe(2)
    expect(kernel.getVisibleRange().endIndex).toBe(9)
    // Offsets are in the scroll container, item positions in the list, the total size is the list's
    expect(kernel.getItemOffset(2)).toBe(300)
    expect((list.api as ListRendererAPI).getVirtualItems()[0]?.start).toBe(100)
    expect(kernel.getTotalSize()).toBe(5000)
  })

  it('should scroll to items below the margin with the kernel and the scroll controller', () => {
    const element = container()
    const kernel = createKernel({ itemCount: 100, estimatedItemHeight: 50, scrollMargin: 200 })
    const controller = scrollControllerPlugin()
    kernel.register(controller)
    kernel.attach(element)

    kernel.scrollToIndex(10, { align: 'start' })
    expect(element.scrollTop).toBe(700)

    // The last item: the scroll range ends at margin + list size
    ;(
      controller.api as { scrollToIndex: (index: number, options?: { align?: 'start' }) => void }
    ).scrollToIndex(99, { align: 'start' })
    expect(element.scrollTop).toBe(4800)
  })

  it('should take a new margin through configure', () => {
    const kernel = createKernel({ itemCount: 100, estimatedItemHeight: 50, overscan: 0 })
    kernel.attach(container())
    expect(kernel.getVisibleRange().endIndex).toBe(7)
    kernel.configure({ scrollMargin: 300 })
    expect(kernel.getVisibleRange().endIndex).toBe(1)
    expect(kernel.getItemOffset(0)).toBe(300)
  })
})
