import { useEffect, useRef } from 'react'
import {
  Package,
  X,
  Search,
  Headphones,
  Cable,
  LampDesk,
  Notebook,
  Cpu,
  ShoppingBag,
  Shirt,
  Box,
} from 'lucide-react'
export function Brand() {
  return (
    <div className="brand">
      <img width="36" src="/mark.svg" alt="" />
      InventoBill
    </div>
  )
}
export function Modal({ title, close, children, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="split dialogHead">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Empty({ title, children, icon: Icon = Package }) {
  return (
    <div className="empty">
      <Icon />
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function Heading({ title, subtitle, children }) {
  return (
    <div className="heading split">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function SearchField({ value, set, placeholder, autoFocus, onKeyDown }) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoFocus={autoFocus}
        onKeyDown={onKeyDown}
      />
    </label>
  )
}
export function Thumb({ product: p }) {
  const [Icon, tone] = new Map([
    ['Audio', [Headphones, 'purple']],
    ['Accessories', [Cable, 'blue']],
    ['Workspace', [LampDesk, 'teal']],
    ['Stationery', [Notebook, 'gold']],
    ['Electronics', [Cpu, 'blue']],
    ['Clothing', [Shirt, 'purple']],
    ['Grocery', [ShoppingBag, 'teal']],
  ]).get(p.category) || [Box, 'blue']
  return p.image && /^data:image\/(jpeg|png|webp);base64,/.test(p.image) ? (
    <img className="thumb" src={p.image} alt="" />
  ) : (
    <span className={'thumb ' + tone}>
      <Icon />
    </span>
  )
}
export function Avatar({ name }) {
  return (
    <span className="avatar">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Pager({ count, page, set, limit = 12 }) {
  return (
    count > limit && (
      <div className="split pager">
        <span>
          {page * limit + 1}–{Math.min(count, (page + 1) * limit)} of {count}
        </span>
        <div className="actions">
          <button disabled={!page} onClick={() => set(page - 1)}>
            Previous
          </button>
          <button disabled={(page + 1) * limit >= count} onClick={() => set(page + 1)}>
            Next
          </button>
        </div>
      </div>
    )
  )
}
