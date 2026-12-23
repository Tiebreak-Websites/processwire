import { useState, type KeyboardEvent, type PointerEvent } from "react"

import { cn } from "@/lib/utils"

// Charts for dashboards, in plain HTML and one color (the accent). Text stays in the text colors

const number = new Intl.NumberFormat()

export type Column = {
  key: string
  /** On the axis, short: "12 Dec" */
  tick: string
  /** In the tooltip and the table: "Saturday, 12 December" */
  label: string
  value: number
}

/** The axis: whole numbers from 0 in at most four steps, its top at or above the highest value */
function axis(max: number): number[] {
  let step = 1
  for (let power = 1; step * 4 < max; power *= 10) step = [1, 2, 5, 10].map((n) => n * power).find((n) => n * 4 >= max) ?? step
  const count = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}

/**
 * Counts over time as columns: hover, tap or the arrow keys show a column's value.
 * `label` says what it shows ("Submissions per day"), `unit` what is counted, for a number. `size` `sm`: lower, for a widget.
 */
export function ColumnChart({
  columns,
  label,
  unit,
  size = "default",
}: {
  columns: Column[]
  label: string
  unit: (n: number) => string
  size?: "default" | "sm"
}) {
  const height = size === "sm" ? "h-28" : "h-52"
  const [active, setActive] = useState<number | null>(null)
  const ticks = axis(Math.max(0, ...columns.map((c) => c.value)))
  const top = ticks[ticks.length - 1]
  const count = columns.length
  // About six dates on the axis, counted back from the latest one
  const every = Math.ceil(count / 7)
  const current = active === null ? undefined : columns[active]

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    setActive(Math.min(count - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * count))))
  }

  function onKeyDown(event: KeyboardEvent) {
    const from = active ?? count - 1
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: count - 1 }[event.key]
    if (event.key === "Escape") setActive(null)
    if (next === undefined) return
    event.preventDefault()
    setActive(Math.min(count - 1, Math.max(0, next)))
  }

  return (
    <div className="flex min-w-0 gap-2 text-xs">
      <div className={cn("text-muted-foreground relative shrink-0 text-right tabular-nums", height)} aria-hidden="true">
        {/* As wide as the widest number */}
        <span className="invisible">{number.format(top)}</span>
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(tick / top) * 100}%` }}>
            {number.format(tick)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div
          role="img"
          tabIndex={0}
          aria-label={`${label}. Use the arrow keys to read the values.`}
          className={cn("focus-visible:ring-ring/50 relative rounded-sm outline-none focus-visible:ring-3", height)}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onFocus={(event) => event.currentTarget.matches(":focus-visible") && setActive((i) => i ?? count - 1)}
          onBlur={() => setActive(null)}
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              className={cn("absolute inset-x-0 border-t", tick === 0 && "border-foreground/20")}
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {columns.map((column, i) => (
              <div key={column.key} className={cn("flex min-w-0 flex-1 items-end justify-center px-px", i === active && "bg-foreground/5")}>
                <div
                  className={cn("bg-primary w-full max-w-6 rounded-t-sm", active !== null && i !== active && "opacity-50")}
                  style={{ height: `${(column.value / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
          {current && active !== null && (
            <div
              className="bg-popover text-popover-foreground pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border px-2.5 py-1.5 text-center whitespace-nowrap shadow-md"
              style={{
                left: `clamp(5rem, ${((active + 0.5) / count) * 100}%, 100% - 5rem)`,
                bottom: "auto",
                top: `max(2.75rem, ${100 - (current.value / top) * 100}% - 0.5rem)`,
              }}
            >
              <div className="text-sm font-semibold">{unit(current.value)}</div>
              <div className="text-muted-foreground">{current.label}</div>
            </div>
          )}
        </div>
        <div className="text-muted-foreground relative mt-2 h-4" aria-hidden="true">
          {columns.map(
            (column, i) =>
              (count - 1 - i) % every === 0 && (
                <span key={column.key} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / count) * 100}%` }}>
                  {column.tick}
                </span>
              ),
          )}
        </div>
        <span className="sr-only" aria-live="polite">
          {current && `${current.label}: ${unit(current.value)}`}
        </span>
        <div className="sr-only">
          <table>
            <caption>{label}</caption>
            <tbody>
              {columns.map((column) => (
                <tr key={column.key}>
                  <th scope="row">{column.label}</th>
                  <td>{column.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
