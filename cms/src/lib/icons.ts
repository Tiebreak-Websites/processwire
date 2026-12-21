import {
  BookIcon,
  BracketsCurlyIcon,
  RocketLaunchIcon,
  GearIcon,
  HardDrivesIcon,
  PuzzlePieceIcon,
  SignOutIcon,
  UserIcon,
  type Icon,
} from "@phosphor-icons/react"

/**
 * Icons that data files (src/data/*.json) may name, by short kebab-case name (the names in use
 * came from Tabler: keep them, data files refer to them). To use another icon in a JSON file,
 * import its Phosphor icon (https://phosphoricons.com) here and add it under a name.
 */
export const icons = {
  api: BracketsCurlyIcon,
  book: BookIcon,
  components: PuzzlePieceIcon,
  logout: SignOutIcon,
  rocket: RocketLaunchIcon,
  "server-cog": HardDrivesIcon,
  settings: GearIcon,
  user: UserIcon,
} satisfies Record<string, Icon>

export type IconName = keyof typeof icons

export const iconNames = Object.keys(icons) as [IconName, ...IconName[]]
