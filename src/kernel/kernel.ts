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
import { normalizeOverscan } from '../utils/array.js'

/**
 * Scroll requests made through each kernel (setScrollPosition, scrollTo, scrollToIndex). Package-internal: a newer
 * request supersedes the scroll controller plugin's animation, as it already supersedes the kernel's own.
 */
const scrollRequestCounts = new WeakMap<Kernel, () => number>()

/**
 * Number of scroll requests made through a kernel, or undefined for an object that createKernel did not create.
 *
 * @internal
 */
export function getScrollRequestCount(kernel: Kernel): number | undefined {
  return scrollRequestCounts.get(kernel)?.()
}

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
  const config: KernelOptions = { ...DEFAULT_OPTIONS, ...options }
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

      const itemOffset = rangeCalculator.getItemOffset(index) + listStart()
      const itemSize = rangeCalculator.getItemSize(index)
      const viewport = viewportManager.getViewport()
      const horizontal = config.direction === 'horizontal'
      const viewportSize = horizontal ? viewport.width : viewport.height

      let targetOffset: number

      switch (align) {
        case 'start':
          targetOffset = itemOffset
          break
        case 'center':
          targetOffset = itemOffset - viewportSize / 2 + itemSize / 2
          break
        case 'end':
          targetOffset = itemOffset - viewportSize + itemSize
          break
        case 'auto':
        default: {
          const scrollPosition = scrollEngine.getScrollPosition()
          const visibleStart = horizontal ? scrollPosition.scrollLeft : scrollPosition.scrollTop
          const visibleEnd = visibleStart + viewportSize
          const itemEnd = itemOffset + itemSize

          if (itemOffset < visibleStart) {
            // Item is above viewport
            targetOffset = itemOffset
          } else if (itemEnd > visibleEnd) {
            // Item is below viewport
            targetOffset = itemEnd - viewportSize
          } else {
            // Item is already visible, no scroll needed
            return
          }
          break
        }
      }

      // Clamp to valid range
      const maxScroll = Math.max(0, rangeCalculator.getTotalSize() + listStart() - viewportSize)
      targetOffset = Math.max(0, Math.min(targetOffset + additionalOffset, maxScroll))

      scrollRequests++
      scrollEngine.scrollTo(targetOffset, scrollOptions)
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

      const previousHeight = rangeCalculator.setItemHeight(index, size)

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
        config.itemCount = newOptions.itemCount
        rangeCalculator.setItemCount(newOptions.itemCount)

        if (newOptions.itemCount !== previousCount) {
          eventBus.emit({
            type: 'items-change',
            count: newOptions.itemCount,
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
  scrollRequestCounts.set(kernel, () => scrollRequests)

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
