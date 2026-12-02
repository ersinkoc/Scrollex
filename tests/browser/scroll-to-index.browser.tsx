import { createRef } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ScrollAlignment, VirtualListHandle } from '../../src/index.js'
import {
  TestList,
  expectNear,
  itemElement,
  itemSize,
  mount,
  onScreen,
  renderedIndices,
  scroller,
  settle,
  type Mounted,
} from './harness.js'

// Rows measured at 30-150px against a 50px estimate: the offset a scroll aims at is wrong until the rows it passes
// and lands on are measured. The scroll must still end with the row at the requested alignment.

const VIEWPORT = 300

let mounted: Mounted | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

function layout(host: HTMLElement): unknown {
  const container = scroller(host)
  return [container.scrollTop, container.scrollHeight, renderedIndices(host)]
}

/** Where the row's leading edge must be for an alignment (the row sizes are known to the test) */
function expectedPosition(index: number, align: ScrollAlignment): number {
  const size = itemSize(index)
  if (align === 'start') return 0
  if (align === 'end') return VIEWPORT - size
  return (VIEWPORT - size) / 2
}

const cases: { from: number; to: number; align: ScrollAlignment }[] = [
  { from: 0, to: 1500, align: 'start' },
  { from: 0, to: 900, align: 'center' },
  { from: 0, to: 1200, align: 'end' },
  { from: 0, to: 1999, align: 'end' },
  { from: 1800, to: 200, align: 'start' },
  { from: 1800, to: 5, align: 'center' },
]

describe.each(['auto', 'smooth'] as const)(
  'scrollToIndex, behavior %s (real layout)',
  (behavior) => {
    it.each(cases)('from row $from to row $to, align $align', async ({ from, to, align }) => {
      const ref = createRef<VirtualListHandle>()
      mounted = mount(<TestList listRef={ref} />)
      const { host } = mounted
      if (from > 0) {
        ref.current!.scrollToIndex(from, { align: 'start' })
        await settle(() => layout(host))
      }

      ref.current!.scrollToIndex(to, { align, behavior, duration: 250 })
      await settle(() => layout(host), { stableFrames: 15 })

      expect(itemElement(host, to), `row ${to} is rendered`).not.toBeNull()
      expectNear(onScreen(host, to), expectedPosition(to, align))
    })
  }
)

describe('scrollToIndex on a list that is already measured (real layout)', () => {
  it('lands each request of a sequence exactly', async () => {
    const ref = createRef<VirtualListHandle>()
    mounted = mount(<TestList listRef={ref} />)
    const { host } = mounted
    for (const [to, align] of [
      [700, 'start'],
      [650, 'end'],
      [1400, 'center'],
      [702, 'start'],
      [0, 'start'],
    ] as const) {
      ref.current!.scrollToIndex(to, { align, behavior: 'smooth', duration: 150 })
      await settle(() => layout(host), { stableFrames: 15 })
      expectNear(onScreen(host, to), expectedPosition(to, align), `row ${to}`)
    }
  })
})
