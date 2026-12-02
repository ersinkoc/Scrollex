import { useRef } from 'react'
import { render, act } from '@testing-library/react'
import { useVirtualMasonry } from '../../src/react/hooks/use-virtual-masonry.js'
import type { VirtualItem } from '../../src/types.js'

// A same-length reorder does not lay the masonry out again: the keys must still come from the caller's current
// getItemKey, or React keeps a row's state with the item that used to be at its index (as in useVirtualList / useVirtualGrid)
describe('useVirtualMasonry keys', () => {
  beforeEach(() => {
    Object.defineProperty(Element.prototype, 'clientHeight', { get: () => 400, configurable: true })
    Object.defineProperty(Element.prototype, 'clientWidth', { get: () => 300, configurable: true })
  })

  type Row = { id: string }
  const rowsOf = (ids: string): Row[] => ids.split('').map((id) => ({ id }))
  let latest: VirtualItem[] = []

  function Masonry({ rows, keyed = true }: { rows: Row[]; keyed?: boolean }) {
    const containerRef = useRef<HTMLDivElement>(null)
    const { virtualItems } = useVirtualMasonry({
      count: rows.length,
      columns: 2,
      getItemHeight: () => 50,
      getItemKey: keyed ? (index) => rows[index]!.id : undefined,
      containerRef,
    })
    latest = virtualItems
    return <div ref={containerRef} style={{ height: 400, overflow: 'auto' }} />
  }
  const keys = () => latest.map((item) => item.key).join(',')

  it('should re-key the items after a same-length reorder', async () => {
    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(<Masonry rows={rowsOf('abcd')} />)
    })
    expect(keys()).toBe('a,b,c,d')

    await act(async () => {
      view.rerender(<Masonry rows={rowsOf('dcba')} />)
    })

    expect(keys()).toBe('d,c,b,a')
    view.unmount()
  })

  it('should keep index keys and the same items array when nothing changed', async () => {
    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(<Masonry rows={rowsOf('abc')} keyed={false} />)
    })
    expect(keys()).toBe('0,1,2')
    const before = latest

    await act(async () => {
      view.rerender(<Masonry rows={rowsOf('abc')} keyed={false} />)
    })

    expect(latest).toBe(before)
    view.unmount()
  })
})
