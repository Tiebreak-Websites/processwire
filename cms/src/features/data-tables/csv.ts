/**
 * CSV for data tables: reading files to import (RFC 4180: quoted cells with separators, quotes
 * and line breaks; comma, semicolon or tab, detected) and writing exports. Also the download
 * of a text file.
 */

/** The separator of a CSV text: the one of , ; tab found most often in its first line (outside quotes) */
export function detectSeparator(text: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 }
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === "\n" || char === "\r")) break
    else if (!quoted && char in counts) counts[char]++
  }
  const [best, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  return count > 0 ? best : ","
}

/** Rows of cells of a CSV text; a byte order mark and empty last lines are dropped */
export function parseCsv(input: string, separator = detectSeparator(input)): string[][] {
  const text = input.replace(/^\uFEFF/, "")
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === "") quoted = true
    else if (char === separator) {
      row.push(cell)
      cell = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += char
  }
  if (cell !== "" || row.length) {
    row.push(cell)
    rows.push(row)
  }
  while (rows.length && rows[rows.length - 1].every((c) => c.trim() === "")) rows.pop()
  return rows
}

/** A CSV text of rows of cells: cells with a separator, quote or line break are quoted */
export function toCsv(rows: string[][], separator = ","): string {
  const quote = (cell: string) => (/[",;\t\r\n]/.test(cell) || cell !== cell.trim() ? `"${cell.replace(/"/g, '""')}"` : cell)
  return rows.map((row) => row.map(quote).join(separator)).join("\r\n") + "\r\n"
}

/** Let the browser download a text as a file */
export function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
