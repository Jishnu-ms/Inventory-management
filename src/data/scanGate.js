// The same sticker can produce both a QR result and a barcode result.
// Match by product, and require a sustained gap before counting it again.
export function createScanGate() {
  let last = null
  let lastSeen = 0
  let misses = 0
  return {
    read(key, now = performance.now()) {
      const fresh = key !== last
      last = key
      lastSeen = now
      misses = 0
      return fresh
    },
    miss(now = performance.now()) {
      if (last !== null && ++misses >= 4 && now - lastSeen >= 800) last = null
    },
  }
}
