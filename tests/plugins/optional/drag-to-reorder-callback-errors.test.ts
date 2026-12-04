import { vi } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel.js'
import { dragToReorder } from '../../../src/plugins/optional/drag-to-reorder.js'
import type {
  DragEventLike,
  DragToReorderAPI,
  DragToReorderOptions,
} from '../../../src/plugins/optional/drag-to-reorder.js'

// The callbacks run from drag events, where nobody can catch their errors: a throwing one is reported and the drag
// still ends (no drag left in progress, no auto-scroll interval left running).

function dragEvent(): DragEventLike {
  const target = document.createElement('div')
  target.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 100, height: 50, bottom: 50, right: 100, x: 0, y: 0 }) as DOMRect
  return {
    clientX: 10,
    clientY: 40,
    dataTransfer: null,
    currentTarget: target,
    preventDefault() {},
  }
}

function dragAndDrop(options: Partial<DragToReorderOptions>) {
  const kernel = createKernel({ itemCount: 10 })
  const plugin = dragToReorder({ onReorder: () => {}, ...options })
  kernel.register(plugin)
  const api = plugin.api as DragToReorderAPI
  const timersBefore = vi.getTimerCount()

  api.getDragHandleProps(0).onDragStart(dragEvent())
  api.getDragHandleProps(3).onDragOver(dragEvent())
  api.getDragHandleProps(3).onDrop(dragEvent())

  const result = {
    dragging: api.isDragging(),
    grabbed: api.getDragHandleProps(0)['aria-grabbed'],
    timers: vi.getTimerCount() - timersBefore,
  }
  kernel.destroy()
  return result
}

describe('dragToReorder callback errors', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each(['onReorder', 'onDragEnd', 'onDragStart'] as const)(
    'a throwing %s is reported and the drop still ends the drag',
    (name) => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const error = new Error(name)
      const onReorder = vi.fn()
      const callbacks: Partial<DragToReorderOptions> = {
        onReorder,
        [name]: () => {
          throw error
        },
      }

      expect(() => dragAndDrop(callbacks)).not.toThrow()
      expect(dragAndDrop(callbacks)).toEqual({ dragging: false, grabbed: false, timers: 0 })
      expect(spy).toHaveBeenCalledWith(`[Scrollex] Error in ${name}:`, error)
      if (name !== 'onReorder') expect(onReorder).toHaveBeenCalledWith(0, 3)
    }
  )

  it('onDragEnd still sees the drag in progress', () => {
    let dragging: boolean | undefined
    const kernel = createKernel({ itemCount: 10 })
    const plugin = dragToReorder({
      onReorder: () => {},
      onDragEnd: () => {
        dragging = (plugin.api as DragToReorderAPI).isDragging()
      },
    })
    kernel.register(plugin)
    const api = plugin.api as DragToReorderAPI
    api.getDragHandleProps(0).onDragStart(dragEvent())
    api.getDragHandleProps(0).onDragEnd(dragEvent())

    expect(dragging).toBe(true)
    expect(api.isDragging()).toBe(false)
    kernel.destroy()
  })
})
