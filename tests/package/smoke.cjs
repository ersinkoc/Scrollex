// Runs against the packed and installed archive (scripts/check-package.mjs), in plain Node: no DOM.
const assert = require('node:assert/strict')
const { createElement } = require('react')
const { renderToString } = require('react-dom/server')
const scrollex = require('@oxog/scrollex')
const plugins = require('@oxog/scrollex/plugins')

// Both entry points hand out the same core plugins (one shared chunk, one copy of their module state)
assert.equal(plugins.infiniteLoaderPlugin, scrollex.infiniteLoaderPlugin)
assert.equal(plugins.scrollControllerPlugin, scrollex.scrollControllerPlugin)

const kernel = scrollex.createKernel({ itemCount: 0 })
assert.equal(kernel.getTotalSize(), 0)
assert.equal(kernel.getScrollPosition().percentage, 0)
kernel.destroy()

const html = renderToString(
  createElement(scrollex.VirtualMasonry, {
    data: [1, 2, 3],
    columns: 2,
    height: 200,
    getItemHeight: () => 40,
    renderItem: ({ item, style }) => createElement('div', { style }, String(item)),
  })
)
assert.ok(html.length > 0)

for (const name of [
  'keyboardNav',
  'stickyHeaders',
  'scrollRestoration',
  'bidirectional',
  'dragToReorder',
  'debugPanel',
  'masonryRenderer',
]) {
  assert.equal(typeof plugins[name], 'function', name)
}

console.log('CJS smoke ok')
