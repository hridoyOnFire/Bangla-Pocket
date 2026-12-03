/** Bangladesh mobile numbers only: 01XXXXXXXXX, 8801XXXXXXXXX or +8801XXXXXXXXX. */
export function normalizeBdPhone(input: string): string | undefined {
  let digits = input.replace(/[\s\-().]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  if (digits.startsWith('880')) digits = digits.slice(3)
  else if (digits.startsWith('0')) digits = digits.slice(1)
  if (!/^1[3-9]\d{8}$/.test(digits)) return undefined
  return `+880 ${digits.slice(0, 4)}-${digits.slice(4)}`
}
