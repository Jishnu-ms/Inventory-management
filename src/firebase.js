import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

const env = import.meta.env
const local = env.DEV && env.VITE_EMULATORS === 'true'
const app = initializeApp(
  local
    ? { apiKey: 'demo-key', projectId: 'demo-inventobill' }
    : {
        apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyCOd19Dmm7wwwByHFfiHKfQt80I0zU9b-o',
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'billing-6129a.firebaseapp.com',
        projectId: env.VITE_FIREBASE_PROJECT_ID || 'billing-6129a',
        appId: env.VITE_FIREBASE_APP_ID || '1:936096873591:web:20f1a0717c010c0054da72',
      },
)
export const db = getFirestore(app)
export const auth = getAuth(app)
if (local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
