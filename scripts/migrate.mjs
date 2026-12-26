// Run on a trusted workstation. This is not part of the browser bundle.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { check, codeKey, kinds, supplyTotals, totals } from '../src/data/domain.js'

const { TARGET_PROJECT: projectId, TARGET_UID: uid, TARGET_EMAIL: email } = process.env
check(
  projectId && uid && !uid.includes('/') && email,
  'Set TARGET_PROJECT, TARGET_UID and TARGET_EMAIL.',
)
const app = initializeApp({ projectId })
const db = getFirestore(app)
const owner = await getAuth(app).getUser(uid)
check(owner.email === email && !owner.disabled, 'Confirm the target account and email.')
const root = db.collection('workspaces').doc(uid)
const profile = (await root.get()).data()
check(profile?.name, 'Finish workspace setup before importing.')
const business = {
  name: profile.name,
  address: profile.address || '',
  phone: profile.phone || '',
  footer: profile.footer || '',
}
const writes = new Map()
function put(key, row) {
  check(!writes.has(key), 'Duplicate target key ' + key)
  writes.set(key, row)
}
async function read(path) {
  const result = await db.collection(path).get()
  return result.docs.map((d) => {
    const r = d.data()
    return {
      ...r,
      id: d.id,
      version: 1,
      createdAt: (r.createdAt || r.joinedAt || r.date)?.toMillis?.() ?? d.createTime.toMillis(),
    }
  })
}
const products = await read('products')
let photos = 0
for (const p of products) {
  check(
    p.name &&
      Number.isSafeInteger(+p.quantity) &&
      +p.quantity >= 0 &&
      Number.isFinite(+p.price) &&
      +p.price >= 0,
    'Invalid product ' + p.id,
  )
  p.price = Number(p.price)
  p.quantity = Number(p.quantity)
  p.billCount = 0
  p.reorderLevel = Number.isFinite(+p.reorderLevel) ? Number(p.reorderLevel) : 5
  p.sku = String(p.sku || p.id).trim() || p.id
  p.barcode = String(p.barcode || '')
  // Existing token-bearing download URLs cannot become private by copying them.
  if (p.image) {
    photos++
    p.image = ''
  }
  put('products/' + p.id, p)
  for (const key of new Set([p.sku, p.barcode].filter(Boolean).map(codeKey)))
    put('codes/' + key, { productId: p.id })
}
const customers = await read('customers')
for (const kind of ['customers', 'staff', 'suppliers']) {
  for (const row of kind === 'customers' ? customers : await read(kind)) {
    check(row.name, 'Missing name in ' + kind + '/' + row.id)
    put(kind + '/' + row.id, row)
    if (kind !== 'suppliers') continue
    const supplies = await read('suppliers/' + row.id + '/supplies')
    row.supplyCount = supplies.length
    for (const s of supplies) {
      const quantity = Number(s.quantity),
        rate = Number(s.rate),
        paid = Number(s.paid || 0)
      put('supplies/' + s.id, {
        ...s,
        supplierId: row.id,
        quantity,
        rate,
        paid,
        ...supplyTotals(quantity, rate, paid),
      })
    }
  }
}
for (const bill of await read('bills')) {
  const used = new Set()
  const items = bill.items.map((item) => {
    const matches = products.filter((p) => p.name === item.name)
    check(
      matches.length === 1 && !used.has(matches[0].id),
      'Cannot uniquely link a product on ' + bill.id + '. Review before import.',
    )
    const p = matches[0]
    used.add(p.id)
    p.billCount++
    const qty = Number(item.qty),
      unitPrice = Number(item.unitPrice)
    check(Number.isSafeInteger(qty) && qty > 0, 'Invalid quantity on ' + bill.id)
    return {
      name: item.name,
      productId: p.id,
      qty,
      unitPrice,
      total: (Math.round(unitPrice * 100) * qty) / 100,
    }
  })
  const amount = totals(items, Number(bill.taxRate ?? 18))
  check(
    items.length && Math.round(bill.totalAmount * 100) === Math.round(amount.totalAmount * 100),
    'Verify original total on ' + bill.id,
  )
  const matching = customers.filter((c) => c.name === bill.customer)
  const customerId =
    matching.length === 1 ? matching[0].id : bill.customer === 'Walk-in' ? '' : 'historical-' + bill.id
  put('bills/' + bill.id, { ...bill, items, ...amount, business, customerId })
}
check(
  writes.size <= 450,
  'This import exceeds the single-batch limit of this helper. Plan a staged migration.',
)
console.log({ projectId, uid, documents: writes.size, photosToReattach: photos })
const apply = process.argv[2] === '--apply'
await db.runTransaction(async (tx) => {
  for (const kind of [...kinds, 'codes']) {
    const existing = await tx.get(root.collection(kind).limit(1))
    check(existing.empty, 'Target already contains ' + kind + '. Nothing imported.')
  }
  if (apply) for (const [key, value] of writes) tx.create(db.doc(root.path + '/' + key), value)
})
console.log(apply ? 'Import committed. Original collections retained.' : 'Dry run complete. No writes.')
