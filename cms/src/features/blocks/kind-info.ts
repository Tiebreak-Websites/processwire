import {
  IconAlignLeft,
  IconBoxMultiple,
  IconCalendar,
  IconDecimal,
  IconFileSymlink,
  IconLayoutNavbar,
  IconLetterT,
  IconLink,
  IconListDetails,
  IconMail,
  IconNumber123,
  IconPaperclip,
  IconPhoto,
  IconSquareCheck,
  IconStack2,
  IconTextSize,
  IconToggleRight,
  type Icon,
} from "@tabler/icons-react"

import type { BlockKind } from "@/lib/blocks"

/** Icon and one-line description of each field kind */
export const KIND_INFO: Record<BlockKind, { icon: Icon; description: string }> = {
  text: { icon: IconLetterT, description: "One line of text" },
  textarea: { icon: IconAlignLeft, description: "Several lines of plain text" },
  richtext: { icon: IconTextSize, description: "Formatted text with links and lists" },
  integer: { icon: IconNumber123, description: "A whole number" },
  decimal: { icon: IconDecimal, description: "A number with decimals" },
  checkbox: { icon: IconSquareCheck, description: "Yes or no, as a checkbox" },
  toggle: { icon: IconToggleRight, description: "Yes or no, as a switch" },
  options: { icon: IconListDetails, description: "One or more of a fixed list" },
  datetime: { icon: IconCalendar, description: "A date" },
  email: { icon: IconMail, description: "An email address" },
  url: { icon: IconLink, description: "A web address" },
  page: { icon: IconFileSymlink, description: "A page or collection of the website" },
  image: { icon: IconPhoto, description: "One or several images" },
  file: { icon: IconPaperclip, description: "One or several files" },
  repeater: { icon: IconStack2, description: "A list of items with their own fields" },
  group: { icon: IconBoxMultiple, description: "A field group from ProcessWire" },
  tab: { icon: IconLayoutNavbar, description: "Puts the fields after it on a tab" },
}
