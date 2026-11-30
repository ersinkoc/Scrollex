import { scrollRestoration } from '../../../src/plugins/optional/scroll-restoration.js'
import { createKernel } from '../../../src/kernel/kernel.js'

// When the saved position is beyond the end of the list at mount, the plugin waits for more data
// (awaitingContent) and skips the save on unmount. Nothing ever ends that wait except more items: when the list
// simply is shorter now (filtered / smaller dataset), the reader's own scrolling is never saved again with the
// default options, and every later mount waits for the same stale position, forever (no maxAge by default).

let frames: FrameRequestCallback[] = []
const realRaf = globalThis.requestAnimationFrame
const realCancel = globalThis.cancelAnimationFrame
beforeEach(() => {
  frames = []
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => { frames.push(cb); return frames.length }) as typeof requestAnimationFrame
  globalThis.cancelAnimationFrame = ((id: number) => { frames[id - 1] = (() => {}) as FrameRequestCallback }) as typeof cancelAnimationFrame
})
afterEach(() => { globalThis.requestAnimationFrame = realRaf; globalThis.cancelAnimationFrame = realCancel })
const flush = () => { for (let i = 0; i < 4; i++) { const f = frames.splice(0); f.forEach((cb) => cb(0)) } }

const store = new Map<string, string>()
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }

/** One visit of the page: mount a list of `count` rows (50px, 400px viewport), let the reader scroll, unmount. */
function visit(count: number, readerScrollsTo?: number) {
  let top = 0
  const kernel = createKernel({ itemCount: count, estimatedItemHeight: 50, overscan: 0 })
  const el = document.createElement('div')
  Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => { top = Math.max(0, Math.min(v, Math.max(0, kernel.getTotalSize() - 400))) }, configurable: true })
  Object.defineProperty(el, 'clientHeight', { get: () => 400, configurable: true })
  Object.defineProperty(el, 'clientWidth', { get: () => 300, configurable: true })
  kernel.attach(el)
  kernel.register(scrollRestoration({ key: 'k', storage }))
  flush() // the restore frame
  const restoredTo = top
  if (readerScrollsTo !== undefined) {
    top = readerScrollsTo
    el.dispatchEvent(new Event('scroll')) // a real user scroll
    flush()
  }
  kernel.unregister('scroll-restoration') // unmount (saveOnUnmount: true by default)
  kernel.destroy()
  return { restoredTo, saved: (JSON.parse(store.get('scrollex:k')!) as { scrollTop: number }).scrollTop }
}

it('saves the reader position on unmount even when the old saved position is beyond the (now shorter) list', () => {
  store.clear()
  // Visit 1: 200 rows, the reader leaves at 1000
  expect(visit(200, 1000)).toEqual({ restoredTo: 0, saved: 1000 })

  // Visit 2: the list now has 20 rows (1000px, max scroll 600): 1000 is unreachable, the reader scrolls to 300 and leaves
  const second = visit(20, 300)
  expect(second.saved).toBe(300) // the reader's position must be saved on unmount

  // Visit 3: same 20 rows: the reader comes back where they left
  expect(visit(20).restoredTo).toBe(300)
})
