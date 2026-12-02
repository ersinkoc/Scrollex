import { afterEach, describe, expect, it } from 'vitest'
import { VirtualList } from '../../src/index.js'
import {
  TestList,
  expectNear,
  itemElement,
  mount,
  renderedIndices,
  scroller,
  settle,
  type Mounted,
} from './harness.js'

let mounted: Mounted | undefined
afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

function layout(host: HTMLElement): unknown {
  const container = scroller(host)
  return [
    container.clientWidth,
    container.clientHeight,
    container.scrollTop,
    container.scrollHeight,
    renderedIndices(host),
  ]
}

/** The rendered rows cover the container from its top to its bottom */
function expectViewportCovered(host: HTMLElement): void {
  const container = scroller(host).getBoundingClientRect()
  const indices = renderedIndices(host)
  const first = itemElement(host, indices[0]!)!.getBoundingClientRect()
  const last = itemElement(host, indices[indices.length - 1]!)!.getBoundingClientRect()
  expect(first.top).toBeLessThanOrEqual(container.top + 0.5)
  expect(last.bottom).toBeGreaterThanOrEqual(container.bottom - 0.5)
}

/** Consecutive rendered rows touch: no gap, no overlap */
function expectRowsEdgeToEdge(host: HTMLElement): void {
  const indices = renderedIndices(host)
  for (let i = 1; i < indices.length; i++) {
    expect(indices[i]).toBe(indices[i - 1]! + 1)
    const previous = itemElement(host, indices[i - 1]!)!.getBoundingClientRect()
    const current = itemElement(host, indices[i]!)!.getBoundingClientRect()
    expectNear(current.top, previous.bottom, `row ${indices[i]}`)
  }
}

describe('resize (real layout)', () => {
  it('renders enough rows when the container grows, and fewer when it shrinks', async () => {
    const frame = document.createElement('div')
    frame.style.height = '200px'
    document.body.appendChild(frame)
    try {
      mounted = mount(<TestList fixed={40} height="100%" overscan={0} />)
      frame.appendChild(mounted.host)
      mounted.host.style.height = '100%'
      await settle(() => layout(mounted!.host))
      const { host } = mounted
      scroller(host).scrollTop = 4000
      await settle(() => layout(host))
      expectViewportCovered(host)
      const small = renderedIndices(host).length

      frame.style.height = '700px'
      await settle(() => layout(host))
      expect(scroller(host).clientHeight).toBe(700)
      expectViewportCovered(host)
      expect(renderedIndices(host).length).toBeGreaterThan(small)

      frame.style.height = '150px'
      await settle(() => layout(host))
      expectViewportCovered(host)
      expect(renderedIndices(host).length).toBeLessThanOrEqual(small)
    } finally {
      mounted?.unmount()
      mounted = undefined
      frame.remove()
    }
  })

  it('re-measures rows whose content wraps differently after the width changes', async () => {
    const text = (index: number): string =>
      `Row ${index} ` + 'lorem ipsum dolor sit amet '.repeat(1 + (index % 4))
    const List = ({ width }: { width: number }) => (
      <VirtualList
        data={Array.from({ length: 1000 }, (_, index) => index)}
        itemHeight="auto"
        estimatedItemHeight={40}
        height={300}
        width={width}
        overscan={2}
        renderItem={({ index, style, measureRef }) => (
          <div
            ref={measureRef}
            data-item={index}
            style={{ ...style, font: '14px/20px monospace', padding: 4, boxSizing: 'border-box' }}
          >
            {text(index)}
          </div>
        )}
      />
    )
    mounted = mount(<List width={500} />)
    const { host } = mounted
    scroller(host).scrollTop = 6000
    await settle(() => layout(host))
    expectRowsEdgeToEdge(host)
    expectViewportCovered(host)
    const probe = renderedIndices(host)[2]!
    const wide = itemElement(host, probe)!.getBoundingClientRect().height

    mounted.render(<List width={160} />)
    await settle(() => layout(host))
    const narrow = itemElement(host, probe)?.getBoundingClientRect().height
    expect(narrow).toBeGreaterThan(wide)
    expectRowsEdgeToEdge(host)
    expectViewportCovered(host)
  })
})
