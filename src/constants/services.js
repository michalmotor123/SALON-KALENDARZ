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
