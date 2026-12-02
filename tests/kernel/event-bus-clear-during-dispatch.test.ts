import { vi } from 'vitest'
import { EventBus } from '../../src/kernel/event-bus.js'
import { createKernel } from '../../src/kernel/kernel.js'

const scroll = () =>
  ({
    type: 'scroll',
    scrollTop: 0,
    scrollLeft: 0,
    deltaY: 0,
    deltaX: 0,
    direction: 'none',
    timestamp: 0,
  }) as const

describe('EventBus.clear() during dispatch', () => {
  it('does not call handlers that clear() removed while the event was being dispatched (like off() already does)', () => {
    const bus = new EventBus()
    const later = vi.fn()
    bus.on('scroll', () => bus.clear())
    bus.on('scroll', later)

    bus.emit(scroll())

    expect(later).not.toHaveBeenCalled()
  })

  it('does not call handlers that clearEvent() removed while the event was being dispatched', () => {
    const bus = new EventBus()
    const later = vi.fn()
    bus.on('scroll', () => bus.clearEvent('scroll'))
    bus.on('scroll', later)

    bus.emit(scroll())
    bus.emit(scroll())

    expect(later).not.toHaveBeenCalled()
  })

  it('control: off() during dispatch already skips the removed handler', () => {
    const bus = new EventBus()
    const later = vi.fn()
    bus.on('scroll', () => bus.off('scroll', later))
    bus.on('scroll', later)

    bus.emit(scroll())

    expect(later).not.toHaveBeenCalled()
  })

  it('kernel.destroy() from inside a handler stops the remaining handlers of that event', () => {
    const kernel = createKernel({ itemCount: 10 })
    const later = vi.fn()
    kernel.on('scroll', () => kernel.destroy())
    kernel.on('scroll', later)

    kernel.emit(scroll())

    expect(later).not.toHaveBeenCalled()
  })
})
