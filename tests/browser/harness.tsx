import type { ReactElement, Ref } from 'react'
import { expect } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { VirtualList } from '../../src/index.js'
import type { Plugin, VirtualListHandle } from '../../src/index.js'

/** Height (vertical list) or width (horizontal list) of a measured item: 30-150px, never the 50px estimate */
export const itemSize = (index: number): number => 30 + ((index * 37) % 7) * 20

/**
 * Positions on screen agree to within a pixel: scroll offsets are whole pixels in the browser, while item offsets
 * built from estimated sizes (averages) are fractional
 */
export function expectNear(actual: number | undefined, expected: number, label?: string): void {
  expect(actual, label).toBeTypeOf('number')
  expect(
    Math.abs(actual! - expected),
    `${label ?? 'position'}: ${actual} vs ${expected}`
  ).toBeLessThanOrEqual(1)
}

/** Next animation frame */
export const frame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve))

export async function frames(count: number): Promise<void> {
  for (let i = 0; i < count; i++) await frame()
}

// A render loop: React's "Maximum update depth exceeded" is thrown from the setState of the list's event handler,
// which the kernel's event bus catches and logs, so React carries on with the loop and the page never gets to the
// next frame. Throwing it on from the log ends the render (React unmounts the tree) and fails the waiting test.
let renderLoops = 0
const consoleError = console.error.bind(console)
console.error = (...args: unknown[]) => {
  if (args.some((arg) => String(arg).includes('Maximum update depth exceeded'))) {
    renderLoops++
    if (renderLoops < 5) consoleError(...args)
    throw new Error('Render loop: React reported "Maximum update depth exceeded"')
  }
  consoleError(...args)
}

/** Waits (frame by frame) until `read` returns the same value for `stableFrames` frames in a row */
export async function settle(
  read: () => unknown,
  { stableFrames = 8, timeout = 5000 }: { stableFrames?: number; timeout?: number } = {}
): Promise<void> {
  const start = performance.now()
  let previous = JSON.stringify(read())
  let stable = 0
  const loops = renderLoops
  while (stable < stableFrames) {
    if (renderLoops !== loops)
      throw new Error('Render loop: React reported "Maximum update depth exceeded"')
    if (performance.now() - start > timeout) throw new Error(`Did not settle: ${previous}`)
    await frame()
    const next = JSON.stringify(read())
    stable = next === previous ? stable + 1 : 0
    previous = next
  }
}

export interface Mounted {
  host: HTMLElement
  render(element: ReactElement): void
  unmount(): void
}

/** Renders into a fresh element in the document (synchronously, so the first layout exists on return) */
export function mount(element: ReactElement): Mounted {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root: Root = createRoot(host)
  const render = (next: ReactElement): void => {
    flushSync(() => root.render(next))
  }
  render(element)
  return {
    host,
    render,
    unmount() {
      flushSync(() => root.unmount())
      host.remove()
    },
  }
}

/** The scroll container a VirtualList (role listbox) or VirtualGrid / VirtualMasonry (role grid) renders */
export function scroller(host: HTMLElement): HTMLElement {
  const element = host.querySelector<HTMLElement>('[role="listbox"], [role="grid"]')
  if (!element) throw new Error('No list container')
  return element
}

/** The rendered element of an item (the tests put `data-item` on it), or null when it is not rendered */
export function itemElement(host: HTMLElement, index: number): HTMLElement | null {
  return host.querySelector<HTMLElement>(`[data-item="${index}"]`)
}

/** Distance of an item's leading edge from the scroll container's leading edge, on screen */
export function onScreen(host: HTMLElement, index: number, horizontal = false): number | undefined {
  const element = itemElement(host, index)
  if (!element) return undefined
  const item = element.getBoundingClientRect()
  const container = scroller(host).getBoundingClientRect()
  return horizontal ? item.left - container.left : item.top - container.top
}

/** Indices of the rendered items, in order */
export function renderedIndices(host: HTMLElement): number[] {
  return Array.from(host.querySelectorAll<HTMLElement>('[data-item]'))
    .map((element) => Number(element.dataset['item']))
    .sort((a, b) => a - b)
}

/** First item whose trailing edge is inside the viewport */
export function firstVisible(host: HTMLElement, horizontal = false): number {
  const container = scroller(host).getBoundingClientRect()
  for (const index of renderedIndices(host)) {
    const box = itemElement(host, index)!.getBoundingClientRect()
    const end = horizontal ? box.right - container.left : box.bottom - container.top
    if (end > 0) return index
  }
  throw new Error('No visible item')
}

export interface TestListProps {
  count?: number
  horizontal?: boolean
  /** Size of each item along the list's axis (measured: the list gets `itemHeight="auto"`) */
  size?: (index: number) => number
  /** A fixed `itemHeight` instead of measured items */
  fixed?: number
  height?: number | string
  width?: number | string
  overscan?: number
  listRef?: Ref<VirtualListHandle>
  plugins?: Plugin[]
}

/** A VirtualList whose items carry `data-item` and take their size from `size` (or `fixed`) */
export function TestList({
  count = 2000,
  horizontal = false,
  size = itemSize,
  fixed,
  height = 300,
  width = 400,
  overscan = 3,
  listRef,
  plugins,
}: TestListProps): ReactElement {
  const data = Array.from({ length: count }, (_, index) => index)
  return (
    <VirtualList
      ref={listRef}
      data={data}
      itemHeight={fixed ?? 'auto'}
      estimatedItemHeight={50}
      direction={horizontal ? 'horizontal' : 'vertical'}
      height={height}
      width={width}
      overscan={overscan}
      plugins={plugins}
      renderItem={({ index, style, measureRef }) => (
        <div
          ref={fixed === undefined ? measureRef : undefined}
          data-item={index}
          style={{
            ...style,
            ...(fixed === undefined
              ? horizontal
                ? { width: size(index) }
                : { height: size(index) }
              : {}),
            boxSizing: 'border-box',
            border: '1px solid #888',
          }}
        >
          {index}
        </div>
      )}
    />
  )
}
