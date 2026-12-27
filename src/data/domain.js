export const kinds = ['products', 'bills', 'customers', 'suppliers', 'supplies', 'staff']
export const money = (value) =>
  '₹' +
  Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: Number(value) % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  })
export const day = (value = Date.now()) => {
  const date = new Date(value)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export const dateLabel = (value) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const stock = (p) =>
  p.quantity === 0 ? 'Out of stock' : p.quantity <= (p.reorderLevel ?? 5) ? 'Low stock' : 'In stock'
export const matches = (q, ...values) =>
  values.some((v) =>
    String(v ?? '')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
export const codeKey = (code) => 'k-' + encodeURIComponent(code.trim().toUpperCase())
export function check(condition, message) {
  if (!condition) throw new Error(message)
}
function paise(n) {
  const amount = Math.round(Number(n) * 100)
  check(
    Number.isSafeInteger(amount) && n >= 0 && Math.abs(n * 100 - amount) < 0.00001,
    'Enter a valid amount with up to two decimals.',
  )
  return amount
}
export function totals(lines, taxRate) {
  const subtotal = lines.reduce((sum, item) => sum + paise(item.unitPrice) * item.qty, 0)
  check(
    Number.isSafeInteger(subtotal) && subtotal >= 0 && subtotal < 9e11,
    'Check the invoice quantities and prices.',
  )
  check(taxRate >= 0 && taxRate <= 100, 'Tax must be between 0 and 100%.')
  const tax = Math.round((subtotal * paise(taxRate)) / 10000)
  return { subTotal: subtotal / 100, taxAmount: tax / 100, totalAmount: (subtotal + tax) / 100, taxRate }
}
export function supplyTotals(qty, rate, paid) {
  const amount = paise(rate) * qty
  check(Number.isSafeInteger(qty) && qty > 0 && Number.isSafeInteger(amount), 'Enter a valid quantity.')
  const due = amount - paise(paid)
  check(due >= 0, 'Paid amount exceeds the purchase total.')
  return { total: amount / 100, due: due / 100 }
}
function indexed(items) {
  const map = new Map()
  for (const line of items) {
    check(line.productId && !map.has(line.productId), 'Each invoice line needs a unique linked product.')
    check(Number.isSafeInteger(line.qty) && line.qty > 0, 'Use positive whole quantities.')
    map.set(line.productId, line)
  }
  return map
}
// Read both versions of an invoice before changing any quantities.
export function reconcile(previous, next, products) {
  const before = indexed(previous),
    after = indexed(next)
  return Array.from(new Set([...before.keys(), ...after.keys()]), (id) => {
    const product = products.get(id),
      old = before.get(id),
      line = after.get(id)
    check(product, 'A product no longer exists. Refresh the cart.')
    if (line && !old)
      check(line.unitPrice === product.price, product.name + ' changed price. Remove and re-add it.')
    const quantity = product.quantity + (old?.qty || 0) - (line?.qty || 0)
    check(
      Number.isSafeInteger(quantity) && quantity >= 0,
      'Insufficient stock for ' + product.name + '.',
    )
    const billCount = (product.billCount || 0) + Number(!!line) - Number(!!old)
    check(billCount >= 0, 'Check the invoice links for ' + product.name + '.')
    return { ...product, quantity, billCount, version: product.version + 1 }
  })
}

// Compare with the last saved quantities so subsequent returns only credit
// the units still on the invoice. Net change includes tax and any exchanges.
export function invoiceReturn(previous, next, newTotal) {
  if (!previous?.items.length) return null
  const remaining = new Map(next.map((item) => [item.productId, item.qty]))
  const items = []
  for (const { productId, name, qty, unitPrice } of previous.items) {
    const difference = qty - (remaining.get(productId) || 0)
    if (difference > 0) items.push({ productId, name, qty: difference, unitPrice })
  }
  if (!items.length) return null
  return {
    items,
    previousTotal: previous.totalAmount,
    newTotal,
    credit: (paise(previous.totalAmount) - paise(newTotal)) / 100,
  }
}
