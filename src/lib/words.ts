const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
]
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion']

function below1000(n: number): string {
  const parts: string[] = []
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} hundred`)
    n %= 100
  }
  if (n >= 20) {
    const t = TENS[Math.floor(n / 10)]
    parts.push(n % 10 ? `${t}-${ONES[n % 10]}` : t)
  } else if (n > 0) {
    parts.push(ONES[n])
  }
  return parts.join(' ')
}

/** 1234 -> "one thousand two hundred thirty-four". Whole numbers from 0 up to 999 trillion. */
export function numberToWords(n: number): string {
  if (!Number.isFinite(n) || n < 0) return ''
  n = Math.floor(n)
  if (n === 0) return 'zero'
  const groups: string[] = []
  let scale = 0
  while (n > 0 && scale < SCALES.length) {
    const chunk = n % 1000
    if (chunk) groups.unshift(`${below1000(chunk)}${SCALES[scale] ? ' ' + SCALES[scale] : ''}`)
    n = Math.floor(n / 1000)
    scale++
  }
  return groups.join(' ')
}

interface CurrencyNames {
  major: [string, string]
  minor: [string, string]
}

const NAMES: Record<string, CurrencyNames> = {
  PKR: { major: ['rupee', 'rupees'], minor: ['paisa', 'paisas'] },
  INR: { major: ['rupee', 'rupees'], minor: ['paisa', 'paise'] },
  USD: { major: ['dollar', 'dollars'], minor: ['cent', 'cents'] },
  CAD: { major: ['dollar', 'dollars'], minor: ['cent', 'cents'] },
  AUD: { major: ['dollar', 'dollars'], minor: ['cent', 'cents'] },
  EUR: { major: ['euro', 'euros'], minor: ['cent', 'cents'] },
  GBP: { major: ['pound', 'pounds'], minor: ['penny', 'pence'] },
  AED: { major: ['dirham', 'dirhams'], minor: ['fils', 'fils'] },
  SAR: { major: ['riyal', 'riyals'], minor: ['halala', 'halalas'] },
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** 125050 cents of USD -> "One thousand two hundred fifty dollars and fifty cents only". */
export function amountInWords(totalCents: number, currency: string): string {
  const cents = Math.max(0, Math.round(totalCents))
  const major = Math.floor(cents / 100)
  const minor = cents % 100
  const names = NAMES[currency]
  const unit = (n: number, pair?: [string, string], fallback = currency) => (pair ? pair[n === 1 ? 0 : 1] : fallback)

  let text = `${numberToWords(major)} ${unit(major, names?.major)}`
  if (minor > 0) text += ` and ${numberToWords(minor)} ${unit(minor, names?.minor, 'cents')}`
  return `${capital(text)} only`
}
