import { Badge } from "@/components/ui/badge"

/** How many things a tab holds, after its name in a TabsTrigger. Darker than the tab bar, which has the badge's own gray */
export function TabCount({ count }: { count: number }) {
  return (
    <Badge variant="secondary" className="bg-foreground/10 min-w-5 px-1.5 text-xs tabular-nums">
      {count}
    </Badge>
  )
}
