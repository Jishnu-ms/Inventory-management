import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const projectId = 'demo-inventobill'
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
const app = initializeApp({ projectId })
const db = getFirestore(app)
const email = 'legacy@example.com'
const { uid } = await getAuth(app).createUser({ email })
const target = db.doc('workspaces/' + uid)
await target.set({ name: 'Sample store', taxRate: 18, version: 1 })
await db.doc('products/pen').set({ name: 'Pen', quantity: 8, price: 10, sku: 'p1', image: 'old URL' })
await db.doc('customers/c1').set({ id: null, name: 'Alice' })
await db.doc('suppliers/vendor').set({ name: 'Vendor' })
await db
  .doc('suppliers/vendor/supplies/s1')
  .set({ quantity: '10', rate: '3.20', paid: '20', productName: 'Pen' })
await db
  .doc('bills/first')
  .set({
    billId: 'INV1',
    customer: 'Alice',
    items: [{ name: 'Pen', qty: 2, unitPrice: 10 }],
    taxRate: 18,
    totalAmount: 23.6,
    date: Timestamp.now(),
  })
function run(...flags) {
  execFileSync(process.execPath, ['scripts/migrate.mjs', ...flags], {
    env: { ...process.env, TARGET_PROJECT: projectId, TARGET_EMAIL: email, TARGET_UID: uid },
    stdio: 'pipe',
  })
}
run()
assert.equal((await target.collection('products').get()).size, 0)
run('--apply')
assert.equal((await target.collection('products').doc('pen').get()).data().billCount, 1)
assert.equal((await target.collection('supplies').doc('s1').get()).data().due, 12)
assert.equal((await target.collection('bills').doc('first').get()).data().customerId, 'c1')
assert.equal((await db.doc('products/pen').get()).data().image, 'old URL')
assert.throws(() => run('--apply'))
console.log('PASS dry run, legacy import, item links, balances, source retention and overwrite refusal')
