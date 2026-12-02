import type React from 'react'
import { render, act, fireEvent } from '@testing-library/react'
import { VirtualList } from '../../src/react/components/virtual-list.js'
import { VirtualGrid } from '../../src/react/components/virtual-grid.js'
import { VirtualMasonry } from '../../src/react/components/virtual-masonry.js'

// 1.0.1 made useLoadMoreWhenShort observe the promise returned by onLoadMore ("a rejected load is reported instead
// of becoming an unhandled rejection", tests/react/load-more-when-short.test.tsx). The scroll path of the same
// components calls the same `onLoadMore()` and drops the returned promise, so the same failing load becomes an
// unhandled rejection as soon as it is triggered by scrolling instead of by a short list.

const proto = Element.prototype
const names = ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop'] as const
const saved: Record<string, PropertyDescriptor | undefined> = {}
const dims: Record<string, number> = {
  clientWidth: 400,
  clientHeight: 600,
  scrollWidth: 400,
  scrollHeight: 5000,
  scrollTop: 0,
}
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
})

const data = Array.from({ length: 200 }, (_, i) => i)
const row = ({ item, style }: { item: number; style: React.CSSProperties }) => (
  <div style={style}>{item}</div>
)

const cases = {
  VirtualList: (onLoadMore: () => Promise<void>) => (
    <VirtualList
      data={data}
      itemHeight={50}
      height={600}
      hasMore
      onLoadMore={onLoadMore}
      renderItem={row}
    />
  ),
  VirtualGrid: (onLoadMore: () => Promise<void>) => (
    <VirtualGrid
      data={data}
      columns={2}
      itemHeight={50}
      height={600}
      hasMore
      onLoadMore={onLoadMore}
      renderItem={row}
    />
  ),
  VirtualMasonry: (onLoadMore: () => Promise<void>) => (
    <VirtualMasonry
      data={data}
      columns={2}
      getItemHeight={() => 50}
      height={600}
      hasMore
      onLoadMore={onLoadMore}
      renderItem={row}
    />
  ),
}

for (const [name, make] of Object.entries(cases)) {
  it(`${name}: a load started by scrolling that rejects is reported like the short-list load`, async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('Load failed')
    const onLoadMore = vi.fn(() => {
      const p = Promise.reject(failure)
      p.catch(() => {}) // keep the test run free of an unhandled rejection; the component still sees a rejected promise
      return p
    })

    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(make(onLoadMore))
    })
    expect(onLoadMore).not.toHaveBeenCalled() // the content overflows: no short-list load

    const scroller = view.container.firstElementChild as HTMLElement
    await act(async () => {
      dims.scrollTop = 4500
      fireEvent.scroll(scroller)
    })
    await act(async () => {})

    expect(onLoadMore).toHaveBeenCalled()
    try {
      expect(errorSpy).toHaveBeenCalledWith('[Scrollex] Error in onLoadMore:', failure)
    } finally {
      errorSpy.mockRestore()
      view.unmount()
    }
  })
}
