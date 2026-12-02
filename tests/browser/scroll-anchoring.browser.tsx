import { afterEach, describe, expect, it } from 'vitest'
import {
  TestList,
  expectNear,
  firstVisible,
  itemSize,
  mount,
  onScreen,
  renderedIndices,
  scroller,
  settle,
  type Mounted,
} from './harness.js'

// Rows rendered above the viewport are measured at sizes other than the 50px estimate (30-150px). With scroll
// anchoring the rows on screen move by exactly the distance the reader scrolled, wherever in the list that is.

let mounted: Mounted | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

function layout(host: HTMLElement): unknown {
  const container = scroller(host)
  return [container.scrollTop, container.scrollHeight, renderedIndices(host)]
}

/** Scrolls up `steps` times by `distance`: the first visible row must move down by exactly that much each time */
async function scrollUpInSteps(host: HTMLElement, steps: number, distance: number): Promise<void> {
  const container = scroller(host)
  for (let step = 0; step < steps; step++) {
    const anchor = firstVisible(host)
    const before = onScreen(host, anchor)!
    container.scrollTop -= distance
    await settle(() => layout(host))
    expectNear(onScreen(host, anchor)! - before, distance, `step ${step}, row ${anchor}`)
  }
}

describe('scroll anchoring (real layout)', () => {
  it('keeps the rows on screen in place when rows above the viewport are measured mid-list', async () => {
    mounted = mount(<TestList />)
    const { host } = mounted
    scroller(host).scrollTop = 40000
    await settle(() => layout(host))

    await scrollUpInSteps(host, 12, 40)
  })

  it('stays at the end of the list when the reader jumps there before any row is measured', async () => {
    mounted = mount(<TestList />)
    const { host } = mounted
    const container = scroller(host)
    // The rows at the end are measured at sizes other than the estimate, which moves every row above them; the
    // scroll position follows, past the end of the content laid out so far (the browser clamps it)
    container.scrollTop = container.scrollHeight
    await settle(() => layout(host))

    expect(renderedIndices(host)).toContain(1999)
    expect(firstVisible(host)).toBeGreaterThan(1990)
  })

  it('keeps the rows on screen in place when scrolling up from the end of the list', async () => {
    mounted = mount(<TestList />)
    const { host } = mounted
    const container = scroller(host)
    // At the end the browser clamps scrollTop to the scroll height the last render laid out
    for (let i = 0; i < 5; i++) {
      container.scrollTop = container.scrollHeight
      await settle(() => layout(host))
    }
    expectNear(container.scrollTop + container.clientHeight, container.scrollHeight)

    await scrollUpInSteps(host, 12, 40)
  })

  it('keeps the rows on screen in place when an already measured row above them grows at the end of the list', async () => {
    const grown = new Map<number, number>()
    const size = (index: number): number => grown.get(index) ?? itemSize(index)
    mounted = mount(<TestList size={size} />)
    const { host } = mounted
    const container = scroller(host)
    for (let i = 0; i < 5; i++) {
      container.scrollTop = container.scrollHeight
      await settle(() => layout(host))
    }
    expectNear(container.scrollTop + container.clientHeight, container.scrollHeight)

    const anchor = firstVisible(host)
    const before = onScreen(host, anchor)!
    // A row rendered above the viewport (in the overscan) changes size
    grown.set(anchor - 1, itemSize(anchor - 1) + 120)
    mounted.render(<TestList size={(index) => grown.get(index) ?? itemSize(index)} />)
    await settle(() => layout(host))

    expectNear(onScreen(host, anchor), before)
  })

  it('keeps the rows on screen in place when a row above them shrinks mid-list', async () => {
    const shrunk = new Map<number, number>()
    mounted = mount(<TestList />)
    const { host } = mounted
    scroller(host).scrollTop = 30000
    await settle(() => layout(host))

    const anchor = firstVisible(host)
    const before = onScreen(host, anchor)!
    shrunk.set(anchor - 2, 10)
    mounted.render(<TestList size={(index) => shrunk.get(index) ?? itemSize(index)} />)
    await settle(() => layout(host))

    expectNear(onScreen(host, anchor), before)
  })
})
