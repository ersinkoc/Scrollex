import { useState } from 'react'
import { render, act } from '@testing-library/react'
import { createKernel } from '../../../src/kernel/kernel.js'
import { bidirectional } from '../../../src/plugins/optional/bidirectional.js'
import { VirtualList } from '../../../src/react/components/virtual-list.js'

// bidirectional's stick-to-bottom scroll is scheduled from the items-change hook of the instance that is installed
// at that moment. An inline `plugins={[bidirectional(...)]}` (supported per CHANGELOG 1.0.1) is replaced in the same
// commit that changed the data: the old instance is uninstalled (its rAF callback sees kernel === null and does
// nothing) and the new instance never sees the items-change, so the list stops following the bottom.

let queue: Array<FrameRequestCallback | null> = []
const realRaf = globalThis.requestAnimationFrame
const realCancel = globalThis.cancelAnimationFrame
beforeEach(() => {
  queue = []
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    queue[id - 1] = null
  }
})
afterEach(() => {
  globalThis.requestAnimationFrame = realRaf
  globalThis.cancelAnimationFrame = realCancel
})
const flush = () => {
  for (let i = 0; i < 4; i++) {
    const q = queue
    queue = []
    q.forEach((cb) => cb?.(0))
  }
}

describe('bidirectional re-created for the same kernel (inline plugin)', () => {
  it('kernel level: follows the bottom when the items-change and the re-install happen together', () => {
    let top = 0
    const kernel = createKernel({ itemCount: 100, estimatedItemHeight: 50 })
    const el = document.createElement('div')
    Object.defineProperty(el, 'scrollTop', {
      get: () => top,
      set: (v: number) => {
        top = Math.max(0, Math.min(Math.max(0, kernel.getTotalSize() - 200), v))
      },
      configurable: true,
    })
    Object.defineProperty(el, 'clientHeight', { get: () => 200, configurable: true })
    Object.defineProperty(el, 'clientWidth', { get: () => 300, configurable: true })
    kernel.attach(el)

    kernel.register(bidirectional({ initialPosition: 'bottom' }))
    flush()
    expect(top).toBe(4800)

    // What VirtualList does in one commit after `setItems([...items, newItem])` with an inline plugin:
    // the count effect runs first, then useKernelPlugins swaps the instance
    kernel.configure({ itemCount: 101 })
    kernel.unregister('bidirectional')
    kernel.register(bidirectional({ initialPosition: 'bottom' }))
    flush()

    expect(top).toBe(4850) // same as the single-instance test in tests/plugins/optional/bidirectional.test.ts
    kernel.destroy()
  })

  it('React level: a chat list with an inline bidirectional plugin keeps following new messages', async () => {
    const tops = new WeakMap<object, number>()
    const savedTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')
    const savedH = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')
    const savedW = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')
    Object.defineProperty(Element.prototype, 'clientHeight', { get: () => 200, configurable: true })
    Object.defineProperty(Element.prototype, 'clientWidth', { get: () => 300, configurable: true })
    Object.defineProperty(Element.prototype, 'scrollTop', {
      get() {
        return tops.get(this) ?? 0
      },
      set(v: number) {
        const inner = (this as HTMLElement).firstElementChild as HTMLElement | null
        const content = inner ? parseFloat(inner.style.height) || 0 : 0
        tops.set(this, Math.max(0, Math.min(v, Math.max(0, content - 200))))
      },
      configurable: true,
    })

    let add!: () => void
    function Chat() {
      const [items, setItems] = useState(() => Array.from({ length: 20 }, (_, i) => i))
      add = () => setItems((prev) => [...prev, prev.length])
      return (
        <VirtualList
          data={items}
          itemHeight={50}
          height={200}
          plugins={[bidirectional({ initialPosition: 'bottom', stickToBottom: true })]}
          renderItem={({ item, style }) => <div style={style}>{item}</div>}
        />
      )
    }

    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(<Chat />)
    })
    await act(async () => {
      flush()
    })
    const list = view.container.querySelector('[role="listbox"]') as HTMLElement
    expect(list.scrollTop).toBe(800) // 20 * 50 - 200: positioned at the bottom

    await act(async () => {
      add()
    })
    await act(async () => {
      flush()
    })
    await act(async () => {
      flush()
    })

    try {
      expect(list.scrollTop).toBe(850) // 21 * 50 - 200: still at the bottom
    } finally {
      view.unmount()
      if (savedTop) Object.defineProperty(Element.prototype, 'scrollTop', savedTop)
      if (savedH) Object.defineProperty(Element.prototype, 'clientHeight', savedH)
      if (savedW) Object.defineProperty(Element.prototype, 'clientWidth', savedW)
    }
  })
})
