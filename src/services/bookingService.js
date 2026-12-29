import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../firebase'
import { normalizeDogName, normalizePhone } from './dogService'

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
  isOpen,
  startTime,
  endTime,
  manualStatus = 'auto',
}) {
  const ref = doc(db, AVAILABLE_DAYS_COL, date)
  const effectiveIsOpen =
    typeof isOpen === 'boolean' ? isOpen : manualStatus !== 'closed'

  await setDoc(
    ref,
    {
      date,
      isOpen: effectiveIsOpen,
      active: effectiveIsOpen,
      startTime: startTime || '09:00',
      endTime: endTime || '17:00',
      manualStatus,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
}

export async function removeAvailableDay(date) {
  const ref = doc(db, AVAILABLE_DAYS_COL, date)
  await deleteDoc(ref)
}

export async function createBooking({
  date,
  serviceId = '',
  serviceName,
  startTime,
  time,
  endTime,
  durationMinutes,
  ownerName = '',
  dogName,
  breed = '',
  phone,
  source = 'Online',
  notes = '',
}) {
  const effectiveStartTime = startTime || time
  const safeId = `${date}_${effectiveStartTime.replace(':', '-')}`
  const bookingRef = doc(db, BOOKINGS_COL, safeId)
  const dayRef = doc(db, AVAILABLE_DAYS_COL, date)

  await runTransaction(db, async (transaction) => {
    const daySnap = await transaction.get(dayRef)
    if (daySnap.exists()) {
      const dayData = daySnap.data()
      const isOpen =
        typeof dayData.isOpen === 'boolean'
          ? dayData.isOpen
          : dayData.active !== false
      if (!isOpen || dayData.manualStatus === 'closed' || dayData.manualStatus === 'full') {
        throw new Error('Wybrany dzień nie jest już dostępny do rezerwacji online.')
      }
    }

    const existingBooking = await transaction.get(bookingRef)
    if (existingBooking.exists()) {
      throw new Error('Ta godzina została właśnie zajęta przez kogoś innego.')
    }

    transaction.set(bookingRef, {
      date,
      serviceId: (serviceId || '').trim(),
      serviceName: (serviceName || '').trim(),
      time: effectiveStartTime,
      startTime: effectiveStartTime,
      endTime,
      durationMinutes: Number(durationMinutes) || 150,
      ownerName: ownerName.trim(),
      dogName: dogName.trim(),
      breed: (breed || '').trim(),
      phone: phone.trim(),
      normalizedPhone: normalizePhone(phone),
      normalizedDogName: normalizeDogName(dogName),
      source,
      notes: notes.trim(),
      visitFlags: {
        severeMatting: false,
        shortCutConsent: false,
        fleasTicks: false,
      },
      visitNotes: '',
      createdAt: serverTimestamp(),
    })
  })

  return safeId
}

export async function createAdminBooking({
  date,
  serviceId = '',
  serviceName,
  startTime,
  endTime,
  durationMinutes,
  ownerName = '',
  dogName,
  breed = '',
  phone,
  source = 'Telefon',
  notes = '',
  dogId = '',
  visitFlags = null,
  visitNotes = '',
}) {
  const docRef = await addDoc(collection(db, BOOKINGS_COL), {
    date,
    serviceId: (serviceId || '').trim(),
    serviceName: (serviceName || '').trim(),
    time: startTime,
    startTime,
    endTime,
    durationMinutes: Number(durationMinutes) || 150,
    ownerName: ownerName.trim(),
    dogName: dogName.trim(),
    breed: (breed || '').trim(),
    phone: phone.trim(),
    normalizedPhone: normalizePhone(phone),
    normalizedDogName: normalizeDogName(dogName),
    source,
    notes: notes.trim(),
    ...(dogId ? { dogId } : {}),
    visitFlags: {
      severeMatting: Boolean(visitFlags?.severeMatting),
      shortCutConsent: Boolean(visitFlags?.shortCutConsent),
      fleasTicks: Boolean(visitFlags?.fleasTicks),
    },
    visitNotes: (visitNotes || '').trim(),
    createdAt: serverTimestamp(),
  })
  return docRef.id
}

export async function updateAdminBooking(
  bookingId,
  {
    date,
    serviceId = '',
    serviceName,
    startTime,
    endTime,
    durationMinutes,
    ownerName = '',
    dogName,
    breed = '',
    phone,
    source = 'Telefon',
    notes = '',
    dogId = '',
    visitFlags = null,
    visitNotes = '',
  }
) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  const payload = {
    date,
    serviceId: (serviceId || '').trim(),
    serviceName: (serviceName || '').trim(),
    time: startTime,
    startTime,
    endTime,
    durationMinutes: Number(durationMinutes) || 150,
    ownerName: ownerName.trim(),
    dogName: dogName.trim(),
    breed: (breed || '').trim(),
    phone: phone.trim(),
    normalizedPhone: normalizePhone(phone),
    normalizedDogName: normalizeDogName(dogName),
    source,
    notes: notes.trim(),
    updatedAt: serverTimestamp(),
  }
  if (dogId) {
    payload.dogId = dogId
  }
  if (visitFlags) {
    payload.visitFlags = {
      severeMatting: Boolean(visitFlags.severeMatting),
      shortCutConsent: Boolean(visitFlags.shortCutConsent),
      fleasTicks: Boolean(visitFlags.fleasTicks),
    }
  }
  if (typeof visitNotes === 'string') {
    payload.visitNotes = visitNotes.trim()
  }
  await updateDoc(ref, payload)
}

export async function updateBookingVisitDetails(
  bookingId,
  { visitFlags, visitNotes, dogId }
) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  const payload = {
    updatedAt: serverTimestamp(),
  }
  if (visitFlags !== undefined) {
    payload.visitFlags = {
      severeMatting: Boolean(visitFlags?.severeMatting),
      shortCutConsent: Boolean(visitFlags?.shortCutConsent),
      fleasTicks: Boolean(visitFlags?.fleasTicks),
    }
  }
  if (visitNotes !== undefined) {
    payload.visitNotes = (visitNotes || '').trim()
  }
  if (dogId) {
    payload.dogId = dogId
  }
  await updateDoc(ref, payload)
}

export async function deleteBooking(bookingId) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  await deleteDoc(ref)
}
