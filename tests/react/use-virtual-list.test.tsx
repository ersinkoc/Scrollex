import { vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useVirtualList } from '../../src/react/hooks/use-virtual-list.js'

describe('useVirtualList', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createMockContainer(
    options: {
      width?: number
      height?: number
      scrollHeight?: number
    } = {}
  ): HTMLDivElement {
    const container = document.createElement('div')

    Object.defineProperties(container, {
      clientWidth: { value: options.width ?? 500, configurable: true },
      clientHeight: { value: options.height ?? 400, configurable: true },
      scrollWidth: { value: options.width ?? 500, configurable: true },
      scrollHeight: { value: options.scrollHeight ?? 2000, configurable: true },
      scrollTop: { value: 0, writable: true, configurable: true },
      scrollLeft: { value: 0, writable: true, configurable: true },
    })

    return container
  }

  it('should return initial state', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(result.current.virtualItems).toBeDefined()
    expect(result.current.isScrolling).toBe(false)
    expect(typeof result.current.scrollOffset).toBe('number')
  })

  it('should use getItemKey for keys', () => {
    const getItemKey = vi.fn((index: number) => `item-${index}`)
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 10,
        estimatedItemHeight: 50,
        getItemKey,
        containerRef,
      })
    )

    expect(result.current).toBeDefined()
  })

  it('should expose scroll methods', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(typeof result.current.scrollTo).toBe('function')
    expect(typeof result.current.scrollToIndex).toBe('function')
  })

  it('should expose measurement methods', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(typeof result.current.measureElement).toBe('function')
    expect(typeof result.current.getMeasurement).toBe('function')
    expect(typeof result.current.invalidateMeasurement).toBe('function')
    expect(typeof result.current.invalidateAllMeasurements).toBe('function')
  })

  it('should expose isScrolling state', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(typeof result.current.isScrolling).toBe('boolean')
    expect(result.current.isScrolling).toBe(false)
  })

  it('should handle overscan option', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        overscan: 10,
        containerRef,
      })
    )

    expect(result.current).toBeDefined()
  })

  it('should handle horizontal direction', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        horizontal: true,
        containerRef,
      })
    )

    expect(result.current).toBeDefined()
  })

  it('should expose range state', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(result.current.range).toBeDefined()
    expect(typeof result.current.range.startIndex).toBe('number')
    expect(typeof result.current.range.endIndex).toBe('number')
    expect(typeof result.current.range.overscanStartIndex).toBe('number')
    expect(typeof result.current.range.overscanEndIndex).toBe('number')
  })

  it('should handle padding options', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        paddingStart: 20,
        paddingEnd: 20,
        containerRef,
      })
    )

    expect(result.current).toBeDefined()
    expect(result.current.totalSize).toBeGreaterThan(0)
  })

  it('should handle initial offset', () => {
    const containerRef = { current: createMockContainer() }

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        initialOffset: 500,
        containerRef,
      })
    )

    expect(result.current.scrollOffset).toBe(500)
  })

  it('should handle custom getItemHeight', () => {
    const containerRef = { current: createMockContainer() }
    const getItemHeight = vi.fn((index: number) => 50 + (index % 3) * 10)

    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        getItemHeight,
        estimatedItemHeight: 50,
        containerRef,
      })
    )

    expect(result.current).toBeDefined()
  })
})

describe('useVirtualList paddingStart', () => {
  function paddedContainer(): HTMLDivElement {
    const container = document.createElement('div')
    Object.defineProperties(container, {
      clientWidth: { value: 300, configurable: true },
      clientHeight: { value: 400, configurable: true },
      scrollTop: { value: 0, writable: true, configurable: true },
    })
    return container
  }

  it('should push the items down by the padding and keep the total, range and scrollToIndex consistent', () => {
    const container = paddedContainer()
    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        overscan: 0,
        paddingStart: 100,
        paddingEnd: 20,
        containerRef: { current: container },
      })
    )

    expect(result.current.virtualItems[0]?.start).toBe(100)
    expect(result.current.range.endIndex).toBe(5)
    expect(result.current.totalSize).toBe(5120)

    act(() => {
      result.current.scrollToIndex(10, { align: 'start' })
    })
    expect(container.scrollTop).toBe(600)
  })

  it('should re-lay the list out when the padding changes', () => {
    const container = paddedContainer()
    let paddingStart = 0
    const { result, rerender } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        overscan: 0,
        paddingStart,
        containerRef: { current: container },
      })
    )
    expect(result.current.virtualItems[0]?.start).toBe(0)

    paddingStart = 100
    act(() => {
      rerender()
    })

    expect(result.current.virtualItems[0]?.start).toBe(100)
    expect(result.current.totalSize).toBe(5100)
  })
})

describe('useVirtualList getItemHeight', () => {
  function sizedContainer(): HTMLDivElement {
    const container = document.createElement('div')
    Object.defineProperties(container, {
      clientWidth: { value: 300, configurable: true },
      clientHeight: { value: 400, configurable: true },
      scrollTop: { value: 0, writable: true, configurable: true },
    })
    return container
  }

  it('should lay out every item at its known height without measureElement', () => {
    const container = sizedContainer()
    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        getItemHeight: () => 100,
        estimatedItemHeight: 50,
        overscan: 0,
        containerRef: { current: container },
      })
    )

    expect(result.current.totalSize).toBe(10000)
    expect(result.current.virtualItems[3]?.start).toBe(300)
    expect(result.current.virtualItems[3]?.size).toBe(100)
    expect(result.current.range.endIndex).toBe(3)

    act(() => {
      result.current.scrollToIndex(50, { align: 'start' })
    })
    expect(container.scrollTop).toBe(5000)
  })

  it('should use variable known heights for offsets and new items', () => {
    const container = sizedContainer()
    let count = 10
    const { result, rerender } = renderHook(() =>
      useVirtualList({
        count,
        getItemHeight: (index) => (index % 2 === 0 ? 20 : 40),
        containerRef: { current: container },
      })
    )
    expect(result.current.totalSize).toBe(300)
    expect(result.current.virtualItems[3]?.start).toBe(80)

    count = 20
    act(() => {
      rerender()
    })
    expect(result.current.totalSize).toBe(600)
  })

  it('should re-lay out when an inline getItemHeight returns new heights, and not loop when it does not', () => {
    const container = sizedContainer()
    let height = 50
    let renders = 0
    const { result, rerender } = renderHook(() => {
      renders++
      return useVirtualList({
        count: 1000,
        getItemHeight: () => height,
        containerRef: { current: container },
      })
    })
    expect(result.current.totalSize).toBe(50000)

    const before = renders
    act(() => {
      rerender()
    })
    expect(renders - before).toBeLessThan(3)
    expect(result.current.totalSize).toBe(50000)

    height = 80
    act(() => {
      rerender()
    })
    expect(result.current.totalSize).toBe(80000)
    expect(result.current.virtualItems[2]?.start).toBe(160)
  })

  it('should keep a measured size over the known height and fall back to it after invalidation', () => {
    const container = sizedContainer()
    const { result } = renderHook(() =>
      useVirtualList({ count: 10, getItemHeight: () => 30, containerRef: { current: container } })
    )
    act(() => {
      result.current.kernel.measureItem(0, 90)
    })
    expect(result.current.totalSize).toBe(360)

    act(() => {
      result.current.invalidateMeasurement(0)
    })
    expect(result.current.totalSize).toBe(300)
    expect(result.current.getMeasurement(0)).toBe(30)
  })
})

describe('useVirtualList scrollMargin', () => {
  function marginContainer(): HTMLDivElement {
    const container = document.createElement('div')
    Object.defineProperties(container, {
      clientWidth: { value: 300, configurable: true },
      clientHeight: { value: 400, configurable: true },
      scrollTop: { value: 0, writable: true, configurable: true },
    })
    return container
  }

  it('should account for the space above the list in the range and scrollToIndex', () => {
    const container = marginContainer()
    const { result } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        overscan: 0,
        scrollMargin: 200,
        containerRef: { current: container },
      })
    )

    // Only 200px of the 400px viewport shows the list: items 0-3
    expect(result.current.range.endIndex).toBe(3)
    // Positions stay relative to the list element
    expect(result.current.virtualItems[0]?.start).toBe(0)
    expect(result.current.totalSize).toBe(5000)

    act(() => {
      result.current.scrollToIndex(10, { align: 'start' })
    })
    expect(container.scrollTop).toBe(700)
  })

  it('should follow a changed margin', () => {
    const container = marginContainer()
    let scrollMargin = 0
    const { result, rerender } = renderHook(() =>
      useVirtualList({
        count: 100,
        estimatedItemHeight: 50,
        overscan: 0,
        scrollMargin,
        containerRef: { current: container },
      })
    )
    expect(result.current.range.endIndex).toBe(7)

    scrollMargin = 300
    act(() => {
      rerender()
    })
    expect(result.current.range.endIndex).toBe(1)
  })
})
