import { IconApi, IconBook, IconComponents, IconLogout, IconServerCog, IconSettings, IconUser, type Icon } from "@tabler/icons-react"

/**
 * Icons that data files (src/data/*.json) may name, by Tabler name (https://tabler.io/icons).
 * To use another icon in a JSON file, import it here and add it under its Tabler name.
 */
export const icons = {
  api: IconApi,
  book: IconBook,
  components: IconComponents,
  logout: IconLogout,
  "server-cog": IconServerCog,
  settings: IconSettings,
  user: IconUser,
} satisfies Record<string, Icon>

export type IconName = keyof typeof icons

export const iconNames = Object.keys(icons) as [IconName, ...IconName[]]
