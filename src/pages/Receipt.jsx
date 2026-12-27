import { useLayoutEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import { Printer, Pencil, Plus } from 'lucide-react'
import { dateLabel } from '../data/domain'
import './receipt.css'

const amount = (value) =>
  Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export default function Receipt({ bill: b }) {
  const [width, select] = useState(() => (localStorage.getItem('paper-width') === '58' ? 58 : 80))
  const paper = useRef(null)
  // Generate a roll-length PDF page from the actual wrapped lines, including
  // the footer. Native printer drivers may override the page size.
  useLayoutEffect(() => {
    const page = document.createElement('style')
    document.head.append(page)
    function measure() {
      const height = Math.ceil((paper.current.getBoundingClientRect().height * 25.4) / 96) + 3
      page.textContent = '@page {size: ' + width + 'mm ' + Math.max(70, height) + 'mm; margin:0}'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(paper.current)
    return () => {
      observer.disconnect()
      page.remove()
    }
  }, [width])
  const shop = b.business
  return (
    <>
      <div className="receiptControls split">
        <label>
          Paper width
          <select
            value={width}
            onChange={(e) => {
              select(Number(e.target.value))
              localStorage.setItem('paper-width', e.target.value)
            }}
          >
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </select>
        </label>
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          Print / Save PDF
        </button>
      </div>
      <div className="preview">
        <article ref={paper} className={'receipt roll' + width}>
          <div className="merchant">
            <h2>{shop.name}</h2>
            {shop.address && <div>{shop.address}</div>}
            {shop.phone && <div>{shop.phone}</div>}
          </div>
          <div className="receiptHead">
            {!b.items.length ? 'Full return' : b.returns?.length ? 'Revised receipt' : 'Sales receipt'}
          </div>
          <div className="ticketRow">
            <b>{b.billId}</b>
          </div>
          <div className="ticketRow">
            <span>{dateLabel(b.createdAt)}</span>
            <span>
              {new Date(b.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <div className="buyer">
            Customer <b>{b.customer}</b>
          </div>
          {b.items.length > 0 && (
            <div className="ticketRow detail">
              <span>Item / Qty × Rate</span>
              <span>INR</span>
            </div>
          )}
          {b.items.map((item, i) => (
            <div key={i} className="lineItem">
              <b>{item.name}</b>
              <div className="ticketRow">
                <span>
                  {item.qty} × {amount(item.unitPrice)}
                </span>
                <b>{amount(item.total)}</b>
              </div>
            </div>
          ))}
          <div className="receiptTotal">
            <div className="ticketRow">
              <span>Subtotal</span>
              <span>{amount(b.subTotal)}</span>
            </div>
            <div className="ticketRow">
              <span>Tax ({b.taxRate}%)</span>
              <span>{amount(b.taxAmount)}</span>
            </div>
            <div className="ticketRow grand">
              <b>Total</b>
              <b>₹{amount(b.totalAmount)}</b>
            </div>
            <div className="ticketRow">
              <span>
                {b.items.length} {b.items.length === 1 ? 'item' : 'items'}
              </span>
              <span>
                {b.items.reduce((n, r) => n + r.qty, 0)}{' '}
                {b.items.length === 1 && b.items[0].qty === 1 ? 'unit' : 'units'}
              </span>
            </div>
          </div>
          {b.returns?.map((entry, i) => (
            <section className="returnEntry" key={i}>
              <div className="ticketRow">
                <b>Returned items</b>
                <span>{dateLabel(entry.createdAt)}</span>
              </div>
              {entry.items.map((item) => (
                <div key={item.productId}>
                  {item.qty} × {item.name} @ ₹{amount(item.unitPrice)}
                </div>
              ))}
              <div className="ticketRow">
                <span>Previous total</span>
                <span>₹{amount(entry.previousTotal)}</span>
              </div>
              <div className="ticketRow">
                <span>Revised total</span>
                <span>₹{amount(entry.newTotal)}</span>
              </div>
              <div className="ticketRow">
                <b>{entry.credit < 0 ? 'Bill increase' : 'Bill reduction'}</b>
                <b>₹{amount(Math.abs(entry.credit))}</b>
              </div>
            </section>
          ))}
          <footer>
            <strong>{shop.footer || 'Thank you for shopping with us!'}</strong>
            <QRCodeSVG value={b.billId} title="Invoice number" size={70} marginSize={2} level="M" />
            <div>{b.billId}</div>
            <div className="credit">InventoBill</div>
          </footer>
        </article>
      </div>
      <div className="end">
        <Link className="btn" to={'/billing/' + b.id}>
          <Pencil />
          Edit
        </Link>
        <Link className="btn" to="/billing">
          <Plus />
          New invoice
        </Link>
      </div>
    </>
  )
}
