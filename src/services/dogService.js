import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../firebase'
import { normalizeGroomingRecipe } from '../constants/dogTags'

const DOGS_COL = 'dogs'

function normalizeDogTags(tags) {
  if (!Array.isArray(tags)) return []
  const seen = new Set()
  const result = []
  for (const raw of tags) {
    const clean = typeof raw === 'string' ? raw.trim() : ''
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}

export const DOG_SIZES = ['S', 'M', 'L', 'XL', 'XXL']

export function normalizePhone(phone) {
  if (!phone) return ''
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length > 9) {
    return digits.slice(-9)
  }
  return digits
}

export function normalizeDogName(dogName) {
  if (!dogName) return ''
  const parsed = parseDogNameAndBreed(dogName)
  return (parsed.name || '').trim().toLowerCase()
}

export function getServiceIdForSize(sizeCategory) {
  switch ((sizeCategory || '').toUpperCase()) {
    case 'S':
      return 'grooming-s'
    case 'M':
      return 'grooming-m'
    case 'L':
      return 'grooming-l'
    case 'XL':
      return 'grooming-xl'
    case 'XXL':
      return 'grooming-xxl'
    default:
      return null
  }
}

export function parseDogNameAndBreed(rawDogName) {
  const raw = (rawDogName || '').trim()
  if (!raw) return { name: '', breed: '' }
  const commaIdx = raw.indexOf(',')
  if (commaIdx === -1) {
    return { name: raw, breed: '' }
  }
  return {
    name: raw.slice(0, commaIdx).trim(),
    breed: raw.slice(commaIdx + 1).trim(),
  }
}

export function inferSizeFromServiceId(serviceId) {
  switch (serviceId) {
    case 'grooming-s':
      return 'S'
    case 'grooming-m':
      return 'M'
    case 'grooming-l':
      return 'L'
    case 'grooming-xl':
      return 'XL'
    case 'grooming-xxl':
      return 'XXL'
    default:
      return 'M'
  }
}

export function findMatchingDog(dogs, { dogId, dogName, phone }) {
  if (!dogs || dogs.length === 0) return null

  if (dogId) {
    const byId = dogs.find((d) => d.id === dogId)
    if (byId) return byId
  }

  const normPhone = normalizePhone(phone)
  const normName = normalizeDogName(dogName)
  if (!normPhone || !normName) return null

  return (
    dogs.find((d) => {
      const dPhone = d.normalizedPhone || normalizePhone(d.phone)
      const dName = d.normalizedDogName || normalizeDogName(d.name)
      return dPhone === normPhone && dName === normName
    }) || null
  )
}

export function doesBookingBelongToDog(booking, dog) {
  if (!booking || !dog) return false
  if (booking.dogId && dog.id && booking.dogId === dog.id) return true

  const bPhone = booking.normalizedPhone || normalizePhone(booking.phone)
  const dPhone = dog.normalizedPhone || normalizePhone(dog.phone)
  if (!bPhone || !dPhone || bPhone !== dPhone) return false

  const bName = booking.normalizedDogName || normalizeDogName(booking.dogName)
  const dName = dog.normalizedDogName || normalizeDogName(dog.name)
  return Boolean(bName && dName && bName === dName)
}

/**
 * Resolves the latest dog/owner display fields for a booking,
 * preferring the linked/matched dog card so edits propagate everywhere immediately.
 */
export function resolveBookingDogDisplay(booking, matchedDog) {
  const parsed = parseDogNameAndBreed(booking?.dogName)
  const dogName =
    (matchedDog?.name || '').trim() ||
    parsed.name ||
    (booking?.dogName || '').trim()
  const breed =
    (matchedDog?.breed || '').trim() ||
    (booking?.breed || '').trim() ||
    parsed.breed ||
    ''
  const ownerName =
    (matchedDog?.ownerName || '').trim() ||
    (booking?.ownerName || '').trim() ||
    ''
  const phone =
    (matchedDog?.phone || '').trim() ||
    (booking?.phone || '').trim() ||
    ''

  return {
    dogName,
    breed,
    ownerName,
    phone,
  }
}

export function searchMatchingDogs(dogs, { phoneQuery = '', dogNameQuery = '' }) {
  if (!dogs || dogs.length === 0) return []

  const rawDigits = String(phoneQuery || '').replace(/\D/g, '')
  const phoneNeedle = rawDigits.length > 9 ? rawDigits.slice(-9) : rawDigits
  const hasPhoneQuery = phoneNeedle.length >= 3

  const nameNeedle = (dogNameQuery || '').trim().toLowerCase()
  const hasNameQuery = nameNeedle.length >= 2

  if (!hasPhoneQuery && !hasNameQuery) return []

  const matches = dogs.filter((d) => {
    const dPhone = d.normalizedPhone || normalizePhone(d.phone)
    const dName = d.normalizedDogName || normalizeDogName(d.name)
    const phoneMatch = hasPhoneQuery && dPhone.includes(phoneNeedle)
    const nameMatch = hasNameQuery && dName.includes(nameNeedle)
    return phoneMatch || nameMatch
  })

  return matches.slice(0, 8)
}

export function subscribeDogs(callback, onError) {
  return onSnapshot(
    collection(db, DOGS_COL),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      list.sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', 'pl', {
          sensitivity: 'base',
        })
      )
      callback(list)
    },
    (err) => {
      console.error('Błąd subskrypcji dogs:', err)
      if (onError) onError(err)
    }
  )
}

export async function createDog({
  name,
  breed = '',
  sizeCategory = 'M',
  ownerName = '',
  phone = '',
  generalNotes = '',
  lastVisitDate = '',
  tags = [],
  groomingRecipe = null,
}) {
  const trimmedName = (name || '').trim()
  const trimmedPhone = (phone || '').trim()
  const docRef = await addDoc(collection(db, DOGS_COL), {
    name: trimmedName,
    breed: (breed || '').trim(),
    sizeCategory: DOG_SIZES.includes(sizeCategory) ? sizeCategory : 'M',
    ownerName: (ownerName || '').trim(),
    phone: trimmedPhone,
    normalizedPhone: normalizePhone(trimmedPhone),
    normalizedDogName: normalizeDogName(trimmedName),
    lastVisitDate: (lastVisitDate || '').trim(),
    generalNotes: (generalNotes || '').trim(),
    tags: normalizeDogTags(tags),
    groomingRecipe: normalizeGroomingRecipe(groomingRecipe),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return docRef.id
}

export async function updateDog(
  dogId,
  { name, breed = '', sizeCategory = 'M', ownerName = '', phone = '', generalNotes = '' }
) {
  const trimmedName = (name || '').trim()
  const trimmedPhone = (phone || '').trim()
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    name: trimmedName,
    breed: (breed || '').trim(),
    sizeCategory: DOG_SIZES.includes(sizeCategory) ? sizeCategory : 'M',
    ownerName: (ownerName || '').trim(),
    phone: trimmedPhone,
    normalizedPhone: normalizePhone(trimmedPhone),
    normalizedDogName: normalizeDogName(trimmedName),
    generalNotes: (generalNotes || '').trim(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateDogLastVisitDate(dogId, currentLastVisitDate, visitDate) {
  const cleanVisitDate = (visitDate || '').trim()
  if (!dogId || !cleanVisitDate) return
  if (currentLastVisitDate && cleanVisitDate <= currentLastVisitDate) return

  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    lastVisitDate: cleanVisitDate,
    updatedAt: serverTimestamp(),
  })
}

export async function updateDogGeneralNotes(dogId, generalNotes) {
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    generalNotes: (generalNotes || '').trim(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateDogTags(dogId, tags) {
  if (!dogId) return
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    tags: normalizeDogTags(tags),
    updatedAt: serverTimestamp(),
  })
}

export async function updateDogGroomingRecipe(dogId, groomingRecipe) {
  if (!dogId) return
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    groomingRecipe: normalizeGroomingRecipe(groomingRecipe),
    updatedAt: serverTimestamp(),
  })
}

export function normalizePhotoCrop(crop) {
  if (
    !crop ||
    !Number.isFinite(crop.x) ||
    !Number.isFinite(crop.y) ||
    !Number.isFinite(crop.width) ||
    !Number.isFinite(crop.height) ||
    crop.width <= 0 ||
    crop.height <= 0
  ) {
    return null
  }
  return {
    x: Math.max(0, Math.round(crop.x)),
    y: Math.max(0, Math.round(crop.y)),
    width: Math.max(1, Math.round(crop.width)),
    height: Math.max(1, Math.round(crop.height)),
  }
}

export async function updateDogPhotoUrl(dogId, photoUrl, photoCrop = null) {
  if (!dogId) return
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    photoUrl: (photoUrl || '').trim(),
    photoCrop: normalizePhotoCrop(photoCrop),
    updatedAt: serverTimestamp(),
  })
}

export async function updateDogPhotoCrop(dogId, photoCrop) {
  if (!dogId) return
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    photoCrop: normalizePhotoCrop(photoCrop),
    updatedAt: serverTimestamp(),
  })
}

export async function addDogGalleryPhotos(dogId, items) {
  if (!dogId || !Array.isArray(items) || items.length === 0) return
  const validItems = items
    .filter((item) => item && typeof item.url === 'string' && item.url.trim())
    .map((item) => {
      const entry = {
        id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        url: item.url.trim(),
        addedAt: item.addedAt || new Date().toISOString(),
      }
      if (typeof item.visitDate === 'string' && item.visitDate.trim()) {
        entry.visitDate = item.visitDate.trim()
      }
      if (typeof item.bookingId === 'string' && item.bookingId.trim()) {
        entry.bookingId = item.bookingId.trim()
      }
      return entry
    })
  if (validItems.length === 0) return

  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    gallery: arrayUnion(...validItems),
    updatedAt: serverTimestamp(),
  })
}

export async function removeDogGalleryPhoto(dogId, item) {
  if (!dogId || !item) return
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    gallery: arrayRemove(item),
    updatedAt: serverTimestamp(),
  })
}

export async function deleteDog(dogId) {
  if (!dogId) return
  const ref = doc(db, DOGS_COL, dogId)
  await deleteDoc(ref)
}

/**
 * Synchronizes unlinked bookings (without dogId) against the dogs collection
 * using (normalizedPhone, normalizedDogName). Creates missing dog cards and
 * updates lastVisitDate when a booking is newer.
 */
export async function syncUnlinkedBookings(bookings, dogs) {
  const unlinked = (bookings || []).filter((b) => !b.dogId)
  if (unlinked.length === 0) return { linked: 0, created: 0 }

  const dogMapByKey = new Map()
  ;(dogs || []).forEach((d) => {
    const dPhone = d.normalizedPhone || normalizePhone(d.phone)
    const dName = d.normalizedDogName || normalizeDogName(d.name)
    if (dPhone && dName) {
      const key = `${dPhone}::${dName}`
      if (!dogMapByKey.has(key)) {
        dogMapByKey.set(key, {
          id: d.id,
          lastVisitDate: d.lastVisitDate || '',
        })
      }
    }
  })

  let linked = 0
  let created = 0

  for (const b of unlinked) {
    const normPhone = b.normalizedPhone || normalizePhone(b.phone)
    const parsed = parseDogNameAndBreed(b.dogName)
    const cleanName = parsed.name || (b.dogName || '').trim()
    const normName = b.normalizedDogName || normalizeDogName(cleanName)

    if (!normPhone || !normName) continue

    const key = `${normPhone}::${normName}`
    let dogEntry = dogMapByKey.get(key)

    if (!dogEntry) {
      const newDogId = await createDog({
        name: cleanName,
        breed: (b.breed || '').trim() || parsed.breed,
        sizeCategory: inferSizeFromServiceId(b.serviceId),
        ownerName: b.ownerName || '',
        phone: b.phone || '',
        generalNotes: '',
        lastVisitDate: b.date || '',
      })
      dogEntry = { id: newDogId, lastVisitDate: b.date || '' }
      dogMapByKey.set(key, dogEntry)
      created += 1
    } else if (b.date && (!dogEntry.lastVisitDate || b.date > dogEntry.lastVisitDate)) {
      await updateDogLastVisitDate(dogEntry.id, dogEntry.lastVisitDate, b.date)
      dogEntry.lastVisitDate = b.date
    }

    await updateDoc(doc(db, 'bookings', b.id), {
      dogId: dogEntry.id,
      normalizedPhone: normPhone,
      normalizedDogName: normName,
      updatedAt: serverTimestamp(),
    })
    linked += 1
  }

  return { linked, created }
}
