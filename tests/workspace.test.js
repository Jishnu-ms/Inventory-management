import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memory } from '../src/data/demo.js'
import { stock, supplyTotals, totals } from '../src/data/domain.js'

function fixture() {
  const db = memory(),
    data = {}
  db.watch((kind, rows) => (data[kind] = rows))
  const add = () =>
    db.save('products', { name: 'Test', price: 1.25, quantity: 10, sku: 'p-001', barcode: '099' })
  const sale = (p, qty) => ({
    id: crypto.randomUUID(),
    items: [{ name: p.name, unitPrice: p.price, productId: p.id, qty }],
    taxRate: 18,
    customer: 'Walk-in',
    customerId: '',
    business: { name: 'Shop' },
  })
  return { data, db, add, sale }
}
test('rounds in paise and respects a zero reorder threshold', () => {
  assert.deepEqual(
    totals(
      [
        { unitPrice: 0.1, qty: 3 },
        { unitPrice: 0.2, qty: 1 },
      ],
      18,
    ),
    { subTotal: 0.5, taxRate: 18, taxAmount: 0.09, totalAmount: 0.59 },
  )
  assert.equal(totals([{ unitPrice: 9.99, qty: 3 }], 5).totalAmount, 31.47)
  assert.equal(stock({ quantity: 1, reorderLevel: 0 }), 'In stock')
  assert.equal(stock({ quantity: 1, reorderLevel: 1 }), 'Low stock')
  assert.throws(() => totals([{ unitPrice: 1.555, qty: 1 }], 18))
  assert.throws(() => totals([{ unitPrice: 1, qty: 1 }], 101))
})
test('checkout, edit, stale edit and cancellation update stock once', async () => {
  const { db, data, add, sale } = fixture()
  const p = await add(),
    draft = sale(p, 4)
  assert.equal(data.products[0].quantity, 10)
  const b = await db.invoice(draft)
  await assert.rejects(db.invoice(draft))
  assert.equal(data.products[0].quantity, 6)
  const edit = await db.invoice({ ...b, items: [{ ...b.items[0], qty: 2 }] }, b)
  await assert.rejects(db.invoice(b, b))
  assert.equal(data.products[0].quantity, 8)
  await assert.rejects(db.save('products', {}, data.products[0], true))
  await db.invoice(edit, edit, true)
  assert.equal(data.products[0].quantity, 10)
  assert.equal(data.bills.length, 0)
})
test('insufficient stock, invalid quantity, stale price and duplicate items roll back', async () => {
  const { db, data, add, sale } = fixture()
  const p = await add()
  const x = await db.save('products', { name: 'Second', price: 1, quantity: 2, sku: 'Second' })
  const draft = sale(p, 2)
  for (const qty of [-1, 0, 0.5, 11]) await assert.rejects(db.invoice(sale(p, qty)))
  for (const extra of [
    draft.items[0],
    sale(x, 4).items[0],
    { ...sale(x, 1).items[0], unitPrice: 0.5 },
  ]) {
    await assert.rejects(db.invoice({ ...draft, items: [...draft.items, extra] }))
  }
  assert.equal(data.products.find((r) => r.id === p.id).quantity, 10)
  assert.equal(data.bills.length, 0)
})
test('SKU and barcode reservations are unique within a workspace', async () => {
  const { db, add } = fixture(),
    p = await add()
  await assert.rejects(db.save('products', { sku: '099' }))
  await assert.rejects(db.save('products', { sku: 'P-001' }))
  const next = await db.save('products', { sku: 'X', barcode: '123' }, p)
  await assert.rejects(db.save('products', { quantity: 42 }, p))
  await add()
  await db.save('products', {}, next, true)
  await fixture().add()
})
test('supplier amount due, overpayment and history retention', async () => {
  const { db, data } = fixture()
  assert.deepEqual(supplyTotals(3, 1.2, 0.6), { total: 3.6, due: 3 })
  assert.throws(() => supplyTotals(1, 40, 41))
  const s = await db.save('suppliers', { name: 'Vendor' })
  await db.supply(s.id, { productName: 'Paper', quantity: 4, rate: 12, paid: 24 })
  assert.equal(data.supplies[0].due, 24)
  await assert.rejects(db.save('suppliers', {}, data.suppliers[0], true))
})
