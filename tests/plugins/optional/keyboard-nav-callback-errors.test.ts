import { vi } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel.js'
import { keyboardNav } from '../../../src/plugins/optional/keyboard-nav.js'
import type {
  KeyboardNavAPI,
  KeyboardNavOptions,
} from '../../../src/plugins/optional/keyboard-nav.js'

// Keys come from a document listener, where nobody can catch a callback's error: it is reported. A throwing
// onFocus does not stop the focused item from being scrolled into view; from an API call it propagates.

function setup(options: KeyboardNavOptions) {
  const kernel = createKernel({ itemCount: 100 })
  const scrollToIndex = vi.spyOn(kernel, 'scrollToIndex')
  const plugin = keyboardNav(options)
  kernel.register(plugin)
  return { kernel, scrollToIndex, api: plugin.api as KeyboardNavAPI }
}

function press(key: string): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

describe('keyboardNav callback errors', () => {
  const uncaught: unknown[] = []
  const onWindowError = (event: ErrorEvent): void => {
    uncaught.push(event.error)
    event.preventDefault()
  }

  beforeEach(() => {
    uncaught.length = 0
    window.addEventListener('error', onWindowError)
  })

  afterEach(() => {
    window.removeEventListener('error', onWindowError)
    vi.restoreAllMocks()
  })

  it('a throwing onFocus is reported and the focused item is still revealed', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('onFocus')
    const { kernel, scrollToIndex, api } = setup({
      onFocus: () => {
        throw error
      },
    })

    press('End')

    expect(api.getFocusedIndex()).toBe(99)
    expect(scrollToIndex).toHaveBeenCalledWith(99, { align: 'auto' })
    expect(spy).toHaveBeenCalledWith('[Scrollex] Error in keyboardNav callback:', error)
    expect(uncaught).toEqual([])
    kernel.destroy()
  })

  it('a throwing onFocus propagates from setFocusedIndex after the reveal', () => {
    const { kernel, scrollToIndex, api } = setup({
      onFocus: () => {
        throw new Error('onFocus')
      },
    })

    expect(() => api.setFocusedIndex(5)).toThrow('onFocus')
    expect(scrollToIndex).toHaveBeenCalledWith(5, { align: 'auto' })
    expect(api.getFocusedIndex()).toBe(5)
    kernel.destroy()
  })

  it('throwing onKeyDown and onSelect are reported', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const keyError = new Error('onKeyDown')
    const selectError = new Error('onSelect')
    const { kernel, api } = setup({
      onKeyDown: (event) => {
        if (event.key === 'x') throw keyError
      },
      onSelect: () => {
        throw selectError
      },
    })

    press('x')
    api.setFocusedIndex(1)
    press('Enter')

    expect(spy).toHaveBeenCalledWith('[Scrollex] Error in keyboardNav callback:', keyError)
    expect(spy).toHaveBeenCalledWith('[Scrollex] Error in keyboardNav callback:', selectError)
    expect(uncaught).toEqual([])
    kernel.destroy()
  })
})
