/** Stops spreadsheet apps from running a user-supplied note or name as a formula. */
function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

function escape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** `textColumns` are free-text columns that get formula protection; numbers stay untouched. */
export function toCsv(header: string[], rows: string[][], textColumns: number[]): string {
  const lines = [header, ...rows].map((row, r) =>
    row.map((cell, c) => escape(r > 0 && textColumns.includes(c) ? safeText(cell) : cell)).join(','),
  )
  return lines.join('\r\n')
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
