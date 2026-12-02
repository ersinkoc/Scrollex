import { createRef } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { VirtualListHandle } from '../../src/index.js'
import {
  TestList,
  expectNear,
  firstVisible,
  itemElement,
  mount,
  onScreen,
  renderedIndices,
  scroller,
  settle,
  type Mounted,
} from './harness.js'

const VIEWPORT = 400

let mounted: Mounted | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

function layout(host: HTMLElement): unknown {
  const container = scroller(host)
  return [container.scrollLeft, container.scrollWidth, renderedIndices(host)]
}

describe('horizontal VirtualList (real layout)', () => {
  it('renders the columns at the scroll offset with a fixed item size', async () => {
    mounted = mount(<TestList horizontal fixed={80} height={120} width={VIEWPORT} />)
    const { host } = mounted
    const container = scroller(host)
    expect(container.scrollWidth).toBe(2000 * 80)
    expect(container.scrollHeight).toBe(container.clientHeight)

    container.scrollLeft = 8000 + 20
    await settle(() => layout(host))

    expect(firstVisible(host, true)).toBe(100)
    expectNear(onScreen(host, 100, true), -20)
    // The columns cover the viewport
    const last = Math.max(...renderedIndices(host))
    expect(onScreen(host, last, true)! + 80).toBeGreaterThanOrEqual(VIEWPORT)
  })

  it('lays measured columns out edge to edge', async () => {
    mounted = mount(<TestList horizontal height={120} width={VIEWPORT} />)
    const { host } = mounted
    scroller(host).scrollLeft = 30000
    await settle(() => layout(host))

    const indices = renderedIndices(host)
    expect(indices.length).toBeGreaterThan(3)
    for (let i = 1; i < indices.length; i++) {
      const previous = itemElement(host, indices[i - 1]!)!.getBoundingClientRect()
      const current = itemElement(host, indices[i]!)!.getBoundingClientRect()
      expectNear(current.left, previous.right, `column ${indices[i]}`)
    }
  })

  it('scrollToIndex lands on measured columns', async () => {
    const ref = createRef<VirtualListHandle>()
    mounted = mount(<TestList horizontal height={120} width={VIEWPORT} listRef={ref} />)
    const { host } = mounted

    ref.current!.scrollToIndex(1300, { align: 'start' })
    await settle(() => layout(host), { stableFrames: 15 })
    expectNear(onScreen(host, 1300, true), 0)

    ref.current!.scrollToIndex(400, { align: 'start', behavior: 'smooth', duration: 250 })
    await settle(() => layout(host), { stableFrames: 15 })
    expectNear(onScreen(host, 400, true), 0)
  })

  it('keeps the columns on screen in place when columns to their left are measured', async () => {
    mounted = mount(<TestList horizontal height={120} width={VIEWPORT} />)
    const { host } = mounted
    const container = scroller(host)
    container.scrollLeft = 40000
    await settle(() => layout(host))

    for (let step = 0; step < 10; step++) {
      const anchor = firstVisible(host, true)
      const before = onScreen(host, anchor, true)!
      container.scrollLeft -= 40
      await settle(() => layout(host))
      expectNear(onScreen(host, anchor, true)! - before, 40, `step ${step}`)
    }
  })
})
