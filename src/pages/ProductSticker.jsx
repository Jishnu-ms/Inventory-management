import { useState } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Printer } from 'lucide-react'
import { Modal } from '../ui'
import { money } from '../data/domain'
import { stickerEncoding } from '../data/labels'
import './sticker.css'

const formats = { compact: [50, 30], large: [60, 40] }
function Sticker({ product, shop, encoding, format }) {
  const { bits, value } = encoding
  // One vector path with an unprinted quiet zone on both ends.
  const bars = Array.from(
    bits.matchAll(/1+/g),
    ({ index, 0: run }) => 'M' + index + ' 0h' + run.length + 'v1H' + index + 'Z',
  ).join('')
  const price = money(product.mrp)
  return (
    <article className={'sticker ' + format}>
      <div className="stickerTop">
        <span>{shop}</span>
        {product.expiryDate && <span>EXP {product.expiryDate.split('-').reverse().join('/')}</span>}
      </div>
      <div className="stickerInfo">
        <div className="stickerDetails">
          <div className="stickerName">{product.name}</div>
          <div className={'stickerPrice ' + (price.length > 11 ? 'tight' : '')}>
            MRP <strong>{price}</strong>
          </div>
        </div>
        <QRCodeSVG value={value} level="M" marginSize={4} title="Product QR code" />
      </div>
      <svg
        className="bars"
        viewBox={'-10 0 ' + (bits.length + 20) + ' 1'}
        preserveAspectRatio="none"
        role="img"
        aria-label={'Code 128 ' + value}
      >
        <path fill="#000" d={bars} />
      </svg>
      <div className="stickerBottom">
        {value !== product.sku && <span>SKU {product.sku}</span>}
        <span>
          {value === product.sku ? 'SKU ' : ''}
          {value}
        </span>
      </div>
    </article>
  )
}

function Prepare({ product, api, close }) {
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function prepare(e) {
    e.preventDefault()
    const mrp = Number(new FormData(e.currentTarget).get('mrp'))
    wait(true)
    try {
      await api.save('products', { mrp }, product)
    } catch (err) {
      fail(err.message)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title="Set up product label" close={close}>
      <form onSubmit={prepare}>
        <p>
          Confirm the MRP for {product.name}. This is saved for future labels. The selling price stays at{' '}
          {money(product.price)}.
        </p>
        <label className="mrpField">
          MRP (₹)
          <input
            name="mrp"
            required
            type="number"
            min="0"
            max="99999999"
            step="0.01"
            defaultValue={product.mrp ?? product.price}
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <div className="end">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            Save & preview label
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default function ProductSticker({ product, shop, api, close }) {
  const [format, select] = useState(() =>
    localStorage.getItem('sticker-size') === 'large' ? 'large' : 'compact',
  )
  const [copies, setCopies] = useState('1')
  const encoding = stickerEncoding(product)
  if (product.mrp == null || !encoding) return <Prepare product={product} api={api} close={close} />
  const [width, height] = formats[format]
  const count = Number(copies)
  const valid = Number.isInteger(count) && count >= 1 && count <= 100
  const label = <Sticker product={product} shop={shop} encoding={encoding} format={format} />
  return (
    <Modal title="Product label" close={close}>
      <div className="stickerPreview">{label}</div>
      <form
        className="stickerForm"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) window.print()
        }}
      >
        <div className="formgrid">
          <label>
            Label size
            <select
              value={format}
              onChange={(e) => {
                select(e.target.value)
                localStorage.setItem('sticker-size', e.target.value)
              }}
            >
              {Object.entries(formats).map(([key, [w, h]]) => (
                <option key={key} value={key}>
                  {w} × {h} mm
                </option>
              ))}
            </select>
          </label>
          <label>
            Copies
            <input
              type="number"
              min="1"
              max="100"
              step="1"
              required
              value={copies}
              onChange={(e) => setCopies(e.target.value)}
            />
          </label>
        </div>
        <p>
          Choose {width} × {height} mm paper, 100% scale and no margins. Turn off headers and footers.
          Reprint anytime from Products → Label.
        </p>
        <div className="end">
          <button type="button" onClick={close}>
            Done
          </button>
          <button className="primary" disabled={!valid}>
            <Printer />
            Print / Save PDF
          </button>
        </div>
      </form>
      {createPortal(
        <div className="stickerPages" aria-hidden="true">
          <style>{'@page { size: ' + width + 'mm ' + height + 'mm; margin: 0; }'}</style>
          {Array.from({ length: valid ? count : 1 }, (_, i) => (
            <div key={i} className="stickerPage">
              {label}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </Modal>
  )
}
