import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Pencil, Truck, Download, ImagePlus, Printer } from 'lucide-react'
import { check, dateLabel, day, matches, money, stock } from '../data/domain'
import { Avatar, Empty, Heading, Modal, Pager, SearchField, Thumb } from '../ui'

import ProductSticker from './ProductSticker'

const fields = {
  products: [
    ['name', 'Product name', 'text', true],
    ['sku', 'SKU', 'text', true],
    ['barcode', 'Barcode / QR value'],
    ['category', 'Category'],
    ['supplier', 'Supplier'],
    ['expiryDate', 'Expiry date', 'date'],
    ['price', 'Unit price (₹)', 'money', true],
    ['mrp', 'MRP (₹)', 'money', true],
    ['quantity', 'Quantity', 'integer', true],
    ['reorderLevel', 'Reorder level', 'integer'],
    ['description', 'Description', 'textarea'],
  ],
  customers: [
    ['name', 'Full name', 'text', true],
    ['phone', 'Phone', 'tel', true],
    ['email', 'Email', 'email'],
    ['dateJoined', 'Date joined', 'date'],
    ['address', 'Address', 'textarea'],
    ['notes', 'Notes', 'textarea'],
  ],
  suppliers: [
    ['name', 'Supplier name', 'text', true],
    ['contact', 'Contact person'],
    ['phone', 'Phone', 'tel'],
    ['email', 'Email', 'email'],
    ['address', 'Address', 'textarea'],
    ['notes', 'Notes', 'textarea'],
  ],
  staff: [
    ['name', 'Full name', 'text', true],
    ['role', 'Role', 'text', true],
    ['phone', 'Phone', 'tel'],
    ['email', 'Email', 'email', true],
  ],
  profile: [
    ['name', 'Business name', 'text', true],
    ['phone', 'Phone', 'tel'],
    ['address', 'Business address', 'textarea'],
    ['taxRate', 'Default tax (%)', 'money', true],
    ['footer', 'Receipt footer'],
  ],
  supplies: [
    ['productName', 'Product name', 'text', true],
    ['date', 'Supply date', 'date', true],
    ['quantity', 'Quantity', 'integer', true],
    ['rate', 'Rate (₹)', 'money', true],
    ['paid', 'Amount paid (₹)', 'money'],
  ],
}
const labels = {
  products: 'product',
  suppliers: 'supplier',
  customers: 'customer',
  staff: 'staff member',
  profile: 'settings',
  supplies: 'supply',
}
const help = {
  products: 'Manage your catalogue, prices and stock levels.',
  customers: 'Keep customer details handy for billing.',
  suppliers: 'Track supplier contacts, purchases and amounts due.',
  staff: 'Manage your staff directory. Entries do not grant account access.',
}
const columns = {
  products: ['Product', 'Category', 'Supplier', 'Price', 'Quantity', 'Status', 'Expiry'],
  suppliers: ['Supplier', 'Contact', 'Phone', 'Email', 'Address', 'Notes', 'Purchases'],
  customers: ['Customer', 'Phone', 'Email', 'Address', 'Notes', 'Date joined'],
  staff: ['Name', 'Role', 'Phone', 'Email', 'Joined'],
}
const missing = '—'
function cells(kind, r) {
  switch (kind) {
    case 'products':
      return [
        r.category || 'Uncategorized',
        r.supplier,
        <div key="price">
          {money(r.price)}
          {r.mrp != null && <small>MRP {money(r.mrp)}</small>}
        </div>,
        r.quantity,
        <span
          key="stock"
          className={'pill ' + (r.quantity === 0 ? 'red' : stock(r) === 'Low stock' ? 'gold' : 'teal')}
        >
          {stock(r)}
        </span>,
        r.expiryDate,
      ]
    case 'customers':
      return [r.phone, r.email, r.address, r.notes, r.dateJoined]
    case 'suppliers':
      return [r.contact, r.phone, r.email, r.address, r.notes]
    default:
      return [r.role, r.phone, r.email, r.createdAt ? dateLabel(r.createdAt) : missing]
  }
}
async function thumbnail(file) {
  check(
    file.size <= 8 * 1024 * 1024 && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type),
    'Choose a JPEG, PNG or WebP under 8 MB.',
  )
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 300 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/webp', 0.8)
}
function Editor({ kind, data, api, original, done, cancel, supplier }) {
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [image, setImage] = useState(original?.image || '')
  const [values, change] = useState(() => ({
    dateJoined: day(),
    date: day(),
    reorderLevel: 5,
    paid: 0,
    ...original,
  }))
  const defaults = {
    category: [
      ...new Set([
        'Electronics',
        'Clothing',
        'Grocery',
        'Stationery',
        ...data.products.map((p) => p.category).filter(Boolean),
      ]),
    ],
    supplier: data.suppliers.map((r) => r.name),
    productName: data.products.map((p) => p.name),
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    fail('')
    wait(true)
    try {
      const form = {}
      for (const [name, title, type, required] of fields[kind]) {
        const value = String(values[name] ?? '').trim()
        if (name === 'mrp' && original && !value && original.mrp == null) continue
        check(!required || value, title + ' is required.')
        form[name] = ['money', 'integer'].includes(type) ? Number(value || 0) : value
      }
      if (kind === 'products') form.image = image
      const record =
        kind === 'supplies' ? await api.supply(supplier.id, form) : await api.save(kind, form, original)
      done(record)
    } catch (err) {
      fail(err.message)
    } finally {
      wait(false)
    }
  }
  return (
    <form onSubmit={submit} className="form">
      <div className="formgrid">
        {fields[kind].map(([name, label, type = 'text', required]) => {
          if (name === 'mrp' && original && original.mrp == null) required = false
          const numeric = type === 'money' || type === 'integer'
          const attrs = {
            value: values[name] ?? '',
            placeholder: name === 'mrp' ? 'Maximum retail price' : undefined,
            onChange: (e) => change({ ...values, [name]: e.target.value }),
            name,
            required,
            maxLength: type === 'textarea' ? 600 : 100,
          }
          return (
            <label key={name} className={type === 'textarea' ? 'full' : ''}>
              {label}
              {required ? ' *' : ''}
              {type === 'textarea' ? (
                <textarea rows="2" {...attrs} />
              ) : (
                <input
                  {...attrs}
                  list={defaults[name] ? 'options-' + name : undefined}
                  type={numeric ? 'number' : type}
                  min={numeric ? (kind === 'supplies' && name === 'quantity' ? 1 : 0) : undefined}
                  max={
                    numeric
                      ? name === 'taxRate'
                        ? 100
                        : type === 'money'
                          ? 99999999
                          : 9999999
                      : undefined
                  }
                  step={type === 'money' ? '.01' : undefined}
                />
              )}
              {defaults[name] && (
                <datalist id={'options-' + name}>
                  {defaults[name].map((v, i) => (
                    <option key={i} value={v} />
                  ))}
                </datalist>
              )}
            </label>
          )
        })}
      </div>
      {kind === 'products' && (
        <div className="row">
          <Thumb product={{ image, category: values.category }} />
          <label className="btn upload">
            <ImagePlus />
            {image ? 'Replace photo' : 'Add photo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files[0]
                if (!file) return
                fail('')
                wait(true)
                try {
                  setImage(await thumbnail(file))
                } catch (err) {
                  fail(err.message)
                } finally {
                  wait(false)
                }
              }}
            />
          </label>
          {image && (
            <button type="button" className="link" onClick={() => setImage('')}>
              Remove
            </button>
          )}
        </div>
      )}
      {kind === 'supplies' && (
        <p>
          Total {money((values.quantity || 0) * (values.rate || 0))} · Due{' '}
          {money((values.quantity || 0) * (values.rate || 0) - values.paid)}. This entry records a
          purchase only. Update product stock separately.
        </p>
      )}
      {error && <div role="alert">{error}</div>}
      <div className="end">
        {cancel && (
          <button type="button" disabled={busy} onClick={cancel}>
            Cancel
          </button>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save ' + labels[kind]}
        </button>
      </div>
    </form>
  )
}
function Supplies({ supplier, data, api, close, notify }) {
  const [adding, open] = useState(false)
  const rows = data.supplies.filter((s) => s.supplierId === supplier.id)
  return (
    <Modal wide title={supplier.name + ' · Supplies'} close={close}>
      {adding ? (
        <Editor
          kind="supplies"
          data={data}
          api={api}
          supplier={supplier}
          done={() => {
            open(false)
            notify('Supply saved')
          }}
          cancel={() => open(false)}
        />
      ) : (
        <>
          <div className="split">
            <b>Outstanding {money(rows.reduce((sum, r) => sum + r.due, 0))}</b>
            <button className="primary" onClick={() => open(true)}>
              <Plus />
              Add supply
            </button>
          </div>
          {rows.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Product', 'Date', 'Qty', 'Rate', 'Total', 'Paid', 'Due'].map((v) => (
                      <th key={v}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id}>
                      <td>{s.productName}</td>
                      <td>{s.date}</td>
                      <td>{s.quantity}</td>
                      {['rate', 'total', 'paid', 'due'].map((k) => (
                        <td key={k}>{money(s[k])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No purchases recorded" icon={Truck} />
          )}
        </>
      )}
    </Modal>
  )
}
export function Delete({ name, close, remove, message }) {
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  return (
    <Modal title={'Delete ' + name + '?'} close={() => !busy && close()}>
      <p>{message || 'This will permanently remove the record from your workspace.'}</p>
      {error && <div role="alert">{error}</div>}
      <div className="end">
        <button disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          className="danger"
          disabled={busy}
          onClick={async () => {
            wait(true)
            try {
              await remove()
              close()
            } catch (err) {
              fail(err.message)
              wait(false)
            }
          }}
        >
          Delete
        </button>
      </div>
    </Modal>
  )
}
function exportRecords(kind, rows) {
  const keys = fields[kind].map(([k]) => k)
  const quote = (value) => {
    const s = String(value ?? '').replaceAll('"', '""')
    return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s + '"'
  }
  const content = [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((r) => r.map(quote).join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = kind + '-' + day() + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function Records({ data, kind, api, notify }) {
  const [params] = useSearchParams(),
    { id } = useParams(),
    loc = useLocation(),
    navigate = useNavigate()
  const routed = loc.pathname === '/add-product' || id
  const [editor, edit] = useState(() =>
    id ? data.products.find((r) => r.id === id) || null : routed ? {} : null,
  )
  const [sticker, showSticker] = useState(null)
  const [deleting, del] = useState(null),
    [supplier, view] = useState(null)
  const [q, search] = useState(params.get('q') || ''),
    [level, filter] = useState(params.get('stock') || ''),
    [category, select] = useState(params.get('category') || '')
  const [page, setPage] = useState(0)
  function close() {
    edit(null)
    if (routed) navigate('/products', { replace: true })
  }
  if (kind === 'settings')
    return (
      <>
        <Heading
          title="Workspace settings"
          subtitle="Manage your business profile and defaults for new invoices."
        />
        <section className="panel settings">
          <h2>Business details</h2>
          <Editor
            kind="profile"
            api={api}
            data={data}
            original={data.profile}
            key={data.profile.version}
            done={() => notify('Settings saved')}
          />
        </section>
      </>
    )
  const products = kind === 'products',
    name = labels[kind]
  const rows = data[kind].filter(
    (r) =>
      matches(q, r.labelCode, ...fields[kind].map(([k]) => r[k])) &&
      (!level || (level === 'alerts' ? stock(r) !== 'In stock' : stock(r) === level)) &&
      (!category || (r.category || 'Uncategorized') === category),
  )
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1))
  return (
    <>
      <Heading title={kind[0].toUpperCase() + kind.slice(1)} subtitle={help[kind]}>
        <button onClick={() => exportRecords(kind, rows)} disabled={!rows.length}>
          <Download />
          Export CSV
        </button>
        <button className="primary" onClick={() => edit({})}>
          <Plus />
          Add {name}
        </button>
      </Heading>
      <section className="panel listing">
        <div className="toolbar">
          <SearchField
            placeholder={products ? 'Search name, SKU or barcode' : 'Search ' + kind}
            value={q}
            set={(v) => {
              search(v)
              setPage(0)
            }}
          />
          {products && (
            <>
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => {
                  select(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All categories</option>
                {[...new Set(data.products.map((r) => r.category || 'Uncategorized'))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                aria-label="Stock level"
                value={level}
                onChange={(e) => {
                  filter(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All stock levels</option>
                <option value="alerts">Stock alerts</option>
                <option>In stock</option>
                <option>Low stock</option>
                <option>Out of stock</option>
              </select>
            </>
          )}
        </div>
        {id && !editor && !sticker && (
          <div role="alert">
            Product unavailable. <Link to="/products">Back to products</Link>
          </div>
        )}
        {rows.length ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[...columns[kind], 'Actions'].map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(current * 12, current * 12 + 12).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button className="identity" onClick={() => edit(r)}>
                          {products ? <Thumb product={r} /> : <Avatar name={r.name} />}
                          <div>
                            <b>{r.name}</b>
                            {products && <small>{r.sku}</small>}
                          </div>
                        </button>
                      </td>
                      {cells(kind, r).map((cell, i) => (
                        <td key={i} data-label={columns[kind][i + 1]}>
                          {cell === 0 ? 0 : cell || missing}
                        </td>
                      ))}
                      {kind === 'suppliers' && (
                        <td data-label="Purchases">
                          <button className="link" onClick={() => view(r)}>
                            Supplies <Truck />
                          </button>
                        </td>
                      )}
                      <td>
                        <div className="actions">
                          {products && (
                            <button
                              className="link printSticker"
                              aria-label={'Print label for ' + r.name}
                              title="Print or reprint sticker"
                              onClick={() => showSticker(r)}
                            >
                              <Printer />
                              Label
                            </button>
                          )}
                          <button className="icon" aria-label={'Edit ' + r.name} onClick={() => edit(r)}>
                            <Pencil />
                          </button>
                          <button
                            className="icon remove"
                            aria-label={'Delete ' + r.name}
                            onClick={() => del(r)}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={current} count={rows.length} set={setPage} />
          </>
        ) : (
          <Empty title={data[kind].length ? 'No matching records' : 'No ' + kind + ' yet'}>
            {!data[kind].length && (
              <button className="link" onClick={() => edit({})}>
                Add {name}
              </button>
            )}
          </Empty>
        )}
      </section>
      {editor && (
        <Modal title={(editor.id ? 'Edit ' : 'Add ') + name} close={close}>
          <Editor
            kind={kind}
            original={editor.id ? editor : null}
            api={api}
            data={data}
            cancel={close}
            done={(record) => {
              if (products && !editor.id) {
                edit(null)
                showSticker(record)
                return
              }
              notify('Changes saved')
              close()
            }}
          />
        </Modal>
      )}
      {sticker && (
        <ProductSticker
          product={data.products.find((p) => p.id === sticker.id) || sticker}
          shop={data.profile.name}
          api={api}
          close={() => {
            showSticker(null)
            close()
          }}
        />
      )}
      {deleting && (
        <Delete
          name={deleting.name}
          remove={async () => {
            await api.save(kind, {}, deleting, true)
            notify('Record deleted')
          }}
          close={() => del(null)}
        />
      )}
      {supplier && (
        <Supplies supplier={supplier} data={data} api={api} close={() => view(null)} notify={notify} />
      )}
    </>
  )
}
