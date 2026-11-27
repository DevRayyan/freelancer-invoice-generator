import { describe, expect, it } from 'vitest'
import { amountInWords, numberToWords } from './words'

describe('numberToWords', () => {
  it('handles small numbers', () => {
    expect(numberToWords(0)).toBe('zero')
    expect(numberToWords(7)).toBe('seven')
    expect(numberToWords(19)).toBe('nineteen')
    expect(numberToWords(40)).toBe('forty')
    expect(numberToWords(21)).toBe('twenty-one')
  })

  it('handles hundreds and thousands', () => {
    expect(numberToWords(100)).toBe('one hundred')
    expect(numberToWords(1234)).toBe('one thousand two hundred thirty-four')
    expect(numberToWords(12500)).toBe('twelve thousand five hundred')
    expect(numberToWords(1000000)).toBe('one million')
    expect(numberToWords(2000015)).toBe('two million fifteen')
  })

  it('returns empty text for invalid input', () => {
    expect(numberToWords(-1)).toBe('')
    expect(numberToWords(NaN)).toBe('')
  })
})

describe('amountInWords', () => {
  it('names the currency', () => {
    expect(amountInWords(1250000, 'PKR')).toBe('Twelve thousand five hundred rupees only')
    expect(amountInWords(100, 'USD')).toBe('One dollar only')
    expect(amountInWords(0, 'EUR')).toBe('Zero euros only')
  })

  it('adds the minor unit', () => {
    expect(amountInWords(125050, 'USD')).toBe('One thousand two hundred fifty dollars and fifty cents only')
    expect(amountInWords(101, 'GBP')).toBe('One pound and one penny only')
  })

  it('falls back to the code for an unknown currency', () => {
    expect(amountInWords(200, 'JPY')).toBe('Two JPY only')
  })
})
