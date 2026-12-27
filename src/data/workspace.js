import { check, codeKey, invoiceReturn, reconcile, supplyTotals, totals } from './domain.js'
import { ensureStickerCode, productCodes } from './labels.js'

function current(stored, expected) {
  check(
    expected ? stored && stored.version === expected.version : !stored,
    'This record changed elsewhere. Close it and reopen the latest version.',
  )
}
const codes = (p) => new Set(productCodes(p).map(codeKey))
export function workspace(store) {
  function save(kind, fields, original, remove = false) {
    const id = original?.id || crypto.randomUUID()
    const key = kind === 'profile' ? kind : kind + '/' + id
    return store.atomic(async (tx) => {
      const old = await tx.get(key)
      current(old, original)
      const row = { createdAt: Date.now(), ...old, ...fields, id, version: (old?.version || 0) + 1 }
      if (kind === 'products') {
        if (remove)
          check(
            !old.billCount,
            'This product is linked to invoices. Set stock to zero to stop selling it.',
          )
        if (!remove) {
          if (row.mrp != null)
            check(
              Number.isFinite(row.mrp) &&
                row.mrp >= 0 &&
                row.mrp <= 99999999 &&
                Math.abs(row.mrp * 100 - Math.round(row.mrp * 100)) < 0.00001,
              'Enter a valid MRP with up to two decimals.',
            )
          ensureStickerCode(row)
        }
        const previous = codes(old),
          next = codes(remove ? null : row)
        for (const code of next) {
          const reserved = await tx.get('codes/' + code)
          check(
            !reserved || reserved.productId === id,
            'Another product already uses this SKU or barcode.',
          )
        }
        for (const code of previous) if (!next.has(code)) tx.delete('codes/' + code)
        for (const code of next) tx.set('codes/' + code, { productId: id })
      }
      if (kind === 'suppliers' && remove)
        check(!old.supplyCount, 'Keep suppliers with purchase history for your records.')
      if (remove) tx.delete(key)
      else tx.set(key, row)
      return row
    })
  }
  function supply(supplierId, fields) {
    const id = crypto.randomUUID()
    const { quantity, rate, paid } = fields
    const amount = supplyTotals(quantity, rate, paid)
    return store.atomic(async (tx) => {
      const vendor = await tx.get('suppliers/' + supplierId)
      check(vendor, 'Supplier no longer exists.')
      tx.set('supplies/' + id, {
        ...fields,
        ...amount,
        id,
        supplierId,
        createdAt: Date.now(),
        version: 1,
      })
      tx.set('suppliers/' + supplierId, {
        ...vendor,
        supplyCount: (vendor.supplyCount || 0) + 1,
        version: vendor.version + 1,
      })
    })
  }
  function invoice({ id, customer, customerId, items, taxRate, business }, original, remove = false) {
    return store.atomic(async (tx) => {
      const key = 'bills/' + id
      const old = await tx.get(key)
      current(old, original)
      check(remove || items.length || old?.items.length, 'Add a product to the invoice.')
      const next = remove ? [] : items
      const previous = old?.items || []
      const ids = new Set([...previous, ...next].map((item) => item.productId))
      check(ids.size <= 200, 'An invoice change can affect up to 200 different products.')
      const products = new Map(
        await Promise.all(
          Array.from(ids, async (productId) => [productId, await tx.get('products/' + productId)]),
        ),
      )
      const changes = reconcile(previous, next, products)
      const bill = {
        id,
        billId: old?.billId || 'INV-' + id.replaceAll('-', '').slice(0, 12).toUpperCase(),
        createdAt: old?.createdAt ?? Date.now(),
        version: (old?.version || 0) + 1,
        customer,
        customerId,
        business,
        items: next.map(({ productId, name, unitPrice, qty }) => ({
          productId,
          name,
          unitPrice,
          qty,
          total: (Math.round(unitPrice * 100) * qty) / 100,
        })),
        ...totals(next, taxRate),
      }
      if (!remove) {
        const entry = invoiceReturn(old, next, bill.totalAmount)
        const history = old?.returns || []
        if (entry) bill.returns = [...history, { ...entry, createdAt: Date.now() }]
        else if (history.length) bill.returns = history
      }
      for (const p of changes) tx.set('products/' + p.id, p)
      if (remove) tx.delete(key)
      else tx.set(key, bill)
      return bill
    })
  }
  return { watch: store.watch, save, supply, invoice }
}
