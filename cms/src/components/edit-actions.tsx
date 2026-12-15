import { createContext, use } from "react"

/**
 * Where an edit screen's form actions also go when it has a sidebar (EditLayout): an element
 * at the bottom of the sidebar that PageEditor renders Save and Discard into, one above the
 * other.
 */
export const EditActionsContext = createContext<HTMLElement | null>(null)

/** The sidebar's actions element, or null outside an EditLayout */
export const useEditActionsTarget = () => use(EditActionsContext)
