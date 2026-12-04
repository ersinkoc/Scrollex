import type React from 'react'
import { vi } from 'vitest'
import { render, act, fireEvent } from '@testing-library/react'
import { VirtualList } from '../../src/react/components/virtual-list.js'
import { VirtualGrid } from '../../src/react/components/virtual-grid.js'
import { VirtualMasonry } from '../../src/react/components/virtual-masonry.js'

// The onScroll prop runs in the same scroll handler as the infinite-scroll check. A throwing onScroll is reported
// on the console and the check still runs: scrolling to the end still asks for more.

const proto = Element.prototype
const names = ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop'] as const
const saved: Record<string, PropertyDescriptor | undefined> = {}
const dims: Record<string, number> = {}
beforeEach(() => {
  Object.assign(dims, {
    clientWidth: 400,
    clientHeight: 600,
    scrollWidth: 400,
    scrollHeight: 5000,
    scrollTop: 0,
  })
  for (const k of names) {
    saved[k] = Object.getOwnPropertyDescriptor(proto, k)
    Object.defineProperty(proto, k, {
      get: () => dims[k],
      set: (v: number) => {
        dims[k] = v
      },
      configurable: true,
    })
  }
})
afterEach(() => {
  for (const k of names) {
    if (saved[k]) Object.defineProperty(proto, k, saved[k])
    else delete (proto as any)[k]
  }
  vi.restoreAllMocks()
})

const data = Array.from({ length: 200 }, (_, i) => i)
const row = ({ item, style }: { item: number; style: React.CSSProperties }) => (
  <div style={style}>{item}</div>
)

interface Callbacks {
  onLoadMore: () => void
  onScroll: (scrollTop: number, scrollLeft: number) => void
}

const cases = {
  VirtualList: (callbacks: Callbacks) => (
    <VirtualList data={data} itemHeight={50} height={600} hasMore renderItem={row} {...callbacks} />
  ),
  VirtualGrid: (callbacks: Callbacks) => (
    <VirtualGrid
      data={data}
      columns={2}
      itemHeight={50}
      height={600}
      hasMore
      renderItem={row}
      {...callbacks}
    />
  ),
  VirtualMasonry: (callbacks: Callbacks) => (
    <VirtualMasonry
      data={data}
      columns={2}
      getItemHeight={() => 50}
      height={600}
      hasMore
      renderItem={row}
      {...callbacks}
    />
  ),
}

for (const [name, make] of Object.entries(cases)) {
  it(`${name}: a throwing onScroll is reported and scrolling to the end still loads more`, async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('onScroll failed')
    const onLoadMore = vi.fn()
    const onScroll = vi.fn(() => {
      throw failure
    })

    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(make({ onLoadMore, onScroll }))
    })

    const scroller = view.container.firstElementChild as HTMLElement
    await act(async () => {
      dims.scrollTop = 4500
      fireEvent.scroll(scroller)
    })

    expect(onScroll).toHaveBeenCalledWith(4500, 0)
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith('[Scrollex] Error in onScroll:', failure)
    view.unmount()
  })
}
