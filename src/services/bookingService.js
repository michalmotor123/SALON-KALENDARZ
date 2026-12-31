import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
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
  price = 0,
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
      ...(Number(price) > 0 ? { price: Number(price) } : {}),
      ownerName: ownerName.trim(),
      dogName: dogName.trim(),
      breed: (breed || '').trim(),
      phone: phone.trim(),
      normalizedPhone: normalizePhone(phone),
      normalizedDogName: normalizeDogName(dogName),
      source,
      status: 'scheduled',
      notes: notes.trim(),
      visitNotes: '',
      visitNote: '',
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
  price = 0,
  ownerName = '',
  dogName,
  breed = '',
  phone,
  source = 'Telefon',
  notes = '',
  dogId = '',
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
    ...(Number(price) > 0 ? { price: Number(price) } : {}),
    ownerName: ownerName.trim(),
    dogName: dogName.trim(),
    breed: (breed || '').trim(),
    phone: phone.trim(),
    normalizedPhone: normalizePhone(phone),
    normalizedDogName: normalizeDogName(dogName),
    source,
    status: 'scheduled',
    notes: notes.trim(),
    ...(dogId ? { dogId } : {}),
    visitNotes: (visitNotes || '').trim(),
    visitNote: (visitNotes || '').trim(),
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
    actualDurationMinutes,
    price = 0,
    ownerName = '',
    dogName,
    breed = '',
    phone,
    source = 'Telefon',
    notes = '',
    dogId = '',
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
    ...(Number(price) > 0 ? { price: Number(price) } : {}),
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
  if (typeof visitNotes === 'string') {
    payload.visitNotes = visitNotes.trim()
  }
  if (actualDurationMinutes !== undefined) {
    if (actualDurationMinutes === null || actualDurationMinutes === '') {
      payload.actualDurationMinutes = deleteField()
    } else {
      const parsed = Math.round(Number(actualDurationMinutes))
      if (Number.isFinite(parsed) && parsed > 0) {
        payload.actualDurationMinutes = parsed
      }
    }
  }
  await updateDoc(ref, payload)
}

export async function updateBookingVisitDetails(
  bookingId,
  {
    status,
    visitNotes,
    visitNote,
    dogId,
    actualDurationMinutes,
    actualPrice,
    paymentMethod,
  }
) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  const payload = {
    updatedAt: serverTimestamp(),
  }
  if (status === 'completed' || status === 'scheduled') {
    payload.status = status
  }
  const effectiveNote = visitNote !== undefined ? visitNote : visitNotes
  if (effectiveNote !== undefined) {
    const trimmedNote = (effectiveNote || '').trim()
    payload.visitNote = trimmedNote
    payload.visitNotes = trimmedNote
  }
  if (dogId) {
    payload.dogId = dogId
  }
  if (actualDurationMinutes !== undefined) {
    if (actualDurationMinutes === null || actualDurationMinutes === '') {
      payload.actualDurationMinutes = deleteField()
    } else {
      const parsed = Math.round(Number(actualDurationMinutes))
      if (Number.isFinite(parsed) && parsed > 0) {
        payload.actualDurationMinutes = parsed
      }
    }
  }
  if (actualPrice !== undefined) {
    if (actualPrice === null || actualPrice === '') {
      payload.actualPrice = deleteField()
    } else {
      const parsedPrice = Number(actualPrice)
      if (Number.isFinite(parsedPrice) && parsedPrice >= 0) {
        payload.actualPrice = Math.round(parsedPrice * 100) / 100
      }
    }
  }
  if (paymentMethod !== undefined) {
    if (paymentMethod === null || paymentMethod === '') {
      payload.paymentMethod = deleteField()
    } else if (['gotówka', 'BLIK', 'karta'].includes(paymentMethod)) {
      payload.paymentMethod = paymentMethod
    }
  }
  await updateDoc(ref, payload)
}

export async function addBookingPhoto(bookingId, kind, photoUrl) {
  if (!bookingId || !photoUrl) return
  const field = kind === 'after' ? 'photosAfter' : 'photosBefore'
  const ref = doc(db, BOOKINGS_COL, bookingId)
  await updateDoc(ref, {
    [field]: arrayUnion(photoUrl),
    updatedAt: serverTimestamp(),
  })
}

export async function removeBookingPhoto(bookingId, kind, photoUrl) {
  if (!bookingId || !photoUrl) return
  const field = kind === 'after' ? 'photosAfter' : 'photosBefore'
  const ref = doc(db, BOOKINGS_COL, bookingId)
  await updateDoc(ref, {
    [field]: arrayRemove(photoUrl),
    updatedAt: serverTimestamp(),
  })
}

export async function syncBookingsDogInfo(
  bookingIds,
  { dogId = '', dogName = '', breed = '', ownerName = '', phone = '' }
) {
  const uniqueIds = Array.from(new Set((bookingIds || []).filter(Boolean)))
  if (uniqueIds.length === 0) return

  const cleanDogName = (dogName || '').trim()
  const cleanBreed = (breed || '').trim()
  const cleanOwnerName = (ownerName || '').trim()
  const cleanPhone = (phone || '').trim()

  const payload = {
    ...(dogId ? { dogId } : {}),
    dogName: cleanDogName,
    breed: cleanBreed,
    ownerName: cleanOwnerName,
    phone: cleanPhone,
    normalizedPhone: normalizePhone(cleanPhone),
    normalizedDogName: normalizeDogName(cleanDogName),
    updatedAt: serverTimestamp(),
  }

  await Promise.all(
    uniqueIds.map((id) => updateDoc(doc(db, BOOKINGS_COL, id), payload))
  )
}

export async function deleteBooking(bookingId) {
  const ref = doc(db, BOOKINGS_COL, bookingId)
  await deleteDoc(ref)
}
