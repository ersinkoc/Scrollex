// Runs against the packed and installed archive (scripts/check-package.mjs), in plain Node: no DOM.
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  VirtualList,
  VirtualGrid,
  createKernel,
  infiniteLoaderPlugin,
  listRendererPlugin,
} from '@oxog/scrollex'
import * as plugins from '@oxog/scrollex/plugins'

// Both entry points hand out the same core plugins (one shared chunk, one copy of their module state)
assert.equal(plugins.infiniteLoaderPlugin, infiniteLoaderPlugin)
assert.equal(plugins.listRendererPlugin, listRendererPlugin)

// The kernel works without a DOM and its math stays finite with nothing attached
const kernel = createKernel({ itemCount: 100, estimatedItemHeight: 20 })
assert.equal(kernel.getTotalSize(), 2000)
assert.equal(kernel.getItemOffset(10), 200)
assert.deepEqual(
  { offset: kernel.getScrollPosition().offset, percentage: kernel.getScrollPosition().percentage },
  { offset: 0, percentage: 0 }
)
kernel.destroy()

// Server rendering: importing and rendering the components touches no browser global
const data = Array.from({ length: 50 }, (_, i) => `row-${i}`)
const html = renderToString(
  createElement(VirtualList, {
    data,
    itemHeight: 30,
    height: 300,
    renderItem: ({ item, style }) => createElement('div', { style }, item),
  })
)
assert.match(html, /role="listbox"|<div/)
const grid = renderToString(
  createElement(VirtualGrid, {
    data,
    itemHeight: 30,
    columns: 3,
    height: 300,
    renderItem: ({ item, style }) => createElement('div', { style }, item),
  })
)
assert.ok(grid.length > 0)

console.log('ESM smoke ok')
