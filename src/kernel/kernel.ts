import type {
  Kernel,
  KernelOptions,
  Plugin,
  PluginInfo,
  ScrollPosition,
  Viewport,
  Range,
  KernelEvent,
  EventHandler,
  Unsubscribe,
  ScrollOptions,
  ScrollToIndexOptions,
} from '../types.js'
import { EventBus } from './event-bus.js'
import { ScrollEngine } from './scroll-engine.js'
import { ViewportManager } from './viewport.js'
import { RangeCalculator } from './range-calculator.js'
import { PluginRegistry } from './plugin-registry.js'
import { normalizeItemCount, normalizeOverscan } from '../utils/array.js'
import { getAlignedOffset, resolveAlignment } from '../utils/scroll.js'
import type { ResolvedAlignment } from '../utils/scroll.js'
import { raf, cancelRaf } from '../utils/raf.js'

/**
 * Package-internal kernel state the core plugins use (not part of the Kernel interface).
 *
 * @internal
 */
export interface KernelInternals {
  /**
   * Scroll requests made through the kernel (setScrollPosition, scrollTo, scrollToIndex): a newer request
   * supersedes the scroll controller plugin's animation, as it already supersedes the kernel's own.
   */
  scrollRequestCount(): number
  /** After an index scroll: re-target it until the item stays at its alignment (see scrollToIndex) */
  correctIndexScroll(index: number, align: ResolvedAlignment, additionalOffset: number): void
}

const kernelInternals = new WeakMap<Kernel, KernelInternals>()

/**
 * Internals of a kernel made by createKernel, or undefined for any other object.
 *
 * @internal
 */
export function getKernelInternals(kernel: Kernel): KernelInternals | undefined {
  return kernelInternals.get(kernel)
}

/**
 * Number of scroll requests made through a kernel, or undefined for an object that createKernel did not create.
 *
 * @internal
 */
export function getScrollRequestCount(kernel: Kernel): number | undefined {
  return kernelInternals.get(kernel)?.scrollRequestCount()
}

/** Re-targeting passes after an index scroll at most (each one a frame that found the item moved) */
const MAX_INDEX_CORRECTIONS = 10
/** Frames in a row the item must stay at its alignment before the re-targeting stops */
const STABLE_FRAMES = 2

/**
 * Default kernel options.
 */
const DEFAULT_OPTIONS: KernelOptions = {
  itemCount: 0,
  estimatedItemHeight: 50,
  overscan: 5,
  direction: 'vertical',
  getItemKey: (index) => index,
}

/**
 * Creates a new kernel instance.
 *
 * @param options - Kernel configuration
 * @returns Kernel instance
 */
export function createKernel(options: Partial<KernelOptions> = {}): Kernel {
  const config: KernelOptions = { ...DEFAULT_OPTIONS }
  // An option given as undefined keeps its default (as when it is left out)
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) (config as unknown as Record<string, unknown>)[key] = value
  }
  config.itemCount = normalizeItemCount(config.itemCount)
  config.overscan = normalizeOverscan(config.overscan)

  // Core components
  const eventBus = new EventBus()
  const scrollEngine = new ScrollEngine()
  scrollEngine.setDirection(config.direction)
  const viewportManager = new ViewportManager()
  const rangeCalculator = new RangeCalculator({
    itemCount: config.itemCount,
    estimatedItemHeight: config.estimatedItemHeight,
    overscan: config.overscan,
    getItemSize: config.getItemSize,
  })
  const pluginRegistry = new PluginRegistry()
  let scrollRequests = 0

  /** Space before the first item: item offsets and the total size include it */
  const startPadding = (): number => config.paddingStart ?? 0
  /** Space before the list in the scroll container: offsets in the container include it, the total size does not */
  const listStart = (): number => (config.scrollMargin ?? 0) + startPadding()

  const isHorizontal = (): boolean => config.direction === 'horizontal'
  /** Scroll offset along the list's axis */
  const axisOffset = (): number => {
    const position = scrollEngine.getScrollPosition()
    return isHorizontal() ? position.scrollLeft : position.scrollTop
  }
  const viewportSize = (): number => {
    const viewport = viewportManager.getViewport()
    return isHorizontal() ? viewport.width : viewport.height
  }
  /** Scroll offset that shows an item at an alignment, from the current layout */
  const indexTarget = (index: number, align: ResolvedAlignment, additionalOffset: number): number =>
    getAlignedOffset(
      align,
      rangeCalculator.getItemOffset(index) + listStart(),
      rangeCalculator.getItemSize(index),
      viewportSize(),
      additionalOffset,
      rangeCalculator.getTotalSize() + listStart() - viewportSize()
    )

  // Index scroll re-targeting (see correctIndexScroll)
  let correctionFrame: number | null = null
  // The offset the re-targeting left the container at (NaN: not known, during an animation); a different offset
  // on the next frame means the reader scrolled, and the re-targeting leaves it alone
  let correctionExpected = NaN

  function stopIndexCorrection(): void {
    if (correctionFrame !== null) {
      cancelRaf(correctionFrame)
      correctionFrame = null
    }
  }

  /**
   * After a scroll to an index: items measured at their real size (the ones the scroll lands on, the ones a smooth
   * scroll passes) move the item away from where the scroll put it. Check on each frame and scroll to the item's
   * current target again until it stays there, a newer scroll request is made, or the reader scrolls; at most
   * MAX_INDEX_CORRECTIONS times. A running smooth scroll is waited for.
   */
  function correctIndexScroll(
    index: number,
    align: ResolvedAlignment,
    additionalOffset: number
  ): void {
    stopIndexCorrection()
    const request = scrollRequests
    let passes = 0
    let stable = 0
    correctionExpected = scrollEngine.isAnimating() ? NaN : axisOffset()

    const check = (): void => {
      correctionFrame = null
      if (!attached || scrollRequests !== request) return
      if (scrollEngine.isAnimating()) {
        correctionExpected = NaN
        correctionFrame = raf(check)
        return
      }

      const current = axisOffset()
      if (!Number.isNaN(correctionExpected) && Math.abs(current - correctionExpected) > 1) return

      const target = indexTarget(index, align, additionalOffset)
      if (Math.abs(target - current) <= 1) {
        stable++
        if (stable >= STABLE_FRAMES) return
      } else {
        if (passes >= MAX_INDEX_CORRECTIONS) return
        passes++
        stable = 0
        scrollEngine.setScrollPosition(
          isHorizontal() ? { scrollLeft: target } : { scrollTop: target }
        )
      }
      correctionExpected = axisOffset()
      correctionFrame = raf(check)
    }

    correctionFrame = raf(check)
  }

  // The first range is announced even when it equals the empty range the kernel starts with (a single item,
  // or items taller than the viewport with no overscan): listeners build their items from the event
  let rangeAnnounced = false

  // State
  let currentRange: Range = {
    startIndex: 0,
    endIndex: 0,
    overscanStartIndex: 0,
    overscanEndIndex: 0,
  }
  let attached = false

  // Kernel instance
  const kernel: Kernel = {
    // Plugin Management
    register(plugin: Plugin): void {
      pluginRegistry.register(plugin)
    },

    unregister(pluginName: string): void {
      pluginRegistry.unregister(pluginName)
    },

    getPlugin<T extends Plugin>(name: string): T | undefined {
      return pluginRegistry.get<T>(name)
    },

    listPlugins(): PluginInfo[] {
      return pluginRegistry.list()
    },

    // Scroll Control
    getScrollPosition(): ScrollPosition {
      const position = scrollEngine.getScrollPosition()
      // The position along the list's own axis, and how far along the scroll range it is
      const horizontal = config.direction === 'horizontal'
      const offset = horizontal ? position.scrollLeft : position.scrollTop
      const viewport = viewportManager.getViewport()
      const maxScroll =
        rangeCalculator.getTotalSize() +
        listStart() -
        (horizontal ? viewport.width : viewport.height)
      const percentage = maxScroll > 0 ? Math.min(1, Math.max(0, offset / maxScroll)) : 0
      return { ...position, offset, percentage }
    },

    setScrollPosition(position: Partial<ScrollPosition>): void {
      scrollRequests++
      scrollEngine.setScrollPosition(position)
    },

    scrollTo(offset: number, options?: ScrollOptions): void {
      scrollRequests++
      scrollEngine.scrollTo(offset, options)
    },

    scrollToIndex(index: number, options: ScrollToIndexOptions = {}): void {
      const { align = 'auto', offset: additionalOffset = 0, ...scrollOptions } = options

      const resolved = resolveAlignment(
        align,
        rangeCalculator.getItemOffset(index) + listStart(),
        rangeCalculator.getItemSize(index),
        axisOffset(),
        viewportSize()
      )
      // Item is already visible, no scroll needed
      if (resolved === null) return

      scrollRequests++
      scrollEngine.scrollTo(indexTarget(index, resolved, additionalOffset), scrollOptions)
      correctIndexScroll(index, resolved, additionalOffset)
    },

    // Viewport
    getViewport(): Viewport {
      return viewportManager.getViewport()
    },

    getVisibleRange(): Range {
      return { ...currentRange }
    },

    getRenderRange(): Range {
      return {
        startIndex: currentRange.overscanStartIndex,
        endIndex: currentRange.overscanEndIndex,
        overscanStartIndex: currentRange.overscanStartIndex,
        overscanEndIndex: currentRange.overscanEndIndex,
        start: currentRange.overscanStartIndex,
        end: currentRange.overscanEndIndex,
      }
    },

    // Measurement
    measureItem(index: number, size: number): void {
      // A size that is not a finite non-negative number would poison the running totals, and an index that
      // is not one of the current items would apply to a different item once the list changes
      if (!Number.isFinite(size) || size < 0) return
      if (!Number.isInteger(index) || index < 0 || index >= rangeCalculator.getItemCount()) return

      // Scroll anchoring: the first visible item keeps its place on screen when the items above it change size
      // (including unmeasured ones, whose estimate follows the measured average). A smooth scroll in progress
      // writes absolute offsets; an index scroll is re-targeted after it (correctIndexScroll). The offset is read
      // from the container: a scroll the reader just made may not have been processed yet.
      const scrollOffset = scrollEngine.getLiveOffset() - listStart()
      const anchor =
        config.scrollAnchoring !== false &&
        attached &&
        scrollOffset > 0 &&
        !scrollEngine.isAnimating()
          ? rangeCalculator.getItemAtOffset(scrollOffset)
          : -1
      const anchorOffset = anchor >= 0 ? rangeCalculator.getItemOffset(anchor) : 0

      const previousHeight = rangeCalculator.setItemHeight(index, size)

      if (anchor >= 0) {
        const delta = rangeCalculator.getItemOffset(anchor) - anchorOffset
        if (delta !== 0) {
          // The move the container made, which the browser rounds to whole pixels: adding the exact deltas of
          // several measurements drifted from the position by more than the pixel the index scroll re-targeting
          // allows, and it took the difference for the reader scrolling and stopped
          const before = scrollEngine.getLiveOffset()
          scrollEngine.adjustScrollPosition(delta)
          correctionExpected += axisOffset() - before
        }
      }

      eventBus.emit({
        type: 'item-measured',
        index,
        height: size,
        previousHeight,
      })

      // Recalculate range after measurement
      updateVisibleRange()
    },

    getCachedHeight(index: number): number | undefined {
      return rangeCalculator.getCachedHeight(index)
    },

    invalidateMeasurement(index: number): void {
      const wasMeasured = rangeCalculator.getCachedHeight(index) !== undefined
      rangeCalculator.invalidate(index)
      // Offsets and the total size moved even if the visible indices did not
      updateVisibleRange(wasMeasured)
    },

    invalidateAllMeasurements(): void {
      rangeCalculator.invalidateAll()
      updateVisibleRange(true)
    },

    getEstimatedHeight(): number {
      return rangeCalculator.getEstimatedHeight()
    },

    getItemOffset(index: number): number {
      return rangeCalculator.getItemOffset(index) + listStart()
    },

    // Events
    emit(event: KernelEvent): void {
      eventBus.emit(event)
    },

    on<T extends KernelEvent>(eventType: T['type'], handler: EventHandler<T>): Unsubscribe {
      return eventBus.on(eventType, handler)
    },

    off<T extends KernelEvent>(eventType: T['type'], handler: EventHandler<T>): void {
      eventBus.off(eventType, handler)
    },

    // Configuration
    configure(newOptions: Partial<KernelOptions>): void {
      const previousCount = config.itemCount

      if (newOptions.itemCount !== undefined) {
        const itemCount = normalizeItemCount(newOptions.itemCount)
        config.itemCount = itemCount
        rangeCalculator.setItemCount(itemCount)

        if (itemCount !== previousCount) {
          eventBus.emit({
            type: 'items-change',
            count: itemCount,
            previousCount,
          })
        }
      }

      let layoutChanged = false
      if (newOptions.paddingStart !== undefined) {
        layoutChanged = newOptions.paddingStart !== startPadding()
        config.paddingStart = newOptions.paddingStart
      }

      if (newOptions.scrollMargin !== undefined) {
        layoutChanged = layoutChanged || newOptions.scrollMargin !== (config.scrollMargin ?? 0)
        config.scrollMargin = newOptions.scrollMargin
      }

      if ('getItemSize' in newOptions && newOptions.getItemSize !== config.getItemSize) {
        config.getItemSize = newOptions.getItemSize
        // Only a size that really moved re-announces the layout (an inline getter is a new function every render)
        layoutChanged = rangeCalculator.setSizeGetter(newOptions.getItemSize) || layoutChanged
      }

      if (newOptions.estimatedItemHeight !== undefined) {
        layoutChanged =
          layoutChanged || newOptions.estimatedItemHeight !== config.estimatedItemHeight
        config.estimatedItemHeight = newOptions.estimatedItemHeight
        rangeCalculator.setEstimatedHeight(newOptions.estimatedItemHeight)
      }

      if (newOptions.overscan !== undefined) {
        config.overscan = normalizeOverscan(newOptions.overscan)
        rangeCalculator.setOverscan(config.overscan)
      }

      if (newOptions.direction !== undefined) {
        config.direction = newOptions.direction
        scrollEngine.setDirection(newOptions.direction)
      }

      if (newOptions.getItemKey !== undefined) {
        config.getItemKey = newOptions.getItemKey
      }

      if (newOptions.scrollAnchoring !== undefined) {
        config.scrollAnchoring = newOptions.scrollAnchoring
      }

      // A new estimate moves the offsets of unmeasured items and the total size even if the visible indices stay
      updateVisibleRange(layoutChanged)
    },

    getOptions(): KernelOptions {
      return { ...config }
    },

    // State
    isScrolling(): boolean {
      return scrollEngine.isScrolling()
    },

    getItemCount(): number {
      return config.itemCount
    },

    getTotalSize(): number {
      return rangeCalculator.getTotalSize() + startPadding()
    },

    // Lifecycle
    attach(container: HTMLElement): void {
      if (attached) {
        kernel.detach()
      }

      const previousViewport = viewportManager.getViewport()

      scrollEngine.attach(container)
      viewportManager.attach(container)
      attached = true

      // Set up callbacks
      scrollEngine.onScroll((event) => {
        eventBus.emit(event)
        updateVisibleRange()
      })

      scrollEngine.onScrollStart((event) => {
        eventBus.emit(event)
      })

      scrollEngine.onScrollEnd((event) => {
        eventBus.emit(event)
      })

      viewportManager.onChange((event) => {
        eventBus.emit(event)
        updateVisibleRange()
      })

      // Attaching can change the viewport (plugins installed earlier saw an empty one): tell them
      const viewport = viewportManager.getViewport()
      if (
        viewport.width !== previousViewport.width ||
        viewport.height !== previousViewport.height ||
        viewport.scrollWidth !== previousViewport.scrollWidth ||
        viewport.scrollHeight !== previousViewport.scrollHeight
      ) {
        eventBus.emit({ type: 'resize', viewport, previousViewport })
      }

      // Initial range calculation
      updateVisibleRange()
    },

    detach(): void {
      stopIndexCorrection()
      scrollEngine.detach()
      viewportManager.detach()
      attached = false
    },

    destroy(): void {
      kernel.detach()
      pluginRegistry.clear()
      eventBus.clear()
    },
  }

  // Set kernel reference in plugin registry
  pluginRegistry.setKernel(kernel)
  kernelInternals.set(kernel, {
    scrollRequestCount: () => scrollRequests,
    correctIndexScroll,
  })

  /**
   * Update the visible range and emit event if changed.
   *
   * @param layoutChanged - Offsets / sizes changed: emit even when the visible indices did not
   */
  function updateVisibleRange(layoutChanged = false): void {
    if (!attached) return

    const viewport = viewportManager.getViewport()
    const scrollPosition = scrollEngine.getScrollPosition()
    // Items start after the margin and the padding, so the part of the viewport that shows items starts that much earlier
    const scrollOffset =
      (config.direction === 'vertical' ? scrollPosition.scrollTop : scrollPosition.scrollLeft) -
      listStart()
    const viewportSize = config.direction === 'vertical' ? viewport.height : viewport.width

    const previousRange = { ...currentRange }
    currentRange = rangeCalculator.getVisibleRange(scrollOffset, viewportSize)

    // Check if range changed
    if (
      layoutChanged ||
      !rangeAnnounced ||
      currentRange.startIndex !== previousRange.startIndex ||
      currentRange.endIndex !== previousRange.endIndex ||
      currentRange.overscanStartIndex !== previousRange.overscanStartIndex ||
      currentRange.overscanEndIndex !== previousRange.overscanEndIndex
    ) {
      rangeAnnounced = true
      eventBus.emit({
        type: 'visible-range-change',
        range: currentRange,
        previousRange,
      })
    }
  }

  return kernel
}

/**
 * Create a plugin helper function.
 *
 * @param config - Plugin configuration
 * @returns Plugin instance
 */
export function createPlugin(config: {
  name: string
  version: string
  type: 'core' | 'optional'
  install: (kernel: Kernel) => void
  uninstall?: () => void
  hooks?: Plugin['hooks']
  api?: Plugin['api']
}): Plugin {
  return {
    name: config.name,
    version: config.version,
    type: config.type,
    hooks: config.hooks,
    api: config.api as unknown,

    install(kernel: Kernel): void {
      config.install(kernel)
    },

    uninstall(): void {
      config.uninstall?.()
    },
  }
}
