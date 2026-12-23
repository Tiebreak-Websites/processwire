import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"

/** A submission or contact that isn't there: deleted since, when an old notification email links to it */
export function InboxNotFound({ noun }: { noun: "submission" | "contact" }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>This {noun} isn't in the inbox</EmptyTitle>
        <EmptyDescription>It was deleted, or it belongs to another website.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
