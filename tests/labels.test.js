import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memory } from '../src/data/demo.js'
import { stickerEncoding, matchesScan } from '../src/data/labels.js'

test('Code 128 uses the product barcode or a compact SKU with no loss of leading zeroes', () => {
  const p = { sku: 'ABC-001', barcode: '0001234567890' }
  assert.equal(stickerEncoding(p).value, p.barcode)
  assert.equal(stickerEncoding({ ...p, barcode: 'x'.repeat(60) }).value, p.sku)
  assert.equal(stickerEncoding({ ...p, barcode: '' }).value, p.sku)
  assert.equal(stickerEncoding({ sku: 'ശേഖരം', barcode: 'L'.repeat(45) }), null)
  assert.ok(matchesScan(p, 'abc-001'))
  assert.ok(matchesScan(p, '0001234567890'))
  assert.ok(!matchesScan(p, '1234567890'))
})
test('Long identifiers get a persistent, reserved billing code across price edits and stock changes', async () => {
  const api = memory()
  const original = await api.save('products', {
    sku: 'Product-long-code-12345',
    barcode: 'വസ്തു',
    quantity: 8,
    price: 45,
    mrp: 60,
    name: 'Sample',
  })
  const { value, bits } = stickerEncoding(original)
  assert.match(value, /^\d{12}$/)
  assert.ok(bits.length <= 145)
  assert.ok(matchesScan(original, value))
  assert.ok(matchesScan(original, original.barcode))
  assert.ok(matchesScan(original, original.sku))
  await assert.rejects(api.save('products', { sku: value }), /already uses/)
  const changed = await api.save('products', { mrp: 65 }, original)
  assert.equal(changed.price, 45)
  assert.equal(changed.quantity, 8)
  assert.deepEqual(stickerEncoding(changed), { value, bits })
  await api.invoice({
    id: crypto.randomUUID(),
    items: [{ productId: changed.id, qty: 2, unitPrice: 45, name: changed.name }],
    taxRate: 0,
  })
  let current
  const stop = api.watch((key, rows) => {
    if (key === 'products') current = rows[0]
  })
  stop()
  assert.equal(current.quantity, 6)
  assert.equal(current.mrp, 65)
  assert.equal(stickerEncoding(current).value, value)
})
test('Confirming MRP on a legacy product preserves price, SKU and stock', async () => {
  const row = { id: 'old', sku: 'P-01', name: 'Pencil', quantity: 32, price: 2.5, version: 1 }
  const api = memory(new Map([['products/old', row]]))
  await assert.rejects(api.save('products', { mrp: -1 }, row))
  await assert.rejects(api.save('products', { mrp: 2.555 }, row))
  const confirmed = await api.save('products', { mrp: 3 }, row)
  assert.equal(confirmed.mrp, 3)
  assert.equal(confirmed.price, 2.5)
  assert.equal(confirmed.quantity, 32)
  assert.equal(stickerEncoding(confirmed).value, 'P-01')
})
