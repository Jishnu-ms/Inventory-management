import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, Plus, ScanLine, Undo2 } from 'lucide-react'
import { money } from '../data/domain'
import { createScanGate } from '../data/scanGate'
import { Modal } from '../ui'
import './scanner.css'

// Keep one video stream while the cart, stock and feedback change.
function Camera({ onRead, onError }) {
  const id = useId()
  const surface = useRef(null)
  const callbacks = useRef(null)
  useLayoutEffect(() => {
    callbacks.current = { onRead, onError }
  })
  useEffect(() => {
    let active = true
    const gate = createScanGate()
    const container = surface.current
    const start = import('html5-qrcode')
      .then(async ({ Html5Qrcode }) => {
        if (!active) return
        const reader = new Html5Qrcode(id)
        await reader.start(
          { facingMode: 'environment' },
          { fps: 8 },
          (value) => {
            if (active) callbacks.current.onRead(value, gate)
          },
          () => {
            if (active) gate.miss()
          },
        )
        return reader
      })
      .catch(() => {
        if (active) callbacks.current.onError()
      })
    return () => {
      active = false
      // Closing during a permission prompt must also stop a late stream.
      start.then(async (reader) => {
        const video = container.querySelector('video')
        const stream = video?.srcObject
        // The library starts playback asynchronously. Removing the video before
        // playback begins would interrupt its pending play() promise.
        if (reader && video && !reader.isScanning) {
          await new Promise((resolve) => {
            video.addEventListener('playing', resolve, { once: true })
            setTimeout(resolve, 500)
          })
        }
        try {
          if (reader) {
            await reader.stop()
            return
          }
        } catch {
          // Fall back to releasing tracks directly if the reader failed to stop.
        }
        stream?.getTracks().forEach((track) => track.stop())
      })
    }
  }, [id])
  return <div id={id} ref={surface} className="scanCamera" />
}

export default function Scanner({ find, add, undo, units, total, close }) {
  const [result, setResult] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  function addOne(product) {
    const next = add(product)
    if (next.error) {
      setResult({ error: next.error })
    } else {
      setResult({ product, qty: next.qty })
    }
  }
  function read(value, gate) {
    const product = find(value)
    if (!gate.read(product ? 'product:' + product.id : 'unknown:' + value)) return
    if (!product) {
      setResult({ error: 'Unrecognized code. Try a product in this workspace.' })
      return
    }
    addOne(product)
  }
  function undoLast() {
    if (!undo(result.product.id)) {
      setResult({ error: 'Stock changed. Review the quantity in Billing.' })
      return
    }
    setResult({ undone: result.product.name })
  }
  const success = result?.product
  const message = result?.error
    ? 'Item not added'
    : success
      ? 'Item added'
      : result?.undone
        ? 'Item removed'
        : 'Ready to scan'
  return (
    <Modal title="Scan products" close={close}>
      <div className="scanSession">
        {unavailable ? (
          <div className="cameraFailure">
            <p role="alert">
              Camera unavailable. Allow camera access on HTTPS or enter the SKU in Billing.
            </p>
            <button onClick={() => setUnavailable(false)}>Try again</button>
          </div>
        ) : (
          <>
            <div className="finderFrame">
              <Camera onRead={read} onError={() => setUnavailable(true)} />
              <div className="scanCorners" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div
              className={'scanResult ' + (result?.error ? 'failed' : success ? 'added' : '')}
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {result?.error ? (
                <CircleAlert />
              ) : success ? (
                <CheckCircle2 key={success.id + '/' + result.qty} />
              ) : (
                <ScanLine />
              )}
              <div>
                <b>{message}</b>
                <span>
                  {result?.error ||
                    (success
                      ? success.name + ' · Qty ' + result.qty
                      : result?.undone || 'Show one QR code or barcode at a time.')}
                </span>
              </div>
            </div>
            <div className="scanActions">
              <button disabled={!success} onClick={undoLast}>
                <Undo2 />
                Undo
              </button>
              <button disabled={!success} onClick={() => addOne(success)}>
                <Plus />
                Add one more
              </button>
            </div>
            <p className="scanHint">
              To scan the same item again, move the code out of view for a second.
            </p>
          </>
        )}
        <div className="split scanFooter">
          <div>
            <small>
              Current bill · {units} {units === 1 ? 'unit' : 'units'}
            </small>
            <b>{total === undefined ? 'Check total' : money(total)}</b>
          </div>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
