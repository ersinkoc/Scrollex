import { render, act } from '@testing-library/react'
import { vi } from 'vitest'
import { VirtualList } from '../../src/react/components/virtual-list.js'
import { RangeCalculator } from '../../src/kernel/range-calculator.js'

// A new size function makes the kernel compare the size of every item again (O(item count)). VirtualList re-renders
// on every scroll frame, so a numeric itemHeight must give the kernel the same function until the value changes.
describe('VirtualList with a numeric itemHeight across re-renders', () => {
  let sizePasses = 0

  beforeEach(() => {
    Object.defineProperty(Element.prototype, 'clientHeight', { get: () => 400, configurable: true })
    Object.defineProperty(Element.prototype, 'clientWidth', { get: () => 300, configurable: true })
    sizePasses = 0
    const original = RangeCalculator.prototype.setSizeGetter
    vi.spyOn(RangeCalculator.prototype, 'setSizeGetter').mockImplementation(function (
      this: RangeCalculator,
      getter
    ) {
      if (getter !== (this as unknown as { sizeGetter: unknown }).sizeGetter) sizePasses++
      return original.call(this, getter)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const data = Array.from({ length: 100 }, (_, i) => i)
  const list = (itemHeight: number | 'auto', tick = 0) => (
    <VirtualList
      data-tick={tick}
      data={data}
      itemHeight={itemHeight}
      estimatedItemHeight={50}
      height={400}
      overscan={0}
      renderItem={({ item, style }) => <div style={style}>{item}</div>}
    />
  )
  const innerHeight = (view: ReturnType<typeof render>) =>
    parseFloat((view.container.firstElementChild!.firstElementChild as HTMLElement).style.height)

  it('should not size the items again when the same itemHeight is rendered again', async () => {
    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(list(40))
    })
    sizePasses = 0

    for (let tick = 1; tick <= 5; tick++) {
      await act(async () => {
        view.rerender(list(40, tick))
      })
    }

    expect(sizePasses).toBe(0)
    expect(innerHeight(view)).toBe(4000)
    view.unmount()
  })

  it('should lay the items out again when itemHeight changes', async () => {
    let view!: ReturnType<typeof render>
    await act(async () => {
      view = render(list(40))
    })
    sizePasses = 0

    await act(async () => {
      view.rerender(list(60))
    })

    expect(sizePasses).toBe(1)
    expect(innerHeight(view)).toBe(6000)
    await act(async () => {
      view.rerender(list('auto'))
    })
    expect(innerHeight(view)).toBe(5000)
    view.unmount()
  })
})
