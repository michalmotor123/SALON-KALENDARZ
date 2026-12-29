import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../firebase'

const DOGS_COL = 'dogs'

export const DOG_SIZES = ['S', 'M', 'L', 'XL', 'XXL']

export function normalizePhone(phone) {
  if (!phone) return ''
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length > 9 && digits.startsWith('48')) {
    return digits.slice(2)
  }
  return digits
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
  const parsedName = parseDogNameAndBreed(dogName).name.toLowerCase()
  if (!normPhone || !parsedName) return null

  return (
    dogs.find((d) => {
      const dPhone = normalizePhone(d.phone)
      const dName = (d.name || '').trim().toLowerCase()
      return dPhone === normPhone && dName === parsedName
    }) || null
  )
}

export function doesBookingBelongToDog(booking, dog) {
  if (!booking || !dog) return false
  if (booking.dogId && dog.id && booking.dogId === dog.id) return true

  const bPhone = normalizePhone(booking.phone)
  const dPhone = normalizePhone(dog.phone)
  if (!bPhone || !dPhone || bPhone !== dPhone) return false

  const bName = parseDogNameAndBreed(booking.dogName).name.toLowerCase()
  const dName = (dog.name || '').trim().toLowerCase()
  return Boolean(bName && dName && bName === dName)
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
}) {
  const docRef = await addDoc(collection(db, DOGS_COL), {
    name: (name || '').trim(),
    breed: (breed || '').trim(),
    sizeCategory: DOG_SIZES.includes(sizeCategory) ? sizeCategory : 'M',
    ownerName: (ownerName || '').trim(),
    phone: (phone || '').trim(),
    generalNotes: (generalNotes || '').trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return docRef.id
}

export async function updateDog(
  dogId,
  { name, breed = '', sizeCategory = 'M', ownerName = '', phone = '', generalNotes = '' }
) {
  const ref = doc(db, DOGS_COL, dogId)
  await updateDoc(ref, {
    name: (name || '').trim(),
    breed: (breed || '').trim(),
    sizeCategory: DOG_SIZES.includes(sizeCategory) ? sizeCategory : 'M',
    ownerName: (ownerName || '').trim(),
    phone: (phone || '').trim(),
    generalNotes: (generalNotes || '').trim(),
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
