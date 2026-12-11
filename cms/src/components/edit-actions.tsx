import { createContext, use } from "react"

/**
 * Where an edit screen's form actions go when it has a sidebar (EditLayout): an element at the
 * top of the sidebar that PageEditor renders its Discard / Save card into (large screens; on
 * small ones the sidebar is below the form, so the bottom action bar stays).
 */
export const EditActionsContext = createContext<HTMLElement | null>(null)

/** The sidebar's actions element, or null outside an EditLayout */
export const useEditActionsTarget = () => use(EditActionsContext)
