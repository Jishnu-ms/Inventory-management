import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth'
import {
  getFirestore,
  connectFirestoreEmulator,
  setDoc,
  doc,
  getDoc,
  collection,
  getDocs,
  deleteDoc,
} from 'firebase/firestore'
import { cloud } from '../src/data/cloud.js'
import { kinds } from '../src/data/domain.js'
test('Firestore enforces account boundaries and atomic checkout', async (t) => {
  const projectId = 'demo-inventobill'
  const client = async (login = true) => {
    const app = initializeApp({ projectId, apiKey: 'demo-key' }, crypto.randomUUID())
    t.after(() => deleteApp(app))
    const db = getFirestore(app),
      auth = getAuth(app)
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
    if (login)
      await createUserWithEmailAndPassword(auth, crypto.randomUUID() + '@example.com', 'example-pass')
    return { db, uid: auth.currentUser?.uid }
  }
  const a = await client(),
    b = await client(),
    anon = await client(false)
  const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' })
  const root = 'workspaces/' + a.uid
  const api = cloud(a.db, a.uid)
  await api.save('profile', { name: 'Test', taxRate: 18 })
  for (const { db } of [b, anon]) {
    await denied(getDoc(doc(db, root)))
    await denied(setDoc(doc(db, root), { name: 'Test', taxRate: 18 }))
    await denied(getDocs(collection(db, 'workspaces')))
    for (const kind of [...kinds, 'codes']) {
      const path = root + '/' + kind
      const ref = doc(db, path + '/test')
      await denied(getDoc(ref))
      await denied(getDocs(collection(db, path)))
      await denied(setDoc(ref, { quantity: 3, price: 49 }))
      await denied(deleteDoc(ref))
    }
  }
  await denied(getDocs(collection(a.db, 'products')))
  await denied(setDoc(doc(a.db, root + '/products/test'), { price: 2, quantity: -1 }))
  const p = await api.save('products', { name: 'Pen', sku: '101', price: 35, quantity: 1 })
  const other = await cloud(b.db, b.uid).save('products', {
    name: 'Book',
    sku: '101',
    price: 10,
    quantity: 9,
  })
  const extra = await api.save('products', {
    name: 'Paper',
    quantity: 10,
    price: 8,
    mrp: 9,
    sku: 'A-very-long-identifier-1234',
  })
  assert.match(extra.labelCode, /^\d{12}$/)
  const reloaded = (await getDoc(doc(a.db, root + '/products/' + extra.id))).data()
  assert.equal(reloaded.labelCode, extra.labelCode)
  assert.equal(reloaded.mrp, 9)
  await denied(getDoc(doc(b.db, root + '/products/' + extra.id)))
  await assert.rejects(
    api.save('products', { name: 'Test', barcode: extra.labelCode, price: 1, quantity: 1 }),
    /already uses/,
  )
  const order = {
    items: [{ productId: p.id, name: 'Pen', unitPrice: 35, qty: 1 }],
    taxRate: 18,
    customer: 'Walk-in',
    customerId: '',
    business: { name: 'Test' },
  }
  const results = await Promise.allSettled(
    [1, 2].map(() => api.invoice({ ...order, id: crypto.randomUUID() })),
  )
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await getDocs(collection(a.db, root + '/bills'))).size, 1)
  const getStock = async () => (await getDoc(doc(a.db, root + '/products/' + p.id))).data().quantity
  assert.equal(await getStock(), 0)
  const bill = results.find((x) => x.status === 'fulfilled').value
  const competingReturns = await Promise.allSettled(
    [1, 2].map(() => api.invoice({ ...bill, items: [] }, bill)),
  )
  assert.equal(competingReturns.filter((r) => r.status === 'fulfilled').length, 1)
  const returned = (await getDoc(doc(a.db, root + '/bills/' + bill.id))).data()
  assert.equal(returned.totalAmount, 0)
  assert.equal(returned.returns.length, 1)
  assert.equal(returned.returns[0].credit, 41.3)
  assert.equal(await getStock(), 1)
  await api.invoice(returned, returned, true)
  assert.equal(await getStock(), 1)
  assert.equal(
    (await getDoc(doc(b.db, 'workspaces/' + b.uid + '/products/' + other.id))).data().quantity,
    9,
  )
})
