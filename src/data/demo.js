import { kinds, totals, codeKey, day } from './domain.js'
import { workspace } from './workspace.js'

export function memory(seed = new Map()) {
  let records = seed,
    notify = () => {},
    queue = Promise.resolve()
  return workspace({
    watch(onData) {
      notify = () => {
        onData('profile', records.get('profile') || null)
        for (const kind of kinds)
          onData(
            kind,
            [...records].filter(([k]) => k.startsWith(kind + '/')).map(([, v]) => v),
          )
      }
      notify()
      return () => {
        notify = () => {}
      }
    },
    atomic(operation) {
      const job = queue.then(async () => {
        const updated = new Map(records)
        const result = await operation(updated)
        records = updated
        notify()
        return result
      })
      queue = job.catch(() => {})
      return job
    },
  })
}
export function demoWorkspace() {
  const records = new Map()
  const business = { name: 'Forma Supply', address: 'Kochi, Kerala', phone: '' }
  records.set('profile', { ...business, taxRate: 18, version: 1, id: 'sample' })
  const catalog = [
    ['Studio headphones', 'Audio', 2499, 3],
    ['Arc wireless mouse', 'Accessories', 899, 0],
    ['Linen notebook', 'Stationery', 320, 48],
    ['USB-C hub', 'Electronics', 1690, 4],
    ['Desk lamp', 'Workspace', 1890, 26],
    ['Orbit speaker', 'Audio', 1599, 17],
    ['Grid desk mat', 'Workspace', 645, 53],
    ['Braided cable', 'Accessories', 349, 92],
    ['Pocket charger', 'Electronics', 1399, 21],
    ['Gel pen set', 'Stationery', 180, 77],
    ['Travel adapter', 'Electronics', 799, 2],
    ['Laptop stand', 'Workspace', 1190, 28],
    ['Mechanical keyboard', 'Electronics', 3250, 16],
    ['Canvas sleeve', 'Accessories', 720, 39],
    ['Wireless earbuds', 'Audio', 2299, 32],
    ['Monitor light', 'Electronics', 1699, 27],
    ['USB microphone', 'Audio', 3100, 12],
    ['Phone stand', 'Accessories', 460, 59],
  ]
  const customers = ['Ananya Nair', 'Arjun Menon', 'Devika Rao', 'Vikram Das', 'Isha Roy']
  customers.forEach((name, i) =>
    records.set('customers/c' + i, {
      name,
      id: 'c' + i,
      phone: '000000100' + i,
      version: 1,
      dateJoined: day(),
    }),
  )
  records.set('suppliers/s1', { name: 'Atlas Trading', id: 's1', contact: 'Kiran', version: 1 })
  records.set('staff/t1', {
    name: 'Neha Kumar',
    role: 'Manager',
    email: 'neha@example.com',
    id: 't1',
    version: 1,
    createdAt: Date.now(),
  })
  catalog.forEach(([name, category, price, quantity], i) => {
    const id = 'p' + i,
      sku = 'FS-' + (1024 + i)
    records.set('products/' + id, {
      id,
      sku,
      name,
      category,
      quantity,
      price,
      mrp: price,
      supplier: 'Atlas Trading',
      billCount: 0,
      reorderLevel: 5,
      version: 1,
      createdAt: Date.now() - i * 86400000,
    })
    records.set('codes/' + codeKey(sku), { productId: id })
  })
  const volumes = [
    3, 6, 4, 2, 6, 4, 7, 4, 3, 7, 6, 2, 4, 8, 4, 4, 6, 4, 8, 6, 8, 5, 3, 6, 4, 7, 5, 9, 6, 8,
  ]
  let serial = 1038
  volumes.forEach((count, i) => {
    for (let j = 0; j < count; j++) {
      const id = 'demo' + ++serial,
        p = records.get('products/p' + ((i * 5 + j * 7) % catalog.length)),
        qty = ((i + j) % 3) + 1
      p.billCount++
      const items = [{ productId: p.id, name: p.name, unitPrice: p.price, qty, total: p.price * qty }]
      records.set('bills/' + id, {
        id,
        billId: 'INV-' + serial,
        customer: customers[serial % 5],
        customerId: 'c' + (serial % 5),
        items,
        business,
        ...totals(items, 18),
        version: 1,
        createdAt: Date.now() - (29 - i) * 86400000 - j * 60000,
      })
    }
  })
  return memory(records)
}
