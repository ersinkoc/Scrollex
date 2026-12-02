/**
 * README examples, verbatim. Every ```tsx block of README.md is reproduced below between
 * `README` markers (imports omitted: they are hoisted to the top of this file and point at
 * the package source) and rendered in jsdom. Names the examples take for granted (`items`,
 * `products`, `ProductCard`, `fetchMore`, ...) are declared just before each block. A JSX
 * block that is a bare element in the README is assigned or returned by a line marked
 * `// (test)`, which the drift guard leaves out.
 *
 * The drift guard at the bottom fails when the README changes without this file, and checks
 * that every name a README block imports is exported by the entry it is imported from.
 */
/* eslint-disable @typescript-eslint/no-unused-vars -- README examples declare components that some tests only type-check */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useRef, useState } from 'react'
import { render, act } from '@testing-library/react'
import {
  VirtualList,
  VirtualGrid,
  VirtualMasonry,
  useVirtualList,
} from '../../src/index.js'
import {
  infiniteLoaderPlugin,
  debugPanel,
  DebugPanelOverlay,
} from '../../src/plugins/index.js'
import { simulateScroll } from '../setup.js'

const proto = Element.prototype
const sizes = ['clientWidth', 'clientHeight'] as const
const saved: Partial<Record<(typeof sizes)[number], PropertyDescriptor>> = {}

beforeEach(() => {
  for (const name of sizes) {
    saved[name] = Object.getOwnPropertyDescriptor(proto, name)
  }
  // Every element reports a 400px-tall, 800px-wide box (jsdom does no layout)
  Object.defineProperty(proto, 'clientWidth', { get: () => 800, configurable: true })
  Object.defineProperty(proto, 'clientHeight', { get: () => 400, configurable: true })
})

afterEach(() => {
  for (const name of sizes) {
    const descriptor = saved[name]
    if (descriptor) Object.defineProperty(proto, name, descriptor)
    else delete (proto as unknown as Record<string, unknown>)[name]
  }
  vi.restoreAllMocks()
})

/** The text of the rendered rows, in order. */
function rows(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[data-index]')].map((el) => el.textContent ?? '')
}

function mount(element: React.ReactElement): HTMLElement {
  let container!: HTMLElement
  act(() => {
    container = render(element).container
  })
  return container
}

const items = Array.from({ length: 1000 }, (_, i) => ({
  id: i,
  name: `Item ${i + 1}`,
  content: `Content ${i + 1}`,
}))

describe('README examples', () => {
  it('Quick Start', () => {
    // README:begin
    function App() {
      const items = Array.from({ length: 10000 }, (_, i) => ({
        id: i,
        name: `Item ${i + 1}`,
      }))

      return (
        <VirtualList
          data={items}
          itemHeight={50}
          height={400}
          renderItem={({ item, style }) => (
            <div style={style}>{item.name}</div>
          )}
        />
      )
    }
    // README:end
    const container = mount(<App />)
    // 400px / 50px = 8 visible rows, plus the default overscan of 5 below them
    expect(rows(container)).toEqual(Array.from({ length: 13 }, (_, i) => `Item ${i + 1}`))
    const spacer = container.querySelector('[data-index]')!.parentElement!
    expect(spacer.style.height).toBe('500000px')
  })

  it('Components: VirtualList', () => {
    // README:begin
    const element = ( // (test)
    <VirtualList
      data={items}
      itemHeight={50}
      height={400}
      overscan={5}
      renderItem={({ item, index, style }) => (
        <div style={style}>
          {item.name}
        </div>
      )}
    />
    ) // (test)
    // README:end
    const container = mount(element)
    // 8 visible rows plus `overscan={5}` below them
    expect(rows(container)).toEqual(Array.from({ length: 13 }, (_, i) => `Item ${i + 1}`))
  })

  it('Components: VirtualList, variable heights', () => {
    // README:begin
    const element = ( // (test)
    <VirtualList
      data={items}
      itemHeight="auto"
      estimatedItemHeight={60}
      renderItem={({ item, style, measureRef }) => (
        <div ref={measureRef} style={style}>
          {item.content}
        </div>
      )}
    />
    ) // (test)
    // README:end
    const container = mount(element)
    const rendered = rows(container)
    expect(rendered[0]).toBe('Content 1')
    // ceil(400 / 60) = 7 rows fill the viewport at the estimate; only those (plus overscan) mount
    expect(rendered.length).toBeGreaterThanOrEqual(7)
    expect(rendered.length).toBeLessThan(20)
  })

  it('Components: VirtualGrid', () => {
    const products = Array.from({ length: 100 }, (_, i) => ({ id: i, title: `Product ${i + 1}` }))
    function ProductCard({ product }: { product: (typeof products)[number] }) {
      return <span>{product.title}</span>
    }
    // README:begin
    const element = ( // (test)
    <VirtualGrid
      data={products}
      columns={4}
      itemHeight={200}
      gap={16}
      height={600}
      renderItem={({ item, style }) => (
        <div style={style}>
          <ProductCard product={item} />
        </div>
      )}
    />
    ) // (test)
    // README:end
    const container = mount(element)
    const rendered = rows(container)
    expect(rendered.slice(0, 4)).toEqual(['Product 1', 'Product 2', 'Product 3', 'Product 4'])
    // Whole rows of 4 columns, far fewer than the 100 products
    expect(rendered.length % 4).toBe(0)
    expect(rendered.length).toBeLessThan(100)
  })

  it('Components: VirtualMasonry', () => {
    const images = Array.from({ length: 60 }, (_, i) => ({
      url: `https://example.com/${i}.jpg`,
      alt: `Image ${i + 1}`,
      width: 400,
      height: 200 + (i % 3) * 100,
    }))
    // README:begin
    const element = ( // (test)
    <VirtualMasonry
      data={images}
      columns={3}
      gap={8}
      height={800}
      getItemHeight={(item, columnWidth) =>
        (item.height / item.width) * columnWidth
      }
      renderItem={({ item, style, width }) => (
        <div style={style}>
          <img src={item.url} width={width} alt={item.alt} />
        </div>
      )}
    />
    ) // (test)
    // README:end
    const container = mount(element)
    const imgs = [...container.querySelectorAll('img')]
    expect(imgs[0]!.getAttribute('alt')).toBe('Image 1')
    expect(imgs.length).toBeGreaterThan(3)
    expect(imgs.length).toBeLessThan(60)
    // (800 - 2 * 8) / 3 columns
    expect(imgs[0]!.getAttribute('width')).toBe(String((800 - 16) / 3))
  })

  it('Hooks', () => {
    // README:begin
    function MyList({ items }: { items: { name: string }[] }) {
      const containerRef = useRef<HTMLDivElement>(null)

      const { virtualItems, totalSize, scrollToIndex } = useVirtualList({
        count: items.length,
        estimatedItemHeight: 50,
        containerRef,
        overscan: 5,
      })

      return (
        <div ref={containerRef} style={{ height: 400, overflow: 'auto' }}>
          <div style={{ height: totalSize, position: 'relative' }}>
            {virtualItems.map((virtualItem) => (
              <div
                key={virtualItem.key}
                style={{
                  position: 'absolute',
                  top: virtualItem.start,
                  height: virtualItem.size,
                  width: '100%',
                }}
              >
                {items[virtualItem.index]?.name}
              </div>
            ))}
          </div>
        </div>
      )
    }
    // README:end
    const container = mount(<MyList items={items} />)
    const inner = container.firstElementChild!.firstElementChild as HTMLElement
    expect(inner.style.height).toBe('50000px')
    const texts = [...inner.children].map((el) => el.textContent)
    expect(texts).toEqual(Array.from({ length: 13 }, (_, i) => `Item ${i + 1}`))
    expect((inner.children[2] as HTMLElement).style.top).toBe('100px')
  })

  it('Plugins', async () => {
    // A stand-in for the component's state: the test checks the update, not its rendering
    let data = items.slice(0, 20)
    const setItems = (update: (prev: typeof data) => typeof data) => {
      data = update(data)
    }
    const fetchMore = vi.fn(async (direction: 'forward' | 'backward') =>
      Array.from({ length: 10 }, (_, i) => ({
        id: 1000 + i,
        name: `More ${i + 1} (${direction})`,
        content: '',
      }))
    )
    // The README creates the panel and the element once, outside render
    function example(items: typeof data) {
      // README:begin
      // Create the debug panel once (outside render or in useMemo): the overlay reads its state
      const debug = debugPanel({ position: 'bottom-right' })

      return ( // (test)
      <>
        <VirtualList
          data={items}
          itemHeight={50}
          plugins={[
            infiniteLoaderPlugin({
              threshold: 200,
              onLoadMore: async (direction) => {
                const newItems = await fetchMore(direction)
                setItems(prev => [...prev, ...newItems])
              }
            }),
            debug,
          ]}
          renderItem={({ item, style }) => (
            <div style={style}>{item.name}</div>
          )}
        />
        <DebugPanelOverlay plugin={debug} />
      </>
      ) // (test)
      // README:end
    }
    let result!: ReturnType<typeof render>
    act(() => {
      result = render(example(data))
    })
    expect(rows(result.container)[0]).toBe('Item 1')
    expect(result.container.querySelector('.scrollex-debug-panel')).not.toBeNull()

    // Scrolling to the end of the 20 rows (1000px, 400px in view) loads more
    const list = result.container.querySelector('[role="listbox"]') as HTMLElement
    await act(async () => {
      simulateScroll(list, 600)
      await new Promise((done) => setTimeout(done, 150))
    })
    expect(fetchMore).toHaveBeenCalledWith('forward')
    expect(data).toHaveLength(30)
    expect(data[20]!.name).toBe('More 1 (forward)')
    act(() => result.unmount())
  })

  it('Infinite Scroll', async () => {
    const initialItems = items.slice(0, 20)
    const fetchMoreItems = vi.fn(async (direction: 'forward' | 'backward') =>
      Array.from({ length: 10 }, (_, i) => ({
        id: 1000 + i,
        name: `More ${i + 1} (${direction})`,
        content: '',
      }))
    )
    // README:begin
    function InfiniteList() {
      const [items, setItems] = useState(initialItems)
      const [loading, setLoading] = useState(false)

      const handleLoadMore = async (direction: 'forward' | 'backward') => {
        if (loading) return
        setLoading(true)

        const newItems = await fetchMoreItems(direction)
        setItems(prev =>
          direction === 'forward'
            ? [...prev, ...newItems]
            : [...newItems, ...prev]
        )

        setLoading(false)
      }

      return (
        <VirtualList
          data={items}
          itemHeight={50}
          height={400}
          plugins={[
            infiniteLoaderPlugin({
              threshold: 200,
              onLoadMore: handleLoadMore,
            })
          ]}
          renderItem={({ item, style }) => (
            <div style={style}>{item.name}</div>
          )}
        />
      )
    }
    // README:end
    let result!: ReturnType<typeof render>
    act(() => {
      result = render(<InfiniteList />)
    })
    const list = result.container.querySelector('[role="listbox"]') as HTMLElement
    await act(async () => {
      simulateScroll(list, 600)
      await new Promise((done) => setTimeout(done, 150))
    })
    expect(fetchMoreItems).toHaveBeenCalledTimes(1)
    expect(fetchMoreItems).toHaveBeenCalledWith('forward')
    // The 10 new rows are appended: the spacer grows from 20 to 30 rows
    const spacer = result.container.querySelector('[data-index]')!.parentElement!
    expect(spacer.style.height).toBe('1500px')
    act(() => result.unmount())
  })
})

describe('README drift guard', () => {
  const readme = readFileSync(join(__dirname, '..', '..', 'README.md'), 'utf8')
  const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript|jsx)\n([\s\S]*?)```/g)].map(
    (m) => m[1]!
  )
  const normalize = (text: string) =>
    text
      .split('\n')
      .filter((line) => !line.startsWith('import '))
      .join('\n')
      .replace(/\s+/g, ' ')
      .trim()

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(join(__dirname, 'readme-examples.test.tsx'), 'utf8')
    // lines marked "(test)" turn a bare README element into a value, they are not part of it
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map((m) =>
      normalize(m[1]!.replace(/^.*\/\/ \(test\).*\n/gm, ''))
    )
    expect(blocks).toHaveLength(8)
    expect(reproduced).toHaveLength(8)
    for (const code of blocks.map(normalize)) {
      expect(reproduced, code.slice(0, 60)).toContain(code)
    }
  })

  it('every name a README block imports is exported by that entry point', async () => {
    const entries: Record<string, Record<string, unknown>> = {
      '@oxog/scrollex': await import('../../src/index.js'),
      '@oxog/scrollex/plugins': await import('../../src/plugins/index.js'),
      react: await import('react'),
    }
    const imports = blocks.flatMap((block) => [...block.matchAll(/^import \{([^}]*)\} from '([^']+)'$/gm)])
    expect(imports).toHaveLength(11)
    for (const [, names, from] of imports) {
      const entry = entries[from!]
      expect(entry, `unknown entry ${from}`).toBeDefined()
      for (const name of names!.split(',').map((n) => n.trim())) {
        if (name === '' || name.startsWith('type ')) continue
        expect(entry, `${name} from ${from}`).toHaveProperty(name)
      }
    }
  })
})
