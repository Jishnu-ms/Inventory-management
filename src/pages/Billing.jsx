import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Delete } from './Records'
import {
  Plus,
  Minus,
  Trash2,
  ReceiptText,
  ScanLine,
  RotateCcw,
  History as Clock,
  Pencil,
  Printer,
} from 'lucide-react'
import { dateLabel, invoiceReturn, matches, money, totals } from '../data/domain'
import { Empty, Heading, Modal, Pager, SearchField, Thumb } from '../ui'
import { matchesScan } from '../data/labels'
import Receipt from './Receipt'

function Scanner({ scan, close }) {
  const [error, fail] = useState('')
  const callback = useRef(scan)
  callback.current = scan
  useEffect(() => {
    let active = true,
      reader
    const start = import('html5-qrcode')
      .then(async ({ Html5Qrcode }) => {
        if (!active) return
        reader = new Html5Qrcode('camera')
        await reader.start({ facingMode: 'environment' }, { fps: 8 }, (value) => {
          if (active) {
            active = false
            callback.current(value)
          }
        })
      })
      .catch(() => {
        if (active) fail('Camera unavailable. Allow camera access on HTTPS or enter the code in search.')
      })
    return () => {
      active = false
      start
        .then(() => {
          if (reader?.isScanning) return reader.stop()
        })
        .catch(() => {})
    }
  }, [])
  return (
    <Modal title="Scan a product" close={close}>
      <div id="camera" />
      {error ? (
        <div role="alert">{error}</div>
      ) : (
        <p>Point the camera at the product’s QR code or barcode.</p>
      )}
    </Modal>
  )
}
export function Billing(props) {
  const { id } = useParams()
  const bill = props.data.bills.find((r) => r.id === id)
  if (id && !bill)
    return (
      <Empty title="Invoice unavailable">
        <Link to="/invoices">Back to invoices</Link>
      </Empty>
    )
  return <Cart {...props} original={bill} />
}
function Cart({ data, api, notify, original }) {
  const [base] = useState(original)
  const [id] = useState(() => base?.id || crypto.randomUUID())
  const [lines, change] = useState(base?.items || [])
  const [q, search] = useState(''),
    [page, set] = useState(0)
  const [customer, choose] = useState(base?.customerId || '')
  const [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [camera, open] = useState(false)
  const navigate = useNavigate()
  const filtered = data.products.filter((p) =>
    matches(q, p.name, p.sku, p.barcode, p.labelCode, p.category, p.supplier),
  )
  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / 12) - 1))
  const taxRate = base?.taxRate ?? data.profile.taxRate
  let amount, warning
  try {
    amount = totals(lines, taxRate)
  } catch (err) {
    warning = err.message
  }
  const pending = amount && invoiceReturn(base, lines, amount.totalAmount)
  const selected = data.customers.find((c) => c.id === customer)
  function available(p) {
    return p.quantity + (base?.items.find((item) => item.productId === p.id)?.qty || 0)
  }
  const count = (id) => lines.find((l) => l.productId === id)?.qty || 0
  function update(productId, qty) {
    fail('')
    const p = data.products.find((p) => p.id === productId)
    if (!qty) {
      change(lines.filter((l) => l.productId !== productId))
      return
    }
    if (!p || qty > available(p) || !Number.isSafeInteger(qty) || qty < 0) {
      fail('Check the available stock.')
      return
    }
    const saved = base?.items.find((item) => item.productId === productId)
    change(
      count(productId)
        ? lines.map((l) => (l.productId === productId ? { ...l, qty } : l))
        : [
            ...lines,
            { productId, name: saved?.name ?? p.name, unitPrice: saved?.unitPrice ?? p.price, qty },
          ],
    )
  }
  function scan(code) {
    open(false)
    const p = data.products.find((p) => matchesScan(p, code))
    if (p) {
      update(p.id, count(p.id) + 1)
      search('')
      set(0)
    } else {
      search(code)
      set(0)
      fail('No matching SKU or barcode.')
    }
  }
  async function save() {
    if (busy) return
    wait(true)
    fail('')
    try {
      const { name, address, phone, footer } = data.profile
      const business = base?.business || {
        name,
        address: address || '',
        phone: phone || '',
        footer: footer || '',
      }
      const bill = await api.invoice(
        {
          id,
          items: lines,
          customerId: customer,
          customer: customer === base?.customerId ? base.customer : selected?.name || 'Walk-in',
          taxRate,
          business,
        },
        base,
      )
      notify(pending ? 'Return saved and stock updated' : 'Invoice saved')
      navigate('/invoices/' + bill.id, { replace: true })
    } catch (err) {
      fail(err.message)
      wait(false)
    }
  }
  return (
    <>
      <Heading
        title={base ? 'Edit ' + base.billId : 'New invoice'}
        subtitle="Stock updates only when you save the invoice."
      >
        <Link to="/invoices" className="btn">
          <Clock />
          Invoice history
        </Link>
      </Heading>
      <div className="checkout">
        <section className="panel">
          <div className="toolbar">
            <SearchField
              placeholder="Search or scan SKU / barcode"
              value={q}
              set={(v) => {
                search(v)
                set(0)
                fail('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  scan(e.currentTarget.value)
                }
              }}
            />
            <button disabled={busy} onClick={() => open(true)}>
              <ScanLine />
              Scan
            </button>
          </div>
          <div className="picks">
            {filtered.slice(current * 12, current * 12 + 12).map((p) => {
              const left = available(p) - count(p.id)
              return (
                <button
                  key={p.id}
                  disabled={busy || left <= 0}
                  className="pick"
                  onClick={() => update(p.id, count(p.id) + 1)}
                >
                  <div className="split">
                    <Thumb product={p} />
                    <span
                      className={
                        'pill ' + (left <= 0 ? 'red' : left <= (p.reorderLevel ?? 5) ? 'gold' : 'teal')
                      }
                    >
                      {left <= 0 ? 'Sold out' : left + ' left'}
                    </span>
                  </div>
                  <b>{p.name}</b>
                  <small>
                    {[p.sku, p.category, p.supplier, p.expiryDate && 'Exp. ' + p.expiryDate]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                  <div className="split">
                    {money(p.price)}
                    <Plus />
                  </div>
                </button>
              )
            })}
          </div>
          {!filtered.length && (
            <Empty title="No products found">
              <Link className="link" to="/add-product">
                Add product
              </Link>
            </Empty>
          )}
          <Pager count={filtered.length} page={current} set={set} />
        </section>
        <section className="panel cart">
          <div className="split">
            <h2>Current bill</h2>
            <span className="pill blue">{lines.length} items</span>
          </div>
          <label>
            Customer
            <select value={customer} disabled={busy} onChange={(e) => choose(e.target.value)}>
              <option value="">Walk-in</option>
              {customer && !selected && (
                <option value={customer}>{base?.customer || 'Unknown customer'}</option>
              )}
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone}
                </option>
              ))}
            </select>
          </label>
          {base?.items.length > 0 && lines.length > 0 && (
            <button
              className="link returnAll"
              disabled={busy}
              onClick={() => {
                change([])
                fail('')
              }}
            >
              <RotateCcw />
              Return all items
            </button>
          )}
          {!lines.length && !pending && <Empty title="Select a product to start" icon={ReceiptText} />}
          {lines.map((l) => (
            <div className="cartLine" key={l.productId}>
              <div className="split">
                <b>{l.name}</b>
                <b>{money(l.unitPrice * l.qty)}</b>
              </div>
              <div className="split">
                <small>{money(l.unitPrice)} each</small>
                <div className="stepper">
                  <button
                    disabled={busy}
                    aria-label={'Decrease ' + l.name}
                    onClick={() => update(l.productId, l.qty - 1)}
                  >
                    <Minus />
                  </button>
                  <input
                    aria-label={'Quantity for ' + l.name}
                    disabled={busy}
                    type="number"
                    min="0"
                    key={l.qty}
                    defaultValue={l.qty}
                    onBlur={(e) => {
                      const n = e.target.valueAsNumber
                      e.target.value = l.qty
                      if (n >= 0) update(l.productId, n)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.target.blur()
                    }}
                  />
                  <button
                    disabled={busy}
                    aria-label={'Increase ' + l.name}
                    onClick={() => update(l.productId, l.qty + 1)}
                  >
                    <Plus />
                  </button>
                  <button
                    disabled={busy}
                    className="icon remove"
                    aria-label={'Remove ' + l.name}
                    onClick={() => update(l.productId, 0)}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {pending && (
            <div className="returnSummary" aria-live="polite">
              <div className="split">
                <b>{lines.length ? 'Items to restock' : 'Full return'}</b>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    change(base.items)
                    choose(base.customerId || '')
                    fail('')
                  }}
                >
                  Reset edits
                </button>
              </div>
              {pending.items.map((item) => (
                <div key={item.productId} className="split">
                  <span>{item.name}</span>
                  <b>+{item.qty}</b>
                </div>
              ))}
              <div className="split">
                <span>Previous total</span>
                <b>{money(pending.previousTotal)}</b>
              </div>
              <div className="split">
                <b>{pending.credit < 0 ? 'Extra amount due' : 'Amount to refund'}</b>
                <b>{money(Math.abs(pending.credit))}</b>
              </div>
              <small>Saving updates stock and the bill. Settle any payment separately.</small>
            </div>
          )}
          {amount && (
            <div className="totals">
              <div className="split">
                Subtotal<b>{money(amount.subTotal)}</b>
              </div>
              <div className="split">
                Tax ({taxRate}%)<b>{money(amount.taxAmount)}</b>
              </div>
              <h2 className="split">
                Total<span>{money(amount.totalAmount)}</span>
              </h2>
            </div>
          )}
          {(warning || error) && <div role="alert">{warning || error}</div>}
          <button
            disabled={busy || (!lines.length && !pending) || !!warning}
            className="primary"
            onClick={save}
          >
            <Printer />
            {busy ? 'Saving…' : pending ? 'Save return & preview receipt' : 'Save & preview receipt'}
          </button>
        </section>
      </div>
      {camera && <Scanner scan={scan} close={() => open(false)} />}
    </>
  )
}
export function History({ data, api, notify }) {
  const { id } = useParams(),
    navigate = useNavigate()
  const [q, search] = useState(''),
    [page, set] = useState(0),
    [deleting, del] = useState(null)
  const rows = data.bills.filter((b) => matches(q, b.billId, b.customer))
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1))
  const receipt = data.bills.find((b) => b.id === id)
  return (
    <>
      <Heading title="Invoices" subtitle="Find a sale, edit items or reprint a receipt.">
        <Link className="btn primary" to="/billing">
          <Plus />
          New invoice
        </Link>
      </Heading>
      <section className="panel listing">
        <SearchField
          value={q}
          set={(v) => {
            search(v)
            set(0)
          }}
          placeholder="Search invoice ID or customer"
        />
        {rows.length ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Invoice', 'Customer', 'Date', 'Items', 'Tax', 'Total', 'Actions'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(current * 12, current * 12 + 12).map((b) => (
                    <tr key={b.id}>
                      <td>
                        <Link className="link" to={'/invoices/' + b.id}>
                          {b.billId}
                        </Link>
                      </td>
                      <td data-label="Customer">{b.customer}</td>
                      <td data-label="Date">{dateLabel(b.createdAt)}</td>
                      <td data-label="Items">
                        {b.items.length || <span className="pill teal">Returned</span>}
                        {b.items.length > 0 && b.returns?.length > 0 && <small>Has returns</small>}
                      </td>
                      <td data-label="Tax">{money(b.taxAmount)}</td>
                      <td data-label="Total">
                        <b>{money(b.totalAmount)}</b>
                      </td>
                      <td>
                        <div className="actions">
                          <Link
                            className="icon"
                            aria-label={'Preview ' + b.billId}
                            to={'/invoices/' + b.id}
                          >
                            <Printer />
                          </Link>
                          <Link className="icon" aria-label={'Edit ' + b.billId} to={'/billing/' + b.id}>
                            <Pencil />
                          </Link>
                          <button
                            className="icon remove"
                            aria-label={'Delete ' + b.billId}
                            onClick={() => del(b)}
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
            <Pager count={rows.length} page={current} set={set} />
          </>
        ) : (
          <Empty icon={ReceiptText} title="No invoices found" />
        )}
      </section>
      {id && (
        <Modal title="Receipt preview" close={() => navigate('/invoices', { replace: true })}>
          {receipt ? (
            <Receipt bill={receipt} />
          ) : (
            <p>Waiting for the saved invoice. Check that it still exists.</p>
          )}
        </Modal>
      )}
      {deleting && (
        <Delete
          name={deleting.billId}
          message={
            deleting.items.length
              ? 'This deletes the invoice and its history. Only the remaining items go back to stock.'
              : 'This deletes the return record. All items are already back in stock.'
          }
          close={() => del(null)}
          remove={async () => {
            await api.invoice(deleting, deleting, true)
            notify(
              deleting.items.length ? 'Invoice deleted and stock restored' : 'Returned invoice deleted',
            )
          }}
        />
      )}
    </>
  )
}
