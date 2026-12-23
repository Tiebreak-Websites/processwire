const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

/** ISO 8601 string from Core → local date and time, e.g. "2 Dec 2026, 10:43" */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** ISO 8601 string from Core → local date, e.g. "2 Dec 2026" */
export const formatDate = (iso: string) => date.format(new Date(iso))

const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" })
const day = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" })
const dayAndYear = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })

/** ISO 8601 string from Core → local time, e.g. "10:43" */
export const formatTime = (iso: string) => time.format(new Date(iso))

/** ISO 8601 string from Core → its local day: "Today", "Yesterday", "Monday, 14 December", with the year when it isn't this one */
export const formatDay = (iso: string) => {
  const value = new Date(iso)
  const now = new Date()
  const isDay = (daysAgo: number) => value.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).toDateString()
  if (isDay(0)) return "Today"
  if (isDay(1)) return "Yesterday"
  return (value.getFullYear() === now.getFullYear() ? day : dayAndYear).format(value)
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })

/** ISO 8601 string from Core → how long ago, e.g. "5 minutes ago", "yesterday", "3 weeks ago" */
export const formatAgo = (iso: string) => {
  const seconds = Math.min(0, (new Date(iso).getTime() - Date.now()) / 1000)
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
  ] as const
  const [unit, size] = units.find(([, length]) => -seconds >= length) ?? (["minute", 60] as const)
  return relative.format(Math.trunc(seconds / size), unit)
}

const bytes = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

/** A size in bytes, e.g. "7.8 kB", "12 MB" */
export const formatBytes = (size: number) => {
  const units = ["B", "kB", "MB", "GB"]
  let value = size
  let unit = 0
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit++
  }
  return `${bytes.format(value)} ${units[unit]}`
}

/** "1 page", "12 pages"; `many` when it isn't the word with an s */
export const formatCount = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
