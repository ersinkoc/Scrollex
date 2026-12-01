import { useState, useRef, useCallback } from 'react'
import { List, LayoutGrid, CreditCard, Table, Infinity, ChevronRight, Loader2 } from 'lucide-react'
import { VirtualList, VirtualGrid, useVirtualList } from '@oxog/scrollex'
import { cn } from '../lib/utils'

// Every demo on this page renders with @oxog/scrollex itself.

// Static data
const basicItems = Array.from({ length: 1000 }, (_, i) => ({ id: i, text: `Item ${i + 1}` }))
const dynamicItems = Array.from({ length: 500 }, (_, i) => ({
  id: i,
  text: `Item ${i + 1}`,
  height: 40 + Math.floor(Math.random() * 80),
}))
const cardItems = Array.from({ length: 200 }, (_, i) => ({
  id: i,
  title: `Card ${i + 1}`,
  description: `Description for card ${i + 1}. Demonstrating a virtualized card grid.`,
  image: `https://picsum.photos/seed/${i}/300/150`,
}))
const tableItems = Array.from({ length: 5000 }, (_, i) => ({
  id: i,
  name: `User ${i + 1}`,
  email: `user${i + 1}@example.com`,
  status: ['Active', 'Inactive', 'Pending'][i % 3] as 'Active' | 'Inactive' | 'Pending',
  date: new Date(Date.now() - i * 86400000).toLocaleDateString(),
}))

function BasicListExample() {
  return (
    <VirtualList
      data={basicItems}
      itemHeight={56}
      height={400}
      ariaLabel="Basic list"
      className="rounded-xl bg-card/50 border border-border/50"
      renderItem={({ item, index, style }) => (
        <div
          style={style}
          className="flex items-center gap-4 px-4 border-b border-border/30 hover:bg-secondary/30 transition-colors"
        >
          <div className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center text-sm font-medium text-violet-400">
            {index + 1}
          </div>
          <span className="font-medium">{item.text}</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto" />
        </div>
      )}
    />
  )
}

function DynamicHeightsExample() {
  return (
    <VirtualList
      data={dynamicItems}
      itemHeight="auto"
      estimatedItemHeight={80}
      height={400}
      ariaLabel="List with measured row heights"
      className="rounded-xl bg-card/50 border border-border/50"
      renderItem={({ item, index, style, measureRef }) => (
        <div
          ref={measureRef}
          style={{ ...style, minHeight: item.height }}
          className="flex items-center gap-4 px-4 border-b border-border/30 hover:bg-secondary/30 transition-colors"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-sm font-medium text-emerald-400">
            {index + 1}
          </div>
          <div className="flex-1">
            <span className="font-medium">{item.text}</span>
            <span className="text-sm text-muted-foreground ml-2">({item.height}px)</span>
          </div>
        </div>
      )}
    />
  )
}

function CardsExample() {
  return (
    <VirtualGrid
      data={cardItems}
      columns="auto"
      minColumnWidth={280}
      itemHeight={164}
      gap={16}
      height={400}
      ariaLabel="Card grid"
      className="rounded-xl bg-card/50 border border-border/50"
      renderItem={({ item, style }) => (
        <div style={style}>
          <div className="h-full rounded-xl border border-border/50 bg-secondary/30 overflow-hidden flex hover:border-violet-500/30 transition-colors">
            <div
              className="w-28 h-full bg-cover bg-center shrink-0"
              style={{ backgroundImage: `url(${item.image})` }}
            />
            <div className="flex-1 p-4 min-w-0">
              <h4 className="font-semibold mb-2">{item.title}</h4>
              <p className="text-sm text-muted-foreground">{item.description}</p>
            </div>
          </div>
        </div>
      )}
    />
  )
}

const statusColors = {
  Active: 'bg-emerald-500/10 text-emerald-400',
  Inactive: 'bg-red-500/10 text-red-400',
  Pending: 'bg-amber-500/10 text-amber-400',
}

function TableExample() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { virtualItems, totalSize } = useVirtualList({
    count: tableItems.length,
    estimatedItemHeight: 48,
    containerRef,
  })

  return (
    <div className="rounded-xl border border-border/50 overflow-hidden">
      <div className="grid grid-cols-5 gap-4 px-4 py-3 bg-secondary/50 text-sm font-medium text-muted-foreground">
        <span>ID</span>
        <span>Name</span>
        <span>Email</span>
        <span>Status</span>
        <span>Date</span>
      </div>
      <div ref={containerRef} className="h-[350px] overflow-auto bg-card/50">
        <div style={{ height: totalSize, position: 'relative' }}>
          {virtualItems.map((vItem) => {
            const item = tableItems[vItem.index]
            return (
              <div
                key={vItem.key}
                style={{ position: 'absolute', top: vItem.start, height: vItem.size, width: '100%' }}
                className="grid grid-cols-5 gap-4 px-4 items-center text-sm border-b border-border/30 hover:bg-secondary/30 transition-colors"
              >
                <span className="text-muted-foreground">{item.id}</span>
                <span className="font-medium">{item.name}</span>
                <span className="text-muted-foreground truncate">{item.email}</span>
                <span>
                  <span className={cn('px-2 py-1 rounded-full text-xs font-medium', statusColors[item.status])}>
                    {item.status}
                  </span>
                </span>
                <span className="text-muted-foreground">{item.date}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

const PAGE_SIZE = 50
const MAX_ITEMS = 500

function InfiniteExample() {
  const [items, setItems] = useState(() => Array.from({ length: PAGE_SIZE }, (_, i) => i + 1))
  const [isLoading, setIsLoading] = useState(false)

  // Simulated network request: appends the next page after a short delay
  const loadMore = useCallback(async () => {
    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 600))
    setItems((prev) => [...prev, ...Array.from({ length: PAGE_SIZE }, (_, i) => prev.length + i + 1)])
    setIsLoading(false)
  }, [])

  return (
    <VirtualList
      data={items}
      itemHeight={56}
      height={400}
      onLoadMore={loadMore}
      hasMore={items.length < MAX_ITEMS}
      isLoading={isLoading}
      loadingIndicator={
        <div className="sticky bottom-0 flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground bg-card/90">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading more…
        </div>
      }
      ariaLabel="Infinitely loading list"
      className="rounded-xl bg-card/50 border border-border/50"
      renderItem={({ item, style }) => (
        <div
          style={style}
          className="flex items-center gap-4 px-4 border-b border-border/30 hover:bg-secondary/30 transition-colors"
        >
          <div className="w-8 h-8 rounded-lg bg-fuchsia-500/20 flex items-center justify-center text-sm font-medium text-fuchsia-400">
            {item}
          </div>
          <span className="font-medium">Item {item}</span>
          <span className="text-sm text-muted-foreground ml-auto">
            {items.length} of {MAX_ITEMS} loaded
          </span>
        </div>
      )}
    />
  )
}

const examples = [
  { id: 'basic', name: 'Basic List', icon: List, count: '1,000', component: BasicListExample },
  { id: 'dynamic', name: 'Dynamic Heights', icon: LayoutGrid, count: '500', component: DynamicHeightsExample },
  { id: 'cards', name: 'Card Layout', icon: CreditCard, count: '200', component: CardsExample },
  { id: 'table', name: 'Data Table', icon: Table, count: '5,000', component: TableExample },
  { id: 'infinite', name: 'Infinite Scroll', icon: Infinity, count: '500', component: InfiniteExample },
]

const descriptions = {
  basic: 'VirtualList with 1,000 items and a fixed itemHeight of 56px. Only the visible rows plus overscan are rendered.',
  dynamic: 'VirtualList with itemHeight="auto": each row is between 40 and 120px tall and is measured through measureRef after it renders.',
  cards: 'VirtualGrid with columns="auto": as many 280px-wide columns as fit, fixed 164px rows and a 16px gap.',
  table: 'useVirtualList driving a 5,000-row table body under a fixed header row.',
  infinite: 'VirtualList with onLoadMore, hasMore and isLoading: a new page of 50 items is requested near the end of the list, up to 500.',
}

export default function Examples() {
  const [activeExample, setActiveExample] = useState('basic')
  const ActiveComponent = examples.find((e) => e.id === activeExample)?.component || BasicListExample

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4">
            Live <span className="text-gradient">Examples</span>
          </h1>
          <p className="text-muted-foreground">
            Interactive demos showcasing different virtualization use cases
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {examples.map((example) => (
            <button
              key={example.id}
              onClick={() => setActiveExample(example.id)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                activeExample === example.id
                  ? 'bg-violet-500/20 text-violet-400 border border-violet-500/30'
                  : 'bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
            >
              <example.icon className="w-4 h-4" />
              {example.name}
              <span className="px-2 py-0.5 rounded-full bg-secondary text-xs">{example.count}</span>
            </button>
          ))}
        </div>

        {/* Demo */}
        <div className="rounded-2xl border border-border/50 overflow-hidden shadow-2xl shadow-violet-500/5">
          {/* Browser Frame */}
          <div className="flex items-center gap-3 px-4 py-3 bg-card border-b border-border/50">
            <div className="flex gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <div className="w-3 h-3 rounded-full bg-green-500" />
            </div>
            <div className="flex-1 flex items-center justify-center">
              <div className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-secondary text-sm text-muted-foreground">
                <div className="w-3 h-3 rounded-full bg-emerald-500" />
                scrollex.oxog.dev/examples/{activeExample}
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="p-4 bg-background/50">
            <ActiveComponent />
          </div>
        </div>

        {/* Info */}
        <div className="mt-8 p-6 rounded-xl glass-card">
          <h3 className="font-semibold mb-2">About this example</h3>
          <p className="text-sm text-muted-foreground">
            {descriptions[activeExample as keyof typeof descriptions]}
          </p>
        </div>
      </div>
    </div>
  )
}
