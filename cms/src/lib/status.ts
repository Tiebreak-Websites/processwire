import { cn } from "@/lib/utils"

/**
 * How a page's title looks in lists (page tree, collections, menus, blocks): unpublished is
 * crossed out (also on hover, over links' underline), hidden is muted. Badges say it in words.
 */
export const statusClass = (item: { published?: boolean; hidden?: boolean }) =>
  cn(item.published === false && "line-through hover:line-through", item.hidden && "text-muted-foreground")
