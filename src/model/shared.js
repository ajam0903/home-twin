import { useCallback, useEffect, useRef, useState } from 'react'
import { initializeApp } from 'firebase/app'
import { getFirestore, doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { firebaseConfig, ADMIN_UIDS } from '../firebaseConfig.js'

// Shared house data: one Firestore document (homes/orchard) with the room
// notes, the saved measurements and the furniture layout. Everyone who opens
// the app reads it; only the admin's account may write (firestore.rules).
// Each browser keeps a copy, so the app starts with the last data it saw.

// The dev server keeps edits in this browser, for testing without touching
// the shared data; ?shared=1 makes it use the shared document like the live
// site. (It was the other way around, with ?local=1 to opt out, until the dev
// page opened without it and wrote to the shared layout, Dec 13 2026.)
const localOnly = import.meta.env.DEV && !new URLSearchParams(window.location.search).has('shared')
export const sharingEnabled = !!firebaseConfig && !localOnly

const app = sharingEnabled ? initializeApp(firebaseConfig) : null
const db = app ? getFirestore(app) : null
const auth = app ? getAuth(app) : null
const homeRef = () => doc(db, 'homes', 'orchard')

// for other admin-only data (the blueprints)
export const firestore = () => db
// the signed-in user's Firebase token, for the AI helper (worker/), or null
export const adminIdToken = () => auth?.currentUser?.getIdToken() ?? Promise.resolve(null)

export const isAdmin = (user) => !!user && ADMIN_UIDS.includes(user.uid)
export const signInAdmin = () => signInWithPopup(auth, new GoogleAuthProvider())
export const signOutAdmin = () => signOut(auth)

// Replace the given top-level fields (each whole), leaving the others
function writeHome(fields) {
  const clean = JSON.parse(JSON.stringify(fields)) // Firestore refuses undefined values
  return setDoc(homeRef(), { ...clean, updatedAt: serverTimestamp() }, { mergeFields: [...Object.keys(clean), 'updatedAt'] })
}

// The signed-in user and the shared document ({ loaded, data }; data is null
// until the document exists)
export function useSharedHome() {
  const [user, setUser] = useState(null)
  const [home, setHome] = useState({ loaded: !sharingEnabled, data: null, error: null })
  useEffect(() => (auth ? onAuthStateChanged(auth, setUser) : undefined), [])
  useEffect(() => {
    if (!db) return undefined
    return onSnapshot(
      homeRef(),
      (snap) => setHome({ loaded: true, data: snap.exists() ? snap.data() : null, error: null }),
      (error) => {
        console.warn('Shared house data unavailable', error)
        setHome((h) => ({ ...h, loaded: true, error }))
      },
    )
  }, [])
  const admin = isAdmin(user)
  return { user, admin, editable: !sharingEnabled || admin, ...home }
}

// JSON with sorted keys, to compare two copies regardless of key order
const stable = (v) =>
  JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x))

// Edits made before Oct 22 2026 by the signed-in admin never reached the
// shared copy (a bug: the edit functions kept the "can't write" of the first
// render, before sign-in finished). Once per browser, a copy of this
// browser's data that differs from the shared one is kept aside, so the admin
// can still save it (see `unsynced` below).
const checkedKey = (field) => `homeTwin.syncChecked.${field}`
const unsyncedKey = (field) => `homeTwin.unsynced.${field}`
const store = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch {
      // storage unavailable
    }
  },
}

// One shared field. It starts from this browser's copy, follows the shared
// document, and (for the admin) writes edits back a moment after they stop.
// `toShared` turns the value into the document fields to write.
export function useSharedField(shared, field, { load, save, fromShared = (v) => v, toShared = (v) => ({ [field]: v }) }) {
  const initialLocal = useRef(undefined)
  if (initialLocal.current === undefined) initialLocal.current = load()
  const [value, setValue] = useState(initialLocal.current)
  const dirty = useRef(false) // a local edit the server has not confirmed yet
  const generation = useRef(0)
  const timer = useRef(null)
  const latest = useRef(value)
  latest.current = value
  // read when an edit happens: sign-in finishes after the first render
  const canWrite = useRef(false)
  canWrite.current = sharingEnabled && shared.admin

  const [unsynced, setUnsynced] = useState(() => {
    try {
      const kept = JSON.parse(store.get(unsyncedKey(field)))
      // an empty copy (kept by an earlier version of this check) has nothing to save
      return kept && typeof kept === 'object' && Object.keys(kept).length ? kept : null
    } catch {
      return null
    }
  })

  const remote = shared.data?.[field]
  const checked = useRef(false)
  useEffect(() => {
    if (remote === undefined) return
    // once per browser: keep this browser's differing copy aside (see above)
    if (!checked.current && sharingEnabled && !store.get(checkedKey(field))) {
      checked.current = true
      store.set(checkedKey(field), '1')
      const local = initialLocal.current
      // an empty copy has nothing to save (it only predates the shared data)
      const empty = local == null || (typeof local === 'object' && Object.keys(local).length === 0)
      if (!empty && stable(local) !== stable(fromShared(remote, shared.data))) {
        store.set(unsyncedKey(field), JSON.stringify(local))
        setUnsynced(local)
      }
    }
    if (dirty.current) return
    setValue(fromShared(remote, shared.data))
  }, [remote]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => save(value), [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(() => {
    if (!timer.current) return
    clearTimeout(timer.current)
    timer.current = null
    const gen = generation.current
    writeHome(toShared(latest.current))
      .then(() => {
        if (gen === generation.current) dirty.current = false
      })
      .catch((error) => {
        console.warn(`Could not save ${field}`, error)
        dirty.current = false
      })
  }, [field]) // eslint-disable-line react-hooks/exhaustive-deps

  // an edit by this browser (the shared document never comes back through here)
  const edit = useCallback(
    (update) => {
      setValue(update)
      if (!canWrite.current) return
      dirty.current = true
      generation.current++
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 600)
    },
    [flush],
  )

  // don't lose the last keystrokes when the page is closed
  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [flush])

  // Share this browser's copy now (moving local data into the shared document)
  const upload = useCallback(() => writeHome(toShared(latest.current)), []) // eslint-disable-line react-hooks/exhaustive-deps

  // The copy kept aside: save it into the shared one (`merge(shared, kept)`
  // gives the result), or let it go
  const resolveUnsynced = useCallback(
    (merge) => {
      if (merge && unsynced != null) edit((current) => merge(current, unsynced))
      store.set(unsyncedKey(field), null)
      setUnsynced(null)
    },
    [edit, field, unsynced],
  )

  return [value, edit, { missing: shared.loaded && !shared.error && remote === undefined, upload, unsynced, resolveUnsynced }]
}
