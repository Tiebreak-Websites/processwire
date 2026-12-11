const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

/** ISO 8601 string from Core → local date and time, e.g. "2 Dec 2026, 10:43" */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** ISO 8601 string from Core → local date, e.g. "2 Dec 2026" */
export const formatDate = (iso: string) => date.format(new Date(iso))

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
