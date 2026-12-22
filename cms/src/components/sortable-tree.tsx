import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { CaretRightIcon, DotsSixVerticalIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"

/**
 * A tree of pages (or any items with a parent) that can be rearranged by drag and drop:
 * drag a row by its handle up or down to reorder it, and left or right to change its level
 * (right: into the item above, left: out of its parent). Following Modern Web Guidance:
 *
 * - Drag only by the handle (pointer capture, one pointer, primary button); the rest of the
 *   row keeps its links and text selection.
 * - The row is lifted (narrower, its children folded into it) and follows the pointer; the other rows
 *   make room for a dashed placeholder where it will land, at the level it will have, and the
 *   new parent is highlighted. Nothing is saved until release.
 * - Escape cancels. The page scrolls when dragging near the top or bottom of the window.
 * - Keyboard and screen reader users get the same moves as menu actions (`ctx.move`: up,
 *   down, into the previous item, out of the parent), announced in a live region.
 *
 * With `expanded`, items with children are collapsed unless their id is in it (`ctx.toggle`,
 * `ctx.childCount`). An item dropped into a collapsed one goes last and opens it; holding the
 * row there while dragging opens it too, to choose the place.
 *
 * The component computes the new order and calls `onMove(item, parentId, position, items)`
 * with the reordered list, so the caller can show it right away (optimistic) and save it
 * (JsonApi `PATCH { parent, position }`).
 */

export type TreeItem = { id: number; parentId: number; sort: number; title: string }

export type MoveActions = {
  up?: () => void
  down?: () => void
  /** Into the previous sibling, as its last child */
  indent?: () => void
  /** Out of the parent, right after it */
  outdent?: () => void
}

export type TreeRowContext = {
  depth: number
  /** The drag handle; put it first in the row */
  handle: ReactNode
  /** Expand / collapse button (an equal space for items without children); null when the tree
   * isn't collapsible or has one level */
  toggle: ReactNode
  move: MoveActions
  /** Direct children */
  childCount: number
}

/** Where the dragged row would land: `index` among the other rows, `top` of the placeholder */
type Drop = { index: number; top: number; height: number; depth: number; parentId: number; position: number }

const EDGE = 64 // px from the window edge where auto-scroll starts
const INDENT = 28 // px per level
const EXPAND_DELAY = 700 // ms over a collapsed item before it opens

export function SortableTree<T extends TreeItem>({
  items: givenItems,
  rootId,
  label,
  canNest,
  canSort = true,
  onMove,
  renderRow,
  empty,
  range,
  bordered = true,
  expanded,
  onExpandedChange,
}: {
  items: T[]
  rootId: number
  /** Accessible name of the list ("Pages") */
  label: string
  /** Whether items may be dropped into this item */
  canNest: (item: T) => boolean
  /** False hides the handles and move actions (no sort access) */
  canSort?: boolean
  onMove: (item: T, parentId: number, position: number, next: T[]) => void
  renderRow: (item: T, ctx: TreeRowContext) => ReactNode
  empty?: ReactNode
  /** Draw only these rows of the tree order. Drag still uses the whole tree. */
  range?: { start: number; end: number }
  /** False when a parent draws the border (a footer under the list) */
  bordered?: boolean
  /** Ids of the items whose children show. Leave out for a tree that is always expanded. */
  expanded?: ReadonlySet<number>
  onExpandedChange?: (expanded: Set<number>) => void
}) {
  const listRef = useRef<HTMLOListElement>(null)
  const rowRefs = useRef(new Map<number, HTMLLIElement>())
  const [dragging, setDragging] = useState<number | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const drag = useRef<{
    id: number
    pointerId: number
    startX: number
    /** Pointer to the row's top edge */
    grabY: number
    depth: number
    lastX: number
    lastY: number
    frame: number
  } | null>(null)
  const dropRef = useRef<Drop | null>(null)
  /** The dropped row's place on screen, to slide it from there into its new one */
  const settle = useRef<{ id: number; top: number; margin: number } | null>(null)

  // A move shows in the same render as the drop, until the caller's new list arrives
  const [moved, setMoved] = useState<{ from: T[]; next: T[] } | null>(null)
  const items = moved?.from === givenItems ? moved.next : givenItems

  // Children per parent, in order
  const children = useMemo(() => {
    const map = new Map<number, T[]>()
    for (const item of items) {
      const list = map.get(item.parentId) ?? []
      list.push(item)
      map.set(item.parentId, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.sort - b.sort || a.id - b.id)
    return map
  }, [items])

  // Rows in display order with depth
  const rows = useMemo(() => {
    const out: { item: T; depth: number }[] = []
    const walk = (parent: number, depth: number) => {
      for (const item of children.get(parent) ?? []) {
        out.push({ item, depth })
        // A dragged row takes its children along, folded
        if (item.id !== dragging && (!expanded || expanded.has(item.id))) walk(item.id, depth + 1)
      }
    }
    walk(rootId, 0)
    return out
  }, [children, rootId, expanded, dragging])
  const shown = useMemo(() => (range ? rows.slice(range.start, range.end) : rows), [rows, range])

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])

  const isCollapsed = useCallback(
    (id: number) => id !== rootId && !!expanded && !expanded.has(id) && !!children.get(id)?.length,
    [expanded, children, rootId],
  )
  const expand = useCallback(
    (id: number) => {
      if (expanded && !expanded.has(id)) onExpandedChange?.(new Set(expanded).add(id))
    },
    [expanded, onExpandedChange],
  )
  const toggle = (id: number) => {
    const next = new Set(expanded)
    if (!next.delete(id)) next.add(id)
    onExpandedChange?.(next)
  }

  const announce = (text: string) => {
    setAnnouncement("")
    setTimeout(() => setAnnouncement(text), 150)
  }

  /** Apply a move: the new list with parent and sort values renumbered */
  const commit = useCallback(
    (item: T, parentId: number, position: number) => {
      const siblings = (children.get(parentId) ?? []).filter((s) => s.id !== item.id)
      const clamped = Math.max(0, Math.min(siblings.length, position))
      if (item.parentId === parentId && (children.get(parentId) ?? []).indexOf(item) === clamped) return
      siblings.splice(clamped, 0, item)
      const sorts = new Map(siblings.map((s, i) => [s.id, i]))
      const next = items
        .map((i) => (i.id === item.id ? { ...i, parentId, sort: clamped } : sorts.has(i.id) ? { ...i, sort: sorts.get(i.id)! } : i))
        .sort((a, b) => a.sort - b.sort)
      const parent = byId.get(parentId)
      announce(`${item.title} moved to position ${clamped + 1}${parent ? ` in ${parent.title}` : ""}.`)
      if (parent) expand(parentId)
      setMoved({ from: givenItems, next })
      onMove(item, parentId, clamped, next)
    },
    [children, items, givenItems, byId, onMove, expand],
  )

  /**
   * Drop spot for the lifted row, from row layout (not event targets): its top edge gives the
   * place between the other rows, how far it was dragged sideways its level there.
   */
  const findDrop = useCallback(
    (top: number, dx: number): Drop | null => {
      const state = drag.current
      const dragged = state && byId.get(state.id)
      const el = state && rowRefs.current.get(state.id)
      if (!state || !dragged || !el) return null
      const height = el.offsetHeight
      const others = shown.filter((r) => r.item.id !== state.id)

      // Tops of the other rows as if the dragged one weren't there
      let index = 0
      let slot = 0
      for (const { item } of others) {
        const row = rowRefs.current.get(item.id)
        if (!row) return null
        const rowTop = row.offsetTop - (row.offsetTop > el.offsetTop ? height : 0)
        if (top <= rowTop + row.offsetHeight / 2) break
        index++
        slot = rowTop + row.offsetHeight
      }

      // The row above and its parents: the possible levels, down to that of the row below
      const above = others[index - 1]
      const chain: T[] = []
      for (let item: T | undefined = above?.item; item; item = byId.get(item.parentId)) chain.unshift(item)
      const minDepth = others[index]?.depth ?? 0
      const wanted = state.depth + Math.round(dx / INDENT)
      let depth: number | null = null
      for (let d = minDepth; d <= chain.length; d++) {
        const parent = chain[d - 1]
        if (parent && parent.id !== dragged.parentId && !canNest(parent)) continue
        if (depth === null || Math.abs(d - wanted) < Math.abs(depth - wanted)) depth = d
      }
      if (depth === null) return dropRef.current

      const parentId = depth === 0 ? rootId : chain[depth - 1].id
      const siblings = (children.get(parentId) ?? []).filter((s) => s.id !== dragged.id)
      // Right after the sibling above; first in a parent just above, or last when that's collapsed
      const position = chain[depth] ? siblings.indexOf(chain[depth]) + 1 : isCollapsed(parentId) ? siblings.length : 0
      return { index, top: slot, height, depth, parentId, position }
    },
    [byId, children, shown, rootId, canNest, isCollapsed],
  )

  const update = useCallback(
    (clientX: number, clientY: number) => {
      const state = drag.current
      const list = listRef.current
      if (!state || !list) return
      const el = rowRefs.current.get(state.id)
      if (!el) return
      state.lastX = clientX
      state.lastY = clientY
      const listTop = list.getBoundingClientRect().top + list.clientTop
      const top = Math.max(0, Math.min(list.clientHeight - el.offsetHeight, clientY - state.grabY - listTop))
      const dx = clientX - state.startX
      const next = findDrop(top, dx)
      // Follows the pointer sideways up to one level past the row's place, as far as there are levels
      const start = state.depth * INDENT
      const limit = next && next.depth * INDENT
      const margin = limit === null ? start : Math.max(0, Math.min(limit + INDENT / 2, Math.max(limit - INDENT / 2, start + dx)))
      el.style.translate = `0 ${top - el.offsetTop}px`
      el.style.marginInlineStart = `${margin}px`
      const last = dropRef.current
      if (last && next && (Object.keys(next) as (keyof Drop)[]).every((key) => last[key] === next[key])) return
      dropRef.current = next
      setDrop(next)
    },
    [findDrop],
  )

  // The first position, and again when rows open or change under the lifted row
  useLayoutEffect(() => {
    if (dragging !== null && drag.current) update(drag.current.lastX, drag.current.lastY)
  }, [dragging, update])

  // Hold over a collapsed item to open it
  const waiting = dragging !== null && drop && isCollapsed(drop.parentId) ? drop.parentId : null
  useEffect(() => {
    if (waiting === null) return
    const timer = setTimeout(() => expand(waiting), EXPAND_DELAY)
    return () => clearTimeout(timer)
  }, [waiting, expand])

  // Slide the released row into its place
  useLayoutEffect(() => {
    const from = settle.current
    if (!from || dragging !== null) return
    settle.current = null
    const el = rowRefs.current.get(from.id)
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const y = from.top - el.getBoundingClientRect().top
    const x = from.margin - (parseFloat(getComputedStyle(el).paddingInlineStart) || 0)
    el.animate(
      [
        { translate: `${x}px ${y}px`, zIndex: 10 },
        { translate: "0 0", zIndex: 10 },
      ],
      { duration: 150, easing: "ease-out" },
    )
  })

  const end = useCallback(
    (save: boolean) => {
      const state = drag.current
      if (!state) return
      cancelAnimationFrame(state.frame)
      const el = rowRefs.current.get(state.id)
      if (el) {
        settle.current = { id: state.id, top: el.getBoundingClientRect().top, margin: parseFloat(el.style.marginInlineStart) || 0 }
        el.style.translate = ""
        el.style.marginInlineStart = ""
      }
      document.documentElement.classList.remove("cursor-grabbing")
      const target = dropRef.current
      drag.current = null
      dropRef.current = null
      setDragging(null)
      setDrop(null)
      if (save && target) commit(byId.get(state.id)!, target.parentId, target.position)
      else if (!save) announce("Move cancelled.")
    },
    [byId, commit],
  )

  // Pointer and key listeners while dragging
  useEffect(() => {
    if (dragging === null) return
    const onMove = (event: PointerEvent) => {
      if (event.pointerId === drag.current?.pointerId) update(event.clientX, event.clientY)
    }
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === drag.current?.pointerId) end(event.type === "pointerup")
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        end(false)
      }
    }
    // Scroll the window near its edges, faster the deeper the pointer is in the edge zone
    let last = performance.now()
    const tick = (now: number) => {
      const state = drag.current
      if (!state) return
      const dt = Math.min(50, now - last)
      last = now
      const y = state.lastY
      const speed = y < EDGE ? -(EDGE - y) : y > window.innerHeight - EDGE ? y - (window.innerHeight - EDGE) : 0
      if (speed) {
        window.scrollBy(0, (Math.max(-EDGE, Math.min(EDGE, speed)) * dt) / 40)
        update(state.lastX, y)
      }
      state.frame = requestAnimationFrame(tick)
    }
    if (drag.current) drag.current.frame = requestAnimationFrame(tick)
    document.addEventListener("pointermove", onMove)
    document.addEventListener("pointerup", onUp)
    document.addEventListener("pointercancel", onUp)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerup", onUp)
      document.removeEventListener("pointercancel", onUp)
      document.removeEventListener("keydown", onKey)
    }
  }, [dragging, update, end])

  function start(event: ReactPointerEvent<HTMLButtonElement>, item: T, depth: number) {
    if (event.button !== 0 || drag.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const row = rowRefs.current.get(item.id)!
    drag.current = {
      id: item.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      grabY: event.clientY - row.getBoundingClientRect().top,
      depth,
      lastX: event.clientX,
      lastY: event.clientY,
      frame: 0,
    }
    document.documentElement.classList.add("cursor-grabbing")
    setDragging(item.id)
  }

  function moveActions(item: T): MoveActions {
    if (!canSort) return {}
    const siblings = children.get(item.parentId) ?? []
    const index = siblings.indexOf(item)
    const prev = siblings[index - 1]
    const parent = byId.get(item.parentId)
    return {
      up: index > 0 ? () => commit(item, item.parentId, index - 1) : undefined,
      down: index < siblings.length - 1 ? () => commit(item, item.parentId, index + 1) : undefined,
      indent: prev && canNest(prev) ? () => commit(item, prev.id, (children.get(prev.id) ?? []).length) : undefined,
      outdent: parent ? () => commit(item, parent.parentId, (children.get(parent.parentId) ?? []).indexOf(parent) + 1) : undefined,
    }
  }

  if (!rows.length) return <>{empty}</>
  const nested = items.some((item) => item.parentId !== rootId)
  const draggedIndex = shown.findIndex((r) => r.item.id === dragging)
  const dropParent = drop && byId.get(drop.parentId)

  return (
    <>
      <ol ref={listRef} aria-label={label} className={cn("bg-card relative", bordered && "overflow-hidden rounded-lg border")}>
        {drop && (
          <li
            aria-hidden="true"
            className="border-primary bg-primary/10 text-muted-foreground pointer-events-none absolute end-1 flex items-center justify-end truncate rounded-md border border-dashed px-3 text-xs"
            style={{ top: drop.top + 2, height: drop.height - 4, insetInlineStart: drop.depth * INDENT + 4 }}
          >
            {dropParent && `In ${dropParent.title}`}
          </li>
        )}
        {shown.map(({ item, depth }, i) => {
          const isDragging = dragging === item.id
          const isTarget = drop?.parentId === item.id
          const childCount = children.get(item.id)?.length ?? 0
          // Make room for the placeholder: rows between the old and the new place shift by its height
          const shift =
            !drop || draggedIndex < 0 || isDragging
              ? 0
              : i < draggedIndex
                ? i >= drop.index
                  ? drop.height
                  : 0
                : i - 1 < drop.index
                  ? -drop.height
                  : 0
          const open = !!expanded?.has(item.id)
          const toggleButton =
            !expanded || !nested ? null : childCount ? (
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${open ? "Collapse" : "Expand"} ${item.title}`}
                onClick={() => toggle(item.id)}
                className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 flex size-6 shrink-0 items-center justify-center rounded focus-visible:ring-3 focus-visible:outline-none"
              >
                <CaretRightIcon
                  className={cn("size-4 transition-transform duration-150 ease-out motion-reduce:transition-none", open && "rotate-90")}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <span className="size-6 shrink-0" aria-hidden="true" />
            )
          const handle = canSort ? (
            <button
              type="button"
              aria-label={`Drag ${item.title} to move it`}
              title="Drag to move"
              onPointerDown={(event) => start(event, item, depth)}
              className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded select-none focus-visible:ring-3 focus-visible:outline-none"
            >
              <DotsSixVerticalIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null
          return (
            <li
              key={item.id}
              ref={(el) => {
                if (el) rowRefs.current.set(item.id, el)
                else rowRefs.current.delete(item.id)
              }}
              aria-level={depth + 1}
              className={cn(
                "bg-card relative border-b last:border-b-0",
                dragging !== null && !isDragging && "transition-[translate] duration-150 ease-out motion-reduce:transition-none",
                isDragging && "ring-border pointer-events-none z-10 me-[35%] rounded-md border-b-transparent shadow-lg ring-1",
                isTarget && "bg-accent",
              )}
              style={{
                paddingInlineStart: isDragging ? 0 : depth * INDENT,
                // translate of the dragged row is set while it moves (update)
                ...(!isDragging && { translate: shift ? `0 ${shift}px` : undefined }),
              }}
            >
              {renderRow(item, { depth, handle, move: moveActions(item), toggle: toggleButton, childCount })}
            </li>
          )
        })}
      </ol>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  )
}
