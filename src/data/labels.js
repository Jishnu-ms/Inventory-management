import JsBarcode from 'jsbarcode'
import { codeKey } from './domain.js'

// Reserve ten clear modules per side. At 46 mm, even the longest
// accepted pattern leaves more than two printer dots/module at 203 dpi.
export function stickerEncoding(product) {
  for (const value of [product.labelCode, product.barcode, product.sku]) {
    if (!value || !/^[ -~]{1,20}$/.test(value)) continue
    const output = {}
    JsBarcode(output, value, { format: 'CODE128', displayValue: false })
    const bits = output.encodings.map((part) => part.data).join('')
    if (bits.length <= 145) return { value, bits }
  }
  return null
}

export const productCodes = (p) => [p?.sku, p?.barcode, p?.labelCode].filter(Boolean)
export function matchesScan(p, input) {
  return Boolean(input.trim()) && productCodes(p).some((value) => codeKey(value) === codeKey(input))
}

// Long or non-ASCII identifiers still work as entered. Only add a short
// scanner alias when neither identifier will fit the smaller label.
export function ensureStickerCode(row) {
  if (!stickerEncoding(row)) {
    const words = crypto.getRandomValues(new Uint32Array(2))
    row.labelCode = Array.from(words, (n) => String(n % 1000000).padStart(6, '0')).join('')
  }
}
