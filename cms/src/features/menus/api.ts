/** Fields shown in the menu tree (menu_item template: link_page, link_url, new_tab) */
export const MENU_ITEM_FIELDS = "link_page,link_url,new_tab,default_inactive"

type Obj = Record<string, unknown>

/** Whether the item links to a page of the website, another address, or nothing (a submenu label) */
export function linkType(fields: Obj | undefined): "page" | "url" | null {
  const page = fields?.link_page as Obj | null | undefined
  if (page && typeof page.id === "number") return "page"
  return typeof fields?.link_url === "string" && fields.link_url ? "url" : null
}

/** Where a menu item links: the page's title, the address, or "" */
export function linkLabel(fields: Obj | undefined): string {
  const page = fields?.link_page as Obj | null | undefined
  if (page && typeof page.title === "string") return page.title
  return typeof fields?.link_url === "string" ? fields.link_url : ""
}
