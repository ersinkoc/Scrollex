/* eslint-disable @typescript-eslint/no-misused-promises -- async callbacks handed to void-typed options are what these tests check */
import { vi } from 'vitest'
import { EventBus } from '../../src/kernel/event-bus.js'
import { createKernel } from '../../src/kernel/kernel.js'
import { bidirectional } from '../../src/plugins/optional/bidirectional.js'
import type { Plugin } from '../../src/types.js'

// An async callback (a `=> void` type accepts one) that rejects is reported like a throwing one, never left as an
// unhandled rejection: kernel listeners, plugin hooks, plugin install / uninstall, bidirectional's onLoadMore.

function plugin(name: string, extra: Partial<Plugin>): Plugin {
  return { name, version: '1.0.0', type: 'optional', install() {}, uninstall() {}, ...extra }
}

const scroll = {
  type: 'scroll' as const,
  scrollTop: 0,
  scrollLeft: 0,
  deltaY: 0,
  deltaX: 0,
  direction: 'none' as const,
  timestamp: 0,
}

async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('rejections of async callbacks', () => {
  // (vitest itself fails the run on an unhandled rejection)
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('are reported on the console with the package prefix', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const errors = {
      listener: new Error('listener'),
      once: new Error('once'),
      hook: new Error('hook'),
      install: new Error('install'),
      uninstall: new Error('uninstall'),
      loadMore: new Error('onLoadMore'),
    }

    const kernel = createKernel({ itemCount: 1 })
    kernel.on('items-change', async () => {
      throw errors.listener
    })
    kernel.register(
      plugin('hook', {
        hooks: {
          onItemsChange: async () => {
            throw errors.hook
          },
        },
      })
    )
    kernel.configure({ itemCount: 2 })
    kernel.register(
      plugin('install', {
        install: async () => {
          throw errors.install
        },
      })
    )
    kernel.register(
      plugin('uninstall', {
        uninstall: async () => {
          throw errors.uninstall
        },
      })
    )
    kernel.register(
      bidirectional({
        initialPosition: 'top',
        onLoadMore: async () => {
          throw errors.loadMore
        },
      })
    )
    kernel.emit(scroll)
    kernel.destroy()
    // (once handlers are the event bus's own)
    const bus = new EventBus()
    bus.once('scroll', async () => {
      throw errors.once
    })
    bus.emit(scroll)
    await settle()

    for (const error of Object.values(errors)) {
      expect(spy).toHaveBeenCalledWith(expect.stringMatching(/^\[Scrollex\] /), error)
    }
  })

  it('leave resolved promises and plain return values alone', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const kernel = createKernel({ itemCount: 1 })
    const listener = vi.fn(async () => {})
    kernel.on('items-change', listener)
    kernel.on('items-change', () => 42 as unknown as void)
    kernel.configure({ itemCount: 2 })
    await settle()

    expect(listener).toHaveBeenCalledTimes(1)
    expect(spy).not.toHaveBeenCalled()
  })
})
