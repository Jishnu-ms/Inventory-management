import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import {
  LayoutDashboard,
  Package,
  Users,
  UserRoundCog,
  Truck,
  ReceiptText,
  ShoppingCart,
  Settings,
  Menu,
  Search,
  Bell,
  X,
  LogOut,
  Store,
  CheckCircle2,
} from 'lucide-react'
import { auth, db } from './firebase'
import { cloud } from './data/cloud'
import { demoWorkspace } from './data/demo'
import { kinds, matches, stock } from './data/domain'
import { Avatar, Brand, Modal, SearchField, Empty } from './ui'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Records from './pages/Records'
import { Billing, History } from './pages/Billing'

const nav = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/products', 'Products', Package],
  ['/billing', 'Billing', ShoppingCart],
  ['/invoices', 'Invoices', ReceiptText],
  ['/customers', 'Customers', Users],
  ['/suppliers', 'Suppliers', Truck],
  ['/staff', 'Staff', UserRoundCog],
  ['/settings', 'Settings', Settings],
]

export default function App() {
  const [user, setUser] = useState(undefined)
  const [demo, setDemo] = useState(false)
  const navigate = useNavigate()
  useEffect(
    () =>
      onAuthStateChanged(auth, (account) => {
        setUser(account)
        if (account) setDemo(false)
      }),
    [],
  )
  async function logout() {
    if (!demo) await signOut(auth)
    setDemo(false)
    navigate('/', { replace: true })
  }
  if (user === undefined)
    return (
      <div className="loading">
        <Brand />
      </div>
    )
  if (!user && !demo)
    return (
      <Auth
        onDemo={() => {
          navigate('/')
          setDemo(true)
        }}
      />
    )
  return <Session key={demo ? 'demo' : user.uid} user={user} demo={demo} logout={logout} />
}
function Session({ user, demo, logout }) {
  const api = useMemo(() => (demo ? demoWorkspace() : cloud(db, user.uid)), [demo, user])
  const [data, update] = useState({})
  const [failure, fail] = useState('')
  const [attempt, retry] = useState(0)
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const listener = () => setOffline(!navigator.onLine)
    window.addEventListener('online', listener)
    window.addEventListener('offline', listener)
    return () => {
      window.removeEventListener('online', listener)
      window.removeEventListener('offline', listener)
    }
  }, [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      if (active) fail('Connection timed out. Check your network and retry.')
    }, 20000)
    const ready = new Set()
    const stop = api.watch(
      (kind, value) => {
        if (!active) return
        ready.add(kind)
        if (ready.size === kinds.length + 1) {
          clearTimeout(timer)
          fail('')
        }
        update((d) => ({
          ...d,
          [kind]: Array.isArray(value) ? value.sort((a, b) => b.createdAt - a.createdAt) : value,
        }))
      },
      (err) => {
        clearTimeout(timer)
        active = false
        fail(
          err.code === 'permission-denied'
            ? 'Access denied. Check the deployed Firestore workspace rules.'
            : 'Could not load your workspace. Please try again.',
        )
      },
    )
    return () => {
      active = false
      clearTimeout(timer)
      stop()
    }
  }, [api, attempt])
  if (failure)
    return (
      <div className="loading">
        <Brand />
        <p role="alert">{failure}</p>
        <button
          onClick={() => {
            fail('')
            update({})
            retry(attempt + 1)
          }}
        >
          Retry
        </button>
        <button onClick={logout}>Sign out</button>
      </div>
    )
  if (Object.keys(data).length <= kinds.length)
    return (
      <div className="loading">
        <Brand />
        Opening workspace…
      </div>
    )
  if (!data.profile) return <Auth api={api} logout={logout} />
  return (
    <Shell
      data={data}
      api={api}
      logout={logout}
      demo={demo}
      email={user?.email}
      offline={!demo && offline}
    />
  )
}

function Finder({ data, close }) {
  const [q, search] = useState('')
  const results = [
    ...nav.map(([to, name]) => ({ to, name, type: 'Page' })),
    ...kinds
      .filter((k) => k !== 'supplies')
      .flatMap((kind) =>
        data[kind].map((r) => ({
          type: kind === 'bills' ? 'Invoice' : kind,
          name: r.name || r.billId,
          extra: r.sku || r.phone || r.customer,
          to:
            kind === 'products'
              ? '/edit-product/' + r.id
              : kind === 'bills'
                ? '/invoices/' + r.id
                : '/' + kind + '?q=' + encodeURIComponent(r.name),
        })),
      ),
  ]
  const filtered = results.filter((r) => matches(q, r.name, r.extra)).slice(0, 10)
  return (
    <Modal title="Search workspace" close={close}>
      <SearchField autoFocus value={q} set={search} placeholder="Products, invoices, people or pages" />
      <div className="resultList">
        {filtered.map((r) => (
          <Link onClick={close} key={r.to + r.extra} to={r.to}>
            {r.name}
            <small>
              {r.type} {r.extra}
            </small>
          </Link>
        ))}
        {!filtered.length && <Empty title="No matches" />}
      </div>
    </Modal>
  )
}

function Shell({ data, api, logout, email, demo, offline }) {
  const [menu, open] = useState(false)
  const [finding, find] = useState(false)
  const [message, notify] = useState('')
  const loc = useLocation()
  const alerts = data.products.filter((p) => stock(p) !== 'In stock').length
  useEffect(() => {
    open(false)
    window.scrollTo(0, 0)
  }, [loc])
  useEffect(() => {
    function hotkey(e) {
      if (e.key === 'Escape') open(false)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) find(true)
      }
    }
    window.addEventListener('keydown', hotkey)
    return () => window.removeEventListener('keydown', hotkey)
  }, [])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(''), 2800)
      return () => clearTimeout(id)
    }
  }, [message])
  const props = { data, api, notify }
  return (
    <div className="app">
      {menu && <button aria-label="Close navigation" className="shade" onClick={() => open(false)} />}
      <aside className={menu ? 'open' : ''}>
        <div className="split">
          <Brand />
          <button className="icon mobile" aria-label="Close menu" onClick={() => open(false)}>
            <X />
          </button>
        </div>
        <Link to="/settings" className="workspace">
          <span className="thumb blue">
            <Store />
          </span>
          <div>
            <b>{data.profile.name}</b>
            <small>{demo ? 'Demo workspace' : 'Private workspace'}</small>
          </div>
        </Link>
        <nav>
          {nav.map(([to, label, Icon], i) => (
            <div key={to}>
              {[0, 4, 7].includes(i) && (
                <h3>{i === 0 ? 'Workspace' : i === 4 ? 'People' : 'Account'}</h3>
              )}
              <NavLink to={to} onClick={() => open(false)}>
                <Icon />
                {label}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="account">
          <Avatar name={email || 'Demo user'} />
          <div>
            <b>{demo ? 'Demo user' : 'Owner'}</b>
            <small>{email || 'Sample data only'}</small>
          </div>
          <button
            title={demo ? 'Exit demo' : 'Sign out'}
            aria-label={demo ? 'Exit demo' : 'Sign out'}
            className="icon"
            onClick={logout}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button className="icon mobile" aria-label="Open navigation" onClick={() => open(true)}>
            <Menu />
          </button>
          <button className="finder" onClick={() => find(true)}>
            <Search /> Search<span> workspace...</span>
            <kbd>Ctrl K</kbd>
          </button>
          {demo && (
            <button className="demoFlag" title="Changes reset when you leave" onClick={logout}>
              Exit demo <LogOut />
            </button>
          )}
          <Link
            className="icon alerts"
            aria-label={alerts + ' stock alerts'}
            to="/products?stock=alerts"
          >
            <Bell />
            {alerts > 0 && <i />}
          </Link>
          <Link to="/settings" aria-label="Workspace settings">
            <Avatar name={data.profile.name} />
          </Link>
        </header>
        {offline && <div role="alert">Offline. Reconnect before saving changes.</div>}
        <div className="content">
          <Routes>
            <Route path="/" element={<Dashboard data={data} />} />
            {[
              'products',
              'customers',
              'suppliers',
              'staff',
              'settings',
              'add-product',
              'edit-product/:id',
            ].map((path) => (
              <Route
                key={path}
                path={'/' + path}
                element={
                  <Records
                    key={loc.key}
                    kind={path.includes('product') ? 'products' : path}
                    {...props}
                  />
                }
              />
            ))}
            <Route path="/billing/:id?" element={<Billing key={loc.pathname} {...props} />} />
            <Route path="/invoices/:id?" element={<History {...props} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      {finding && <Finder data={data} close={() => find(false)} />}
      {message && (
        <div role="status" className="toast">
          <CheckCircle2 />
          {message}
        </div>
      )}
    </div>
  )
}
