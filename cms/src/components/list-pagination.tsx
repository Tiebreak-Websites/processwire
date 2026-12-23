import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination"

/** Page numbers to show, with null where an ellipsis goes. `current` is 0-based. */
function pageNumbers(current: number, count: number): (number | null)[] {
  const pages = [...new Set([0, current - 1, current, current + 1, count - 1])].filter((n) => n >= 0 && n < count).sort((a, b) => a - b)
  return pages.flatMap((n, i) => {
    const gap = i > 0 ? n - pages[i - 1] - 1 : 0
    return gap === 0 ? [n] : gap === 1 ? [n - 1, n] : [null, n]
  })
}

/** Previous, page numbers and Next, on the left of a list's card footer. `page` is 1-based. */
export function ListPagination({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (page: number) => void }) {
  const current = page - 1
  return (
    <Pagination className="mx-0 w-auto">
      <PaginationContent>
        <PaginationItem>
          <Button type="button" variant="ghost" size="sm" disabled={current === 0} onClick={() => onPage(page - 1)}>
            <CaretLeftIcon data-icon="inline-start" />
            Previous
          </Button>
        </PaginationItem>
        {pageNumbers(current, pageCount).map((n, i) =>
          n === null ? (
            <PaginationItem key={`gap-${i}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={n}>
              <Button
                type="button"
                variant={n === current ? "outline" : "ghost"}
                size="icon-sm"
                className="tabular-nums"
                aria-label={`Page ${n + 1}`}
                aria-current={n === current ? "page" : undefined}
                onClick={() => n !== current && onPage(n + 1)}
              >
                {n + 1}
              </Button>
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          <Button type="button" variant="ghost" size="sm" disabled={current >= pageCount - 1} onClick={() => onPage(page + 1)}>
            Next
            <CaretRightIcon data-icon="inline-end" />
          </Button>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}
