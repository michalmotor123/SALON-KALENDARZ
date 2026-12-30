import dogS from '../assets/Sekcja_3/PIES_3.svg'
import dogM from '../assets/Sekcja_3/PIES_5.svg'
import dogL from '../assets/Sekcja_3/PIES_2.svg'
import dogXL from '../assets/Sekcja_3/PIES_6.svg'
import dogXXL from '../assets/Sekcja_3/PIES_8.svg'
import dogTrimming from '../assets/Sekcja_3/PIES_4.svg'

export const SERVICES = [
  {
    id: 'grooming-s',
    name: 'Pielęgnacja Pieska Rozmiar S (do 5 kg)',
    shortTitle: 'Pielęgnacja Pieska',
    badge: 'Rozmiar S (do 5 kg)',
    durationMinutes: 150,
    durationLabel: '2h 30min',
    price: 160,
    image: dogS,
    brushColor: '#b0ddd3',
  },
  {
    id: 'grooming-m',
    name: 'Pielęgnacja Pieska Rozmiar M (5–15 kg)',
    shortTitle: 'Pielęgnacja Pieska',
    badge: 'Rozmiar M (5–15 kg)',
    durationMinutes: 180,
    durationLabel: '3h',
    price: 180,
    image: dogM,
    brushColor: '#e6c6db',
  },
  {
    id: 'grooming-l',
    name: 'Pielęgnacja Pieska Rozmiar L (15–25 kg)',
    shortTitle: 'Pielęgnacja Pieska',
    badge: 'Rozmiar L (15–25 kg)',
    durationMinutes: 210,
    durationLabel: '3h 30min',
    price: 220,
    image: dogL,
    brushColor: '#b0ddd3',
  },
  {
    id: 'grooming-xl',
    name: 'Pielęgnacja Pieska Rozmiar XL (25–40 kg)',
    shortTitle: 'Pielęgnacja Pieska',
    badge: 'Rozmiar XL (25–40 kg)',
    durationMinutes: 240,
    durationLabel: '4h',
    price: 250,
    image: dogXL,
    brushColor: '#e6c6db',
  },
  {
    id: 'grooming-xxl',
    name: 'Pielęgnacja Pieska Rozmiar XXL (powyżej 40 kg)',
    shortTitle: 'Pielęgnacja Pieska',
    badge: 'Rozmiar XXL (powyżej 40 kg)',
    durationMinutes: 270,
    durationLabel: '4h 30min',
    price: 300,
    image: dogXXL,
    brushColor: '#b0ddd3',
  },
  {
    id: 'trimming',
    name: 'Trymowanie',
    shortTitle: 'Trymowanie',
    badge: 'Pielęgnacja specjalistyczna',
    durationMinutes: 180,
    durationLabel: '3h',
    price: 200,
    image: dogTrimming,
    brushColor: '#e6c6db',
  },
]

export function getServiceImage(serviceId, serviceName) {
  const match = SERVICES.find(
    (s) => (serviceId && s.id === serviceId) || (serviceName && s.name === serviceName),
  )
  return match?.image || dogS
}

/**
 * Resolves the numeric PLN price for a booking, preferring an explicit booking.price
 * and falling back to the matching service in SERVICES.
 */
export function getBookingPrice(booking) {
  if (!booking) return 0
  const explicit = Number(booking.price)
  if (Number.isFinite(explicit) && explicit > 0) return explicit

  const match = SERVICES.find(
    (s) =>
      (booking.serviceId && s.id === booking.serviceId) ||
      (booking.serviceName && s.name === booking.serviceName),
  )
  if (match?.price) return match.price

  const nameLower = (booking.serviceName || '').toLowerCase()
  if (nameLower.includes('trymowanie')) return 200
  if (nameLower.includes('xxl')) return 300
  if (nameLower.includes('xl')) return 250
  if (nameLower.includes('rozmiar l')) return 220
  if (nameLower.includes('rozmiar m')) return 180
  if (nameLower.includes('rozmiar s')) return 160

  return 0
}

export function formatPrice(amount) {
  const value = Math.round(Number(amount) || 0)
  return `${value.toLocaleString('pl-PL')} zł`
}

/**
 * Formats signed PLN difference vs suggested price, e.g. "+30 zł", "-20 zł", "0 zł".
 */
export function formatPriceDiff(diffAmount) {
  const diff = Math.round(Number(diffAmount) || 0)
  if (diff > 0) return `+${diff.toLocaleString('pl-PL')} zł`
  if (diff < 0) return `-${Math.abs(diff).toLocaleString('pl-PL')} zł`
  return '0 zł'
}

/**
 * Returns Tailwind classes for a price difference badge:
 * green when earned more (> 0), rose when less (< 0), slate when equal (0).
 */
export function getPriceDiffBadgeClasses(diffAmount) {
  const diff = Math.round(Number(diffAmount) || 0)
  if (diff > 0) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300'
  }
  if (diff < 0) {
    return 'bg-rose-100 text-rose-800 border-rose-300'
  }
  return 'bg-slate-100 text-slate-700 border-slate-300'
}

export function getBookingServiceShortLabel(booking) {
  if (!booking) return ''
  const byId = booking.serviceId
    ? SERVICES.find((s) => s.id === booking.serviceId)
    : null
  const byName =
    !byId && booking.serviceName
      ? SERVICES.find((s) => s.name === booking.serviceName)
      : null
  const matched = byId || byName
  if (matched) {
    if (matched.id === 'trimming') return 'Trymowanie'
    const match = matched.badge.match(/Rozmiar\s+([A-Z]+)/i)
    return match ? match[1].toUpperCase() : matched.badge
  }
  const raw = (booking.serviceName || '').trim()
  if (!raw) return ''
  if (/trymowanie/i.test(raw)) return 'Trymowanie'
  const sizeMatch = raw.match(/Rozmiar\s+(XXL|XL|S|M|L)\b/i)
  if (sizeMatch) return sizeMatch[1].toUpperCase()
  return raw
}
