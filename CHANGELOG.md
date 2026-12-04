# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- An `async` callback that rejected (a `kernel.on()` listener, a plugin hook, a plugin's `install` / `uninstall`, `bidirectional`'s `onLoadMore`) became an unhandled rejection. The rejection is now reported on `console.error` with the `[Scrollex]` prefix, as a throwing callback already was.
- `dragToReorder`: a throwing `onReorder` or `onDragEnd` left the drag in progress after the drop (`isDragging()` stayed `true`, the row stayed `aria-grabbed`, the auto-scroll interval kept running) and the error escaped from the drag event handler. The drag now ends; errors of `onReorder`, `onDragEnd` and `onDragStart` are reported on `console.error` with the `[Scrollex]` prefix.
- `keyboardNav`: a throwing `onFocus` stopped the newly focused item from being scrolled into view, and errors of `onKeyDown`, `onFocus`, `onSelect` and `getItemText` escaped from the document `keydown` listener as uncaught exceptions. The item is now revealed first; errors from keys are reported on `console.error` with the `[Scrollex]` prefix, and API calls such as `setFocusedIndex()` still throw the `onFocus` error to their caller.
- `VirtualList`, `VirtualGrid` and `VirtualMasonry`: a throwing `onScroll` prop skipped the infinite-scroll check that runs after it, so scrolling to the end never called `onLoadMore`. The error is now reported on `console.error` with the `[Scrollex]` prefix and the check still runs.

## [1.3.4] - 2026-12-04

### Fixed
- `createKernel()` let an option given as `undefined` replace its default, so `createKernel({ itemCount, estimatedItemHeight: options.rowHeight })` with the setting unset laid the list out with `NaN` offsets and a `NaN` total size (nothing was shown). An `undefined` option now keeps its default. An item count below 0, `NaN` or infinite (for example `count: rows.length - 1` on an empty list, in `createKernel()`, `configure()` or `useVirtualList()`) gave a negative total size or threw `RangeError: Invalid typed array length`; it now counts as an empty list, and a fractional count is rounded down.

## [1.3.3] - 2026-12-03

### Fixed
- `throttle` and `throttleRAF` (from `utils`) ran the trailing call with the latest arguments but with the `this` of the call that scheduled it, so a throttled method shared between objects ran on the wrong object. The trailing call now uses the `this` of the latest call, as `debounce` already does.

## [1.3.2] - 2026-12-02

### Documentation
- README "Hooks" example compiles under `strict`: `MyList` types its `items` prop (it was an implicit `any`) and reads the row with `items[virtualItem.index]?.name`, which also compiles with `noUncheckedIndexedAccess`.

### Internal
- `tests/readme/readme-examples.test.tsx` renders every README example verbatim in jsdom and checks what it shows (visible rows and overscan, grid and masonry layout, the hook's offsets, infinite loading through both plugin examples). A drift guard fails when a README block changes without the test, and checks that every name a README block imports is exported by its entry point.

## [1.3.1] - 2026-12-02

### Fixed
- `VirtualList` / `useVirtualList` with measured rows (`itemHeight="auto"` / `measureElement`) no longer locks up the page in a render loop. A row that already had a size was measured again from its on-screen box on every render, which varies by a fraction of a pixel with the row's offset; the new size moved the offsets, which rendered and measured the rows again, without end (React's "Maximum update depth exceeded", thrown inside the kernel's event handler, so the loop never stopped). Such a row now takes its size from the `ResizeObserver` only, which reports its layout size.
- Scroll anchoring near the end of a list: when rows measured above the viewport move the scroll position past the end of the content rendered so far (the new total size is rendered after the measurement), the browser clamped the position and the reader landed hundreds of rows away; jumping to the end of a list whose rows were not measured yet showed rows from the middle. The position is now kept and written again once the content has grown.
- Scroll anchoring reads the container's current offset: a scroll the reader made that had not been processed yet (it is handled on the next frame) no longer leaves measurements unanchored.
- `scrollToIndex` with measured rows stops short of the row less often: the re-targeting after the scroll added up the exact anchoring moves while the browser rounds each one to a whole pixel, took the drift for the reader scrolling and gave up, leaving the row tens of pixels from its alignment.

### Internal
- Real-browser test suite (`npm run test:browser`, `vitest.config.browser.mts`, `tests/browser`; Vitest browser mode with Playwright's Chromium): scroll anchoring mid-list and at the end of the list, instant and smooth `scrollToIndex` with measured rows, horizontal lists, container and width resizes, and that unmounting releases every animation frame, timer, listener and resize observation. It runs in the `Browser tests` workflow, not in `npm run check`; locally `PW_CHANNEL=chrome npm run test:browser` uses an installed Chrome.

## [1.3.0] - 2026-12-02

### Added
- Scroll anchoring, on by default (`scrollAnchoring` kernel option, `useVirtualList` option and `VirtualList` prop; `false` opts out): when items above the viewport are measured at a size other than their estimate, the scroll position moves by the change so the first visible item stays where it is on screen.

### Fixed
- `scrollToIndex` with measured (`itemHeight="auto"` / `measureElement`) rows ends at the requested row. The target was computed once from estimated sizes, and the rows measured as the scroll landed (or as a smooth scroll passed them) moved the row away, by thousands of pixels when their real size differed from the estimate. The kernel and `scrollControllerPlugin` now re-target the scroll on the following frames until the row stays at its alignment (at most 10 times; a newer scroll request or the reader scrolling stops it).
- `scrollControllerPlugin`: a scroll requested through the kernel while the plugin's smooth scroll is running (`scrollTo` / `scrollToIndex` from a component ref or a hook, `keyboardNav`'s Home/End, `kernel.setScrollPosition`) now stops that animation. The animation used to keep going and override the newer request, and cancelled a newer smooth kernel scroll on its next frame.
- `debugPanel`: `show()` or `toggle()` while the plugin is not installed (its list not mounted) no longer starts the FPS animation-frame loop and the stats timer, which ran until the panel was hidden. A visible panel starts monitoring when it is installed.

## [1.2.1] - 2026-12-02

### Fixed
- `VirtualList` with a numeric `itemHeight` no longer re-sizes every item on each render: it handed the kernel a new size function every time, and the kernel compared all items against it, so each scroll frame did work proportional to the length of the list (about 0.4 s per frame for a million rows). The items are sized again only when `itemHeight` changes.
- `scrollRestoration({ saveOnScroll: true })` no longer drops the save that is still waiting out `debounceMs` when the plugin is uninstalled: a plugin passed inline (replaced on every parent render) or a list that unmounts right after the reader scrolled now writes that last position instead of keeping an older one.
- `useVirtualMasonry` keys follow the current `getItemKey` after a reorder that keeps the item count, as `useVirtualList` and `useVirtualGrid` already did: the keys used to stay those of the previous order, so React kept a row's state with the wrong item.

## [1.2.0] - 2026-12-02

### Added

- `typesVersions` for TypeScript projects with `moduleResolution: "node"`
  (node10), which ignores `exports`: `@oxog/scrollex/plugins` now resolves to
  its type declarations there.

### Changed

- `@types/react` (`>=17.0.0`) is declared as an optional peer dependency: the
  type declarations import `react`, so TypeScript users need it. npm does not
  install optional peers; the runtime is unchanged.
- `engines.node` is written as `>=18` (was `>=18.0.0`; same range).
- Tooling: adopted oxog-standard (ESLint 10 with typescript-eslint type-checked
  rules and the React hooks rules, TypeScript 5.9, publint and Are The Types
  Wrong in `test:package`, managed CI and tag-triggered npm Trusted
  Publishing). Lint fixes in the sources do not change behaviour: the infinite
  loader's fire-and-forget loads are marked with `void`, the scroll listener no
  longer returns the throttled call's (unused) result, scroll restoration reads
  the keyboard-nav plugin's `api` once, and redundant type assertions and unused
  type imports were removed. The type declarations are unchanged.

## [1.1.1] - 2026-12-01

### Fixed
- `useVirtualList({ getItemHeight })` lays out every item at its height up front: `totalSize`, item offsets, the visible range and `scrollToIndex` use it from the first render, with or without `measureElement` (it used to be read only when `measureElement` attached a row, so a list of 100 rows of 100px reported a `totalSize` of 5000 with the default estimate). A new `getItemHeight` function re-lays out the items it sizes; the layout is only re-announced when a height actually changed, so an inline function is fine. `VirtualList` with a numeric `itemHeight` gets the same treatment.
- `useVirtualList({ scrollMargin })` is no longer ignored: it is the space above the list inside the same scroll container (a header, say). The visible range, `scrollToIndex`, the scroll controller, the infinite loader and scroll restoration account for it; `virtualItems[i].start` and `totalSize` stay relative to the list element, so rows are positioned exactly as before. The kernel accepts it as `scrollMargin` too (`getItemOffset` then includes it).
- README and LLMS.md: the bundle size is the measured ~11.7 KB min+gzip for any single import of `@oxog/scrollex` (the entries share one chunk), not "~5KB core"; the unmeasured "60fps" claims are gone.

### Added
- `KernelOptions.getItemSize` (the kernel side of `getItemHeight`) and `KernelOptions.scrollMargin`.

## [1.1.0] - 2026-11-30

### Fixed
- `VirtualList`, `VirtualGrid` and `VirtualMasonry`: an `onLoadMore` started by scrolling that rejects (or throws) is logged as `[Scrollex] Error in onLoadMore:` instead of becoming an unhandled promise rejection, the same as a load started for a list that does not fill its viewport.
- `bidirectional` passed inline (`plugins={[bidirectional(...)]}`) keeps following the bottom when new items arrive: the instance that saw the new items was replaced in the same commit and its scroll to the bottom was dropped.
- `scrollRestoration` no longer stops saving for good when the saved position is past the end of a list that stays shorter: once the reader scrolls, the wait for more data ends and the position is saved on unmount again.
- `kernel.destroy()` (and the event bus's `clear` / `clearEvent`) called from inside an event handler stops the handlers it removed from running for the rest of that event, as `off()` already did.

### Changed
- `@oxog/scrollex` and `@oxog/scrollex/plugins` are built together with code splitting: the core plugins exported by both entry points are now the same functions and share their per-kernel state (each entry used to bundle its own copy).
- `react-dom` is an optional peer dependency (`peerDependenciesMeta`): the package never imports it.
- `exports` lists `./package.json`.
- Releases are published by a manually started `Publish` workflow (npm trusted publishing with provenance) instead of on a pushed `v*` tag; `npm run prepublishOnly` runs lint, typecheck, tests with coverage, the build and a check of the packed archive.

### Internal
- ESLint 9 with `typescript-eslint` covers `src` and `tests` with no warnings allowed; `typecheck` also checks the tests (`tsconfig.test.json`).
- `npm run test:package` packs the archive, installs it with React into a scratch project, imports both entry points through ESM and CommonJS, type-checks them under `NodeNext` and runs smoke tests (including server rendering in plain Node). CI runs it on Node 18, 20, 22 and 24; lint, typecheck, tests and build run on Node 22 and 24.
- The documented-browser-versions test matched no version at all (its pattern lost its backslashes in a template literal) and a masonry gap test asserted nothing; both now check what they describe.

## [1.0.3] - 2026-11-27

### Changed
- Releases are cut by the `Publish` workflow from a `v*` tag: it checks the tag against `package.json` and that the version is not already on npm before installing anything, then builds, tests and publishes the tagged commit with a provenance attestation.
- A prerelease version such as `1.0.4-beta.0` publishes under its own dist-tag (`beta`), so a test release can be installed with `@beta` without moving `latest`.
- No source file changed since 1.0.2: this release ships the same code with the release process now living in the repository, and `CI` no longer runs on tags, so `Publish` is the only workflow a release triggers.

### Internal
- CI and tests only, no runtime change: the suite runs on the `vmThreads` pool behind a coverage gate that `CI` enforces; the documentation website is installed with `npm ci`, typechecked and built in `CI`, and the Pages deploy waits for those checks and runs off Node 20; `prismjs` is deduped onto 1.30.0.
- The `1.0.x` changelog version links point at their tag pages instead of commit ranges.
- `npm run build` cleans `dist` once, before `tsup` starts: the first tsup config used to clean it while the plugins config was writing `dist/plugins`, which occasionally left `plugins/index.d.ts` and `plugins/index.d.cts` out of the build; the same command now also fails loudly if any of the 12 expected `dist` files is missing after `tsup` finishes, so a partial build can never reach npm.

## [1.0.2] - 2026-11-24

### Changed
- `engines` reports `>= 18.0.0` again: both published bundles import only `react` and `react/jsx-runtime`, so the Node 22.18 floor that the current test and build tools need is a development-only constraint and no longer warns installers of the package.
- The toolchain requirement is declared in `devEngines` (`^22.18.0 || ^24.11.0 || >=26.0.0`, `onFail: "warn"`), which npm checks when a contributor installs the project.
- CI runs on Node 24 and still runs `npm ci`, typecheck, the test suite and the build.

### Security
- Updated the dev-only dependency tree to clear the reachable Dependabot advisories: `vitest` and `@vitest/coverage-v8` 5.1.1, `tsup` 9.0.0, and the website's React Router 7.18.7, Vite 8.3.8 and `@vitejs/plugin-react` 6.3.0. Nothing shipped changed: `dist` still imports only React.

### Removed
- Unused `vitepress` devDependency and its `docs:*` scripts, which pointed at a `docs/` directory that does not exist.

## [1.0.1] - 2026-11-24

### Changed
- `Range.endIndex` is now the last item that is at least partly inside the viewport (inclusive, as documented). It used to be one past it, so a row starting exactly at the edge counted as visible.
- `useVirtualList` / `createKernel` accept `paddingStart` (`KernelOptions.paddingStart`); `initialScrollOffset` is applied once on mount.
- `keyboardNav`: with nothing focused, `ArrowDown` / `ArrowRight` focus the first item and other keys no longer move the focus; `Enter` / `Space` only act on a focused item.
- `VirtualList` ARIA: options carry `aria-setsize` / `aria-posinset` (the position among all items) instead of the unsupported `aria-rowcount` / `aria-rowindex`; a horizontal list exposes `aria-orientation="horizontal"`.
- `DragHandleProps` handlers are typed with the new `DragEventLike` so they can be spread on React elements; `UseMeasureOptions`, `UseMeasureReturn` and `DragEventLike` are exported.

### Fixed
- Hooks: `virtualItems` never contains items beyond the data in the render where the data shrinks (`items[virtualItem.index]` no longer throws).
- A smooth scroll keeps running when a masonry's items, columns or gap change.
- Item counts: measurements of removed items are dropped when the list shrinks; `measureItem` ignores invalid sizes and indices; entries that are `undefined` are rendered like any other item.
- Plugins created inline on every render (`plugins={[...]}`) keep their state per list: `infiniteLoaderPlugin` (load in flight), `keyboardNav` (focus), `dragToReorder` (drag in progress), `bidirectional` / `scrollRestoration` (one-time actions).
- Infinite loading: horizontal lists measure the end along their own axis, and a list that does not fill its viewport asks for more data.
- Grid: `aria-rowcount` is right right after mounting and after count changes; `overscan` changes take effect.
- Scroll engine: negative or non-finite animation durations scroll instantly; the position cache follows the clamped scroll position.
- Debug panel counts and percentage, masonry row visibility, `useMeasureMany` observation and several documentation samples were corrected.
- `keyboardNav`: `PageUp` / `PageDown` stop at the ends with `loop` on (arrow keys still wrap), and in a grid the focused item's whole row is scrolled into view.
- `scrollRestoration` restores the position of a new `key` on a list that stays mounted; `EventBus` once-handlers follow the same dispatch snapshot as other handlers.
- Layout inputs: `columns` that is not a positive whole number (0, a fraction, NaN) and `overscan` that is NaN or negative no longer break or empty the list/grid/masonry; a masonry item with a non-finite height no longer poisons the layout.
- Website: icon-only controls in the header and footer have accessible names.
- `columns="auto"` with an unusable `minColumnWidth` (0, negative, NaN) lays out one column instead of crashing the masonry / emptying the grid; `stickyHeaders` follows the axis of a horizontal list; masonry column heights end at each column's last item (no trailing gap) and the renderer reports an empty layout once uninstalled.
- `kernel.getScrollPosition()` now fills `offset` (position along the list's axis) and `percentage` (0-1); the debug panel's viewport overlay and item boundaries switches are documented as not implemented.
- Horizontal lists: `infiniteLoaderPlugin`, `autoMeasurerPlugin` and `bidirectional` follow the list's own axis (`scrollLeft` / width) instead of `scrollTop` / height.
- `infiniteLoaderPlugin` loads for a list that fits its viewport (it looks once at install); `scrollRestoration` waits for data that arrives after mount and no longer overwrites the saved position; `initialScrollOffset` also works when the list is empty at mount.
- Scroll events of programmatic scrolls carry their delta and direction; a smooth scroll never starts backward (its first frame can precede the start time).
- Grid and masonry size their columns from the content box of a padded container; `useVirtualGrid` no longer accepts list-only options it ignores (`estimatedItemHeight`, `horizontal`, `paddingStart`, `paddingEnd`, `scrollMargin`); `GridRendererOptions.getContainerWidth` is new.
- `infiniteLoaderPlugin`'s `reset()` drops the check its debounce window queued for the data being replaced, so a reset list no longer loads for the position it had in the old data.
- Removing items rebuilds the measured count and size sum from the entries that remain: a shifted measurement that lands on an index that is still measured no longer leaves both overstated.
- A programmatic scroll stopped from inside a frame (a host that reports the scroll synchronously) really ends: the running frame neither schedules another one nor clears the state of a newer animation.
- `autoMeasurerPlugin` drops an element's previous index when it is observed for a new one, so an element reused for another row is no longer measured under its stale index.
- `useLoadMoreWhenShort` handles a rejected `onLoadMore()` (logged as `[Scrollex] Error in onLoadMore:`) instead of leaving an unhandled rejection.

## [1.0.0] - 2025-12-27

### Added

#### Core Components
- `VirtualList` - High-performance virtualized list component with fixed and variable heights
- `VirtualGrid` - Multi-column grid virtualization with gap support
- `VirtualMasonry` - Pinterest-style masonry layout with dynamic columns

#### React Hooks
- `useVirtualList` - Hook for custom list virtualization
- `useVirtualGrid` - Hook for custom grid virtualization
- `useVirtualMasonry` - Hook for custom masonry layouts
- `useMeasure` - Hook for measuring element dimensions
- `useMeasureMany` - Hook for batch element measurement
- `useScrollex` - Context hook for accessing kernel instance

#### Micro-Kernel Architecture
- Event-driven kernel with typed event system
- Plugin registry with dependency resolution
- Binary search for O(log n) visible range calculation
- RAF-throttled scroll handling for smooth 60fps rendering
- Configurable viewport management

#### Core Plugins
- `listRendererPlugin` - Core list rendering with positioning
- `gridRendererPlugin` - Grid layout calculations and rendering
- `autoMeasurerPlugin` - Automatic height measurement with ResizeObserver
- `infiniteLoaderPlugin` - Bidirectional infinite scroll with debouncing
- `scrollControllerPlugin` - Programmatic scroll control with easing functions

#### Optional Plugins
- `debugPanel` - Visual debugging panel with FPS, render count, and memory stats

#### Performance Features
- Zero runtime dependencies (React is peer dependency only)
- Tree-shakeable exports for minimal bundle size (~5KB core)
- Measurement caching for variable heights
- CSS containment support for rendering optimization
- Overscan configuration for smooth scrolling

#### Developer Experience
- Full TypeScript support with strict mode
- Comprehensive type definitions for all APIs
- ESM and CJS dual package exports
- Source maps included for debugging
- 71%+ test coverage with Vitest

### Technical Details
- Tested with 100,000+ items at consistent 60fps
- Supports React 17.0.0 and above
- Node.js 18.0.0+ required for development
- Modern browser support (Chrome 80+, Firefox 75+, Safari 13.1+, Edge 80+)

---

[Unreleased]: https://github.com/ersinkoc/Scrollex/compare/v1.3.4...HEAD
[1.3.4]: https://github.com/ersinkoc/Scrollex/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/ersinkoc/Scrollex/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/ersinkoc/Scrollex/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/ersinkoc/Scrollex/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/ersinkoc/Scrollex/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/ersinkoc/Scrollex/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/ersinkoc/Scrollex/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/ersinkoc/Scrollex/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/ersinkoc/Scrollex/compare/v1.0.3...v1.1.0
[1.0.3]: https://github.com/ersinkoc/Scrollex/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/ersinkoc/Scrollex/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/ersinkoc/Scrollex/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/ersinkoc/Scrollex/releases/tag/v1.0.0
