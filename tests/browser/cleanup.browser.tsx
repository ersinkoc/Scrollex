import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { VirtualGrid, VirtualMasonry, scrollControllerPlugin } from '../../src/index.js'
import type { VirtualListHandle } from '../../src/index.js'
import { keyboardNav } from '../../src/plugins/index.js'
import { TestList, frame, frames, mount, scroller } from './harness.js'

// Everything the library schedules or subscribes to in the browser (animation frames, timers, listeners, resize
// observers) is released when the component unmounts: unmounted mid-animation, with a scroll still being
// processed and the scroll-end timer running. Calls are attributed to the library by their stack (its sources are
// served from /src/).

const LIBRARY = /\/src\/(kernel|plugins|react|utils)\//
const fromLibrary = (): boolean => LIBRARY.test(new Error().stack ?? '')

interface Tracker {
  frames: Set<number>
  timers: Set<number>
  listeners: Set<{ target: EventTarget; type: string; listener: unknown; capture: boolean }>
  observed: Map<ResizeObserver, Set<Element>>
  /** Library callbacks (frames, timers) that ran after the unmount */
  ranAfterUnmount: string[]
  unmounted: boolean
  restore(): void
}

function capture(options?: boolean | EventListenerOptions): boolean {
  return typeof options === 'boolean' ? options : Boolean(options?.capture)
}

function track(): Tracker {
  const native = {
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout,
    addEventListener: EventTarget.prototype.addEventListener,
    removeEventListener: EventTarget.prototype.removeEventListener,
    ResizeObserver: window.ResizeObserver,
  }
  const tracker: Tracker = {
    frames: new Set(),
    timers: new Set(),
    listeners: new Set(),
    observed: new Map(),
    ranAfterUnmount: [],
    unmounted: false,
    restore() {
      Object.assign(window, {
        requestAnimationFrame: native.requestAnimationFrame,
        cancelAnimationFrame: native.cancelAnimationFrame,
        setTimeout: native.setTimeout,
        clearTimeout: native.clearTimeout,
        ResizeObserver: native.ResizeObserver,
      })
      EventTarget.prototype.addEventListener = native.addEventListener
      EventTarget.prototype.removeEventListener = native.removeEventListener
    },
  }

  window.requestAnimationFrame = (callback) => {
    if (!fromLibrary()) return native.requestAnimationFrame.call(window, callback)
    const id = native.requestAnimationFrame.call(window, (time) => {
      tracker.frames.delete(id)
      if (tracker.unmounted) tracker.ranAfterUnmount.push(`frame ${String(callback.name)}`)
      callback(time)
    })
    tracker.frames.add(id)
    return id
  }
  window.cancelAnimationFrame = (id) => {
    tracker.frames.delete(id)
    native.cancelAnimationFrame.call(window, id)
  }
  // (typed by hand: the Node types the test project also loads make setTimeout return a Timeout)
  type SetTimeout = (handler: unknown, timeout?: number, ...rest: unknown[]) => number
  const nativeSetTimeout = native.setTimeout as unknown as SetTimeout
  const trackedSetTimeout: SetTimeout = (handler, timeout, ...rest) => {
    if (!fromLibrary() || typeof handler !== 'function')
      return nativeSetTimeout.call(window, handler, timeout, ...rest)
    const run = handler as (...args: unknown[]) => void
    const id = nativeSetTimeout.call(
      window,
      () => {
        tracker.timers.delete(id)
        if (tracker.unmounted) tracker.ranAfterUnmount.push(`timer ${run.name}`)
        run(...rest)
      },
      timeout
    )
    tracker.timers.add(id)
    return id
  }
  window.setTimeout = trackedSetTimeout as unknown as typeof window.setTimeout
  const trackedClearTimeout = (id?: number): void => {
    if (id !== undefined) tracker.timers.delete(id)
    native.clearTimeout.call(window, id)
  }
  window.clearTimeout = trackedClearTimeout as typeof window.clearTimeout
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (fromLibrary())
      tracker.listeners.add({ target: this, type, listener, capture: capture(options) })
    native.addEventListener.call(this, type, listener, options)
  }
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    for (const entry of tracker.listeners) {
      if (
        entry.target === this &&
        entry.type === type &&
        entry.listener === listener &&
        entry.capture === capture(options)
      )
        tracker.listeners.delete(entry)
    }
    native.removeEventListener.call(this, type, listener, options)
  }
  window.ResizeObserver = class extends native.ResizeObserver {
    private readonly library = fromLibrary()
    override observe(target: Element, options?: ResizeObserverOptions): void {
      if (this.library) {
        const targets = tracker.observed.get(this) ?? new Set()
        targets.add(target)
        tracker.observed.set(this, targets)
      }
      super.observe(target, options)
    }
    override unobserve(target: Element): void {
      tracker.observed.get(this)?.delete(target)
      super.unobserve(target)
    }
    override disconnect(): void {
      tracker.observed.delete(this)
      super.disconnect()
    }
  }
  return tracker
}

let tracker: Tracker
beforeEach(() => {
  tracker = track()
})
afterEach(() => tracker.restore())

async function expectReleasedAfterUnmount(unmount: () => void): Promise<void> {
  // The scenario left work behind (otherwise the test would prove nothing)
  expect(tracker.frames.size + tracker.timers.size, 'pending work before unmount').toBeGreaterThan(
    0
  )
  expect(tracker.listeners.size, 'listeners before unmount').toBeGreaterThan(0)
  expect(tracker.observed.size, 'resize observers before unmount').toBeGreaterThan(0)

  unmount()
  tracker.unmounted = true

  expect([...tracker.frames], 'animation frames still requested').toEqual([])
  expect([...tracker.timers], 'timers still running').toEqual([])
  expect(
    [...tracker.listeners].map((entry) => entry.type),
    'listeners still attached'
  ).toEqual([])
  expect(
    [...tracker.observed.values()].map((targets) => targets.size),
    'resize observers still observing'
  ).toEqual([])

  // Nothing comes back either
  await frames(5)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(tracker.ranAfterUnmount).toEqual([])
  expect(tracker.frames.size + tracker.timers.size).toBe(0)
}

/** A user scroll whose processing (next frame) has not happened yet, after one that started the scroll-end timer */
async function scrollBy(element: HTMLElement, distance: number): Promise<void> {
  element.scrollTop += distance
  await frame()
  await frame()
  element.scrollTop += distance
}

describe('unmount releases everything (real browser)', () => {
  it('VirtualList with measured rows, during a smooth scrollToIndex', async () => {
    const ref = createRef<VirtualListHandle>()
    const { host, unmount } = mount(<TestList listRef={ref} />)
    await frames(3)
    ref.current!.scrollToIndex(1500, { behavior: 'smooth', duration: 1000 })
    await frames(3)
    await scrollBy(scroller(host), 10)

    await expectReleasedAfterUnmount(unmount)
  })

  it('VirtualList with the scroll controller and keyboard plugins, during a plugin animation', async () => {
    const controller = scrollControllerPlugin()
    const plugins = [controller, keyboardNav()]
    const { host, unmount } = mount(<TestList fixed={40} plugins={plugins} />)
    await frames(3)
    const api = controller.api as { scrollToIndex(index: number, options: object): void }
    api.scrollToIndex(1500, { behavior: 'smooth', duration: 1000 })
    await frames(3)
    await scrollBy(scroller(host), 10)

    await expectReleasedAfterUnmount(unmount)
  })

  it('VirtualGrid, while scrolling', async () => {
    const { host, unmount } = mount(
      <VirtualGrid
        data={Array.from({ length: 5000 }, (_, index) => index)}
        itemHeight={40}
        columns="auto"
        minColumnWidth={80}
        height={300}
        width={400}
        renderItem={({ index, style }) => <div style={style}>{index}</div>}
      />
    )
    await frames(3)
    await scrollBy(scroller(host), 500)

    await expectReleasedAfterUnmount(unmount)
  })

  it('VirtualMasonry, while scrolling', async () => {
    const { host, unmount } = mount(
      <VirtualMasonry
        data={Array.from({ length: 2000 }, (_, index) => index)}
        getItemHeight={(item) => 40 + (item % 5) * 30}
        columns={3}
        height={300}
        width={400}
        renderItem={({ index, style }) => <div style={style}>{index}</div>}
      />
    )
    await frames(3)
    await scrollBy(scroller(host), 500)

    await expectReleasedAfterUnmount(unmount)
  })
})
