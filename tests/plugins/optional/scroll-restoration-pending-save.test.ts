import { vi } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel.js'
import { scrollRestoration } from '../../../src/plugins/optional/scroll-restoration.js'
import type { ScrollEvent } from '../../../src/types.js'
import { simulateScroll } from '../../setup.js'

// saveOnScroll debounces its save: an uninstall (an inline plugin is replaced on every parent render, the list
// unmounts) must write the save that is still waiting, not drop the reader's last position
describe('scrollRestoration saveOnScroll when the plugin is uninstalled', () => {
  function memoryStorage(initial: Record<string, string> = {}) {
    const store = new Map<string, string>(Object.entries(initial))
    const writes: string[] = []
    return {
      store,
      writes,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writes.push(value)
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    }
  }
  const savedTop = (storage: ReturnType<typeof memoryStorage>): number | null => {
    const raw = storage.store.get('scrollex:list')
    return raw ? (JSON.parse(raw) as { scrollTop: number }).scrollTop : null
  }

  function setup() {
    const container = document.createElement('div')
    Object.defineProperty(container, 'clientHeight', { value: 400, configurable: true })
    document.body.appendChild(container)
    const kernel = createKernel({ itemCount: 1000, estimatedItemHeight: 50 })
    kernel.attach(container)
    return { kernel, container }
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should save the last position when the plugin is re-installed right after the scroll', async () => {
    const storage = memoryStorage()
    const { kernel, container } = setup()
    const options = {
      key: 'list',
      storage,
      restoreOnMount: false,
      saveOnUnmount: false,
      saveOnScroll: true,
      debounceMs: 100,
    }
    kernel.register(scrollRestoration(options))

    simulateScroll(container, 1200)
    await vi.advanceTimersByTimeAsync(20)
    kernel.unregister('scroll-restoration')
    kernel.register(scrollRestoration(options))
    await vi.advanceTimersByTimeAsync(500)

    expect(savedTop(storage)).toBe(1200)
    expect(storage.writes).toHaveLength(1)
    kernel.destroy()
  })

  it('should save the last position when the list unmounts right after the scroll', async () => {
    const storage = memoryStorage()
    const { kernel, container } = setup()
    kernel.register(
      scrollRestoration({
        key: 'list',
        storage,
        restoreOnMount: false,
        saveOnUnmount: false,
        saveOnScroll: true,
        debounceMs: 100,
      })
    )

    simulateScroll(container, 800)
    await vi.advanceTimersByTimeAsync(20)
    kernel.destroy()
    await vi.advanceTimersByTimeAsync(500)

    expect(savedTop(storage)).toBe(800)
  })

  it('should write once when saveOnUnmount also saves', async () => {
    const storage = memoryStorage()
    const { kernel, container } = setup()
    kernel.register(
      scrollRestoration({
        key: 'list',
        storage,
        restoreOnMount: false,
        saveOnUnmount: true,
        saveOnScroll: true,
        debounceMs: 100,
      })
    )

    simulateScroll(container, 640)
    await vi.advanceTimersByTimeAsync(20)
    kernel.destroy()
    await vi.advanceTimersByTimeAsync(500)

    expect(savedTop(storage)).toBe(640)
    expect(storage.writes).toHaveLength(1)
  })

  it('should not overwrite a saved position whose restore never ran', async () => {
    const saved = JSON.stringify({ scrollTop: 3000, scrollLeft: 0, timestamp: Date.now() })
    const storage = memoryStorage({ 'scrollex:list': saved })
    const { kernel } = setup()
    const plugin = scrollRestoration({
      key: 'list',
      storage,
      restoreOnMount: true,
      saveOnUnmount: false,
      saveOnScroll: true,
      debounceMs: 100,
    })
    plugin.install(kernel)

    const event: ScrollEvent = {
      type: 'scroll',
      scrollTop: 10,
      scrollLeft: 0,
      deltaX: 0,
      deltaY: 10,
      direction: 'down',
      timestamp: 0,
    }
    plugin.hooks?.onScroll?.(event)
    plugin.uninstall()
    await vi.advanceTimersByTimeAsync(500)

    expect(storage.store.get('scrollex:list')).toBe(saved)
    expect(storage.writes).toHaveLength(0)
    kernel.destroy()
  })
})
