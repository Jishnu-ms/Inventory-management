import { collection, doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { kinds } from './domain.js'
import { workspace } from './workspace.js'

export function cloud(db, uid) {
  const root = doc(db, 'workspaces', uid)
  const ref = (key) => (key === 'profile' ? root : doc(root, key))
  function watch(onData, onError) {
    const unsubscribers = ['profile', ...kinds].map((kind) => {
      const profile = kind === 'profile'
      return onSnapshot(
        profile ? root : collection(root, kind),
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata.fromCache && !snap.metadata.hasPendingWrites) return
          const value = profile
            ? (snap.data() ?? null)
            : snap.docs.map((d) => ({ ...d.data(), id: d.id }))
          onData(kind, value)
        },
        onError,
      )
    })
    return () => unsubscribers.forEach((stop) => stop())
  }
  function atomic(operation) {
    return runTransaction(db, (tx) =>
      operation({
        get: async (key) => (await tx.get(ref(key))).data(),
        set: (key, value) => tx.set(ref(key), value),
        delete: (key) => tx.delete(ref(key)),
      }),
    )
  }
  return workspace({ watch, atomic })
}
