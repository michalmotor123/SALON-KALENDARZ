import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { db } from '../firebase'

const AVAILABLE_DAYS_COL = 'availableDays'
const BOOKINGS_COL = 'bookings'

export function subscribeAvailableDays(callback, onError) {
  const q = query(collection(db, AVAILABLE_DAYS_COL), orderBy('date', 'asc'))
  return onSnapshot(
    q,
    (snapshot) => {
      const days = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      callback(days)
    },
    (err) => {
      console.error('Błąd subskrypcji availableDays:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeBookings(callback, onError) {
  const q = query(collection(db, BOOKINGS_COL), orderBy('date', 'asc'))
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      list.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date)
        const aTime = a.startTime || a.time || ''
        const bTime = b.startTime || b.time || ''
        return aTime.localeCompare(bTime)
      })
      callback(list)
    },
    (err) => {
      console.error('Błąd subskrypcji bookings:', err)
      if (onError) onError(err)
    }
  )
}

export async function saveAvailableDay({
  date,
  startTime,
  endTime,
  slotDurationMinutes,
}) {
  const ref = doc(db, AVAILABLE_DAYS_COL, date)
  await setDoc(ref, {
    date,
    startTime,
    endTime,
    slotDurationMinutes: Number(slotDurationMinutes) || 150,
    active: true,
    updatedAt: serverTimestamp(),
  })
}

export async function removeAvailableDay(date) {
  const ref = doc(db, AVAILABLE_DAYS_COL, date)
  await deleteDoc(ref)
}

export async function createBooking({
  date,
  serviceName,
  startTime,
  time,
  endTime,
  durationMinutes,
  ownerName = '',
  dogName,
  phone,
  notes = '',
}) {
  const effectiveStartTime = startTime || time
  const safeId = `${date}_${effectiveStartTime.replace(':', '-')}`
  const bookingRef = doc(db, BOOKINGS_COL, safeId)
  const dayRef = doc(db, AVAILABLE_DAYS_COL, date)

  await runTransaction(db, async (transaction) => {
    const daySnap = await transaction.get(dayRef)
    if (!daySnap.exists()) {
      throw new Error('Wybrany dzień nie jest już dostępny.')
    }

    const existingBooking = await transaction.get(bookingRef)
    if (existingBooking.exists()) {
      throw new Error('Ta godzina została właśnie zajęta przez kogoś innego.')
    }

    transaction.set(bookingRef, {
      date,
      serviceName: (serviceName || '').trim(),
      time: effectiveStartTime,
      startTime: effectiveStartTime,
      endTime,
      durationMinutes: Number(durationMinutes) || 150,
      ownerName: ownerName.trim(),
      dogName: dogName.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
      createdAt: serverTimestamp(),
    })
  })

  return safeId
}

export async function deleteBooking(bookingId) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  await deleteDoc(ref)
}
