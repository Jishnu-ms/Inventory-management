import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  Package,
  Boxes,
  IndianRupee,
  Tags,
  ReceiptText,
  CalendarDays,
} from 'lucide-react'
import { day, money, stock, dateLabel } from '../data/domain'
import { Heading, Empty, Thumb } from '../ui'

function Sales({ bills }) {
  const [period, choose] = useState(7)
  const [hover, focus] = useState(null)
  const dates = Array.from({ length: period }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i - period + 1)
    return d
  })
  const sums = new Map()
  for (const b of bills) {
    const d = day(b.createdAt)
    sums.set(d, (sums.get(d) || 0) + Math.round(b.totalAmount * 100))
  }
  const values = dates.map((d) => (sums.get(day(d)) || 0) / 100)
  const high = Math.max(...values)
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(high || 1)) - 1)
  const top = Math.ceil(high / 4 / unit) * 4 * unit
  const points = values.map((v, i) => [(i * 600) / (period - 1), 160 - (v * 160) / top])
  const path = points.reduce((s, [x, y], i) => {
    if (!i) return 'M0 ' + y
    const [x0, y0] = points[i - 1],
      m = (x + x0) / 2
    return s + ' C' + m + ' ' + y0 + ' ' + m + ' ' + y + ' ' + x + ' ' + y
  }, '')
  const label = (i) =>
    dates[i].toLocaleDateString(
      'en-IN',
      period === 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' },
    )
  return (
    <section className="panel sales">
      <div className="split">
        <h2>Sales overview</h2>
        <label className="range">
          <CalendarDays />
          <select
            aria-label="Sales period"
            value={period}
            onChange={(e) => {
              choose(+e.target.value)
              focus(null)
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </label>
      </div>
      <strong className="amount">{money(values.reduce((a, b) => a + b, 0).toFixed(2))}</strong>
      <small>Invoiced sales including tax</small>
      {!high ? (
        <Empty icon={ReceiptText} title="No sales in this period">
          <Link className="link" to="/billing">
            Create an invoice <ArrowRight />
          </Link>
        </Empty>
      ) : (
        <div className="graph">
          <div className="axis">
            {[4, 3, 2, 1, 0].map((i) => (
              <span key={i}>
                {new Intl.NumberFormat('en-GB', {
                  notation: 'compact',
                  maximumFractionDigits: 1,
                }).format((top * i) / 4)}
              </span>
            ))}
          </div>
          <div className="lineChart">
            <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#4969ff" stopOpacity=".24" />
                  <stop offset="1" stopColor="#4969ff" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {[0, 40, 80, 120, 160].map((y) => (
                <path key={y} d={'M0 ' + y + 'h600'} stroke="var(--line)" strokeDasharray="4 4" />
              ))}
              <path d={path + ' V160H0Z'} fill="url(#fill)" />
              <path
                d={path}
                fill="none"
                stroke="var(--blue)"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {points.map(([x, y], i) => (
              <button
                key={i}
                style={{ left: x / 6 + '%', top: y / 1.6 + '%' }}
                className={'point ' + (period > 7 ? 'tiny' : '')}
                aria-label={dateLabel(dates[i]) + ' ' + money(values[i])}
                onFocus={() => focus(i)}
                onBlur={() => focus(null)}
                onMouseEnter={() => focus(i)}
                onMouseLeave={() => focus(null)}
              >
                {hover === i && (
                  <span style={{ left: i === 0 ? 0 : 'auto', right: i === period - 1 ? 0 : 'auto' }}>
                    {label(i)} · {money(values[i])}
                  </span>
                )}
              </button>
            ))}
            <div className="dates">
              {points.map(
                ([x], i) =>
                  (period === 7 || [0, 7, 14, 21, 29].includes(i)) && (
                    <span style={{ left: x / 6 + '%' }} key={i}>
                      {label(i)}
                    </span>
                  ),
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
const colors = ['#385af6', '#23beac', '#9770f8', '#ffb853', '#f37a83', '#4c9fee']
function Categories({ products }) {
  const counts = new Map()
  for (const p of products) {
    const key = p.category || 'Uncategorized'
    const group = counts.get(key) || { name: key, n: 0, value: 0 }
    group.n++
    group.value += p.price * p.quantity
    counts.set(key, group)
  }
  const groups = [...counts.values()].sort((a, b) => b.n - a.n)
  let start = 0
  const gradient = groups
    .map(({ n }, i) => {
      const end = start + (n / products.length) * 100
      const segment =
        colors[i % colors.length] +
        ' ' +
        start +
        '% ' +
        (end - Math.min(0.5, (end - start) / 6)) +
        '%, white 0 ' +
        end +
        '%'
      start = end
      return segment
    })
    .join(',')
  return (
    <section className="panel categories">
      <div className="split">
        <h2>Product categories</h2>
        <Link to="/products" className="link" aria-label="All products">
          <ArrowUpRight />
        </Link>
      </div>
      {!groups.length ? (
        <Empty title="No categories yet">
          <Link className="link" to="/add-product">
            Add your first product
          </Link>
        </Empty>
      ) : (
        <>
          <div className="ring" style={{ background: 'conic-gradient(' + gradient + ')' }}>
            <div>
              <b>{products.length}</b>
              <small>Products</small>
            </div>
          </div>
          <div className="legend">
            {groups.map(({ name, n, value }, i) => (
              <Link
                title={name + ' · ' + money(value)}
                key={name}
                to={'/products?category=' + encodeURIComponent(name)}
              >
                <i style={{ background: colors[i % colors.length] }} />
                <span>{name}</span>
                <b>{n}</b>
                <small>{money(value)}</small>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
export default function Dashboard({ data: { products, bills } }) {
  const units = products.reduce((n, p) => n + p.quantity, 0)
  const value = products.reduce((n, p) => n + p.quantity * Math.round(p.price * 100), 0) / 100
  const alerts = products.filter((p) => stock(p) !== 'In stock').sort((a, b) => a.quantity - b.quantity)
  const out = alerts.filter((p) => !p.quantity).length
  return (
    <>
      <Heading
        title="Dashboard"
        subtitle={new Date().toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
      >
        <Link className="btn" to="/add-product">
          <Plus />
          Add product
        </Link>
        <Link className="btn primary" to="/billing">
          <ReceiptText />
          New invoice
        </Link>
      </Heading>
      <div className="metrics">
        {[
          ['Total products', products.length, Package, 'blue'],
          ['Stock on hand', units.toLocaleString('en-IN'), Boxes, 'teal'],
          ['Inventory value', money(value), IndianRupee, 'purple'],
          ['Avg. unit price', money(units ? value / units : 0), Tags, 'gold'],
        ].map(([label, count, Icon, tone]) => (
          <Link to="/products" className="panel metric" key={label}>
            <div className="row">
              <span className={'thumb ' + tone}>
                <Icon />
              </span>
              {label}
            </div>
            <strong>{count}</strong>
          </Link>
        ))}
      </div>
      <div className="dashGrid">
        <Sales bills={bills} />
        <Categories products={products} />
        <section className="panel">
          <div className="split">
            <h2>Recent invoices</h2>
            <Link className="link" to="/invoices">
              View all <ArrowRight />
            </Link>
          </div>
          {bills.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.slice(0, 5).map((b) => (
                    <tr key={b.id}>
                      <td>
                        <Link className="link" to={'/invoices/' + b.id}>
                          {b.billId}
                        </Link>
                      </td>
                      <td>{b.customer}</td>
                      <td>{dateLabel(b.createdAt)}</td>
                      <td>
                        <b>{money(b.totalAmount)}</b>
                        {!b.items.length && <small>Returned</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No invoices yet" />
          )}
        </section>
        <section className="panel">
          <div className="split">
            <h2>Stock alerts</h2>
            <Link className="link" to="/products?stock=alerts">
              View all <ArrowRight />
            </Link>
          </div>
          <div className="actions filters">
            <Link className="pill gold" to="/products?stock=Low+stock">
              {alerts.length - out} low stock
            </Link>
            <Link className="pill red" to="/products?stock=Out+of+stock">
              {out} out of stock
            </Link>
          </div>
          {alerts.length ? (
            alerts.slice(0, 4).map((p) => (
              <Link key={p.id} to={'/edit-product/' + p.id} className="item">
                <Thumb product={p} />
                <div>
                  <b>{p.name}</b>
                  <small>{p.sku}</small>
                </div>
                <span className={'pill ' + (p.quantity ? 'gold' : 'red')}>{p.quantity} left</span>
              </Link>
            ))
          ) : (
            <Empty title="No stock alerts" />
          )}
        </section>
      </div>
      <section className="panel">
        <div className="split">
          <h2>Recent products</h2>
          <Link className="link" to="/products">
            View all <ArrowRight />
          </Link>
        </div>
        <div className="recent">
          {products.slice(0, 8).map((p) => (
            <Link key={p.id} className="item" to={'/edit-product/' + p.id}>
              <Thumb product={p} />
              <div>
                <b>{p.name}</b>
                <small>
                  {p.category} · {p.quantity} units · {money(p.price)}
                </small>
              </div>
            </Link>
          ))}
        </div>
        {!products.length && <Empty title="No products yet" />}
      </section>
    </>
  )
}
