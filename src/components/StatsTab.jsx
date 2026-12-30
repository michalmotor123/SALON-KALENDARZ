import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bug,
  Calendar,
  ChevronRight,
  Clock,
  Dog,
  Filter,
  PieChart,
  RotateCcw,
  Scissors,
  Sparkles,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { SERVICES, formatPrice, getBookingPrice } from '../constants/services'
import { normalizeBreedText } from '../data/dogBreeds'
import {
  doesBookingBelongToDog,
  inferSizeFromServiceId,
  normalizePhone,
  parseDogNameAndBreed,
} from '../services/dogService'
import { getTodayDateStr } from '../utils/slots'
import DatePicker from './DatePicker'
import {
  formatDurationDiff,
  getDiffBadgeClasses,
  getDiffTextClasses,
} from './ActualDurationControl'

const SIZE_FILTER_OPTIONS = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'S', label: 'S' },
  { id: 'M', label: 'M' },
  { id: 'L', label: 'L' },
  { id: 'XL', label: 'XL' },
  { id: 'XXL', label: 'XXL' },
  { id: 'Trymowanie', label: 'Trymowanie' },
]

const SIZE_BUCKETS = [
  { id: 'S', label: 'Rozmiar S', shortLabel: 'S', color: '#b0ddd3' },
  { id: 'M', label: 'Rozmiar M', shortLabel: 'M', color: '#c2e8fb' },
  { id: 'L', label: 'Rozmiar L', shortLabel: 'L', color: '#f3e206' },
  { id: 'XL', label: 'Rozmiar XL', shortLabel: 'XL', color: '#e6c6db' },
  { id: 'XXL', label: 'Rozmiar XXL', shortLabel: 'XXL', color: '#fca5a5' },
  { id: 'Trymowanie', label: 'Trymowanie', shortLabel: 'Trym.', color: '#fcd34d' },
]

const WEEKDAYS_FULL_PL = [
  { idx: 0, short: 'Pn', label: 'Poniedziałek' },
  { idx: 1, short: 'Wt', label: 'Wtorek' },
  { idx: 2, short: 'Śr', label: 'Środa' },
  { idx: 3, short: 'Cz', label: 'Czwartek' },
  { idx: 4, short: 'Pt', label: 'Piątek' },
  { idx: 5, short: 'Sb', label: 'Sobota' },
  { idx: 6, short: 'Nd', label: 'Niedziela' },
]

const SOURCE_BUCKETS = [
  { id: 'Telefon', label: 'Telefon', color: '#c2e8fb', dotClass: 'bg-sky-600' },
  { id: 'Instagram', label: 'Instagram', color: '#f9c6d7', dotClass: 'bg-pink-500' },
  { id: 'Booksy', label: 'Booksy', color: '#b0ddd3', dotClass: 'bg-teal-600' },
  { id: 'Facebook', label: 'Facebook', color: '#c7d2fe', dotClass: 'bg-indigo-600' },
]

const CHARACTERISTIC_ITEMS = [
  {
    key: 'severeMatting',
    label: 'Silne skołtunienie',
    barColor: '#fb923c',
    badgeBg: 'bg-orange-100',
    Icon: AlertTriangle,
  },
  {
    key: 'shortCutConsent',
    label: 'Zgoda na skrócenie bez rozczesywania',
    barColor: '#facc15',
    badgeBg: 'bg-amber-100',
    Icon: Scissors,
  },
  {
    key: 'fleasTicks',
    label: 'Pchły / kleszcze',
    barColor: '#ed254f',
    badgeBg: 'bg-rose-100',
    Icon: Bug,
  },
]

function toDateStr(year, monthIndex, day) {
  const dt = new Date(year, monthIndex, day)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getPresetRange(presetId, todayStr) {
  const [y, m, d] = todayStr.split('-').map(Number)
  const today = new Date(y, m - 1, d)

  if (presetId === 'week') {
    const dayOfWeek = (today.getDay() + 6) % 7
    const start = new Date(y, m - 1, d - dayOfWeek)
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
    return {
      from: toDateStr(start.getFullYear(), start.getMonth(), start.getDate()),
      to: toDateStr(end.getFullYear(), end.getMonth(), end.getDate()),
    }
  }

  if (presetId === 'month') {
    const start = new Date(y, m - 1, 1)
    const end = new Date(y, m, 0)
    return {
      from: toDateStr(start.getFullYear(), start.getMonth(), start.getDate()),
      to: toDateStr(end.getFullYear(), end.getMonth(), end.getDate()),
    }
  }

  if (presetId === 'prevMonth') {
    const start = new Date(y, m - 2, 1)
    const end = new Date(y, m - 1, 0)
    return {
      from: toDateStr(start.getFullYear(), start.getMonth(), start.getDate()),
      to: toDateStr(end.getFullYear(), end.getMonth(), end.getDate()),
    }
  }

  if (presetId === 'year') {
    return {
      from: `${y}-01-01`,
      to: `${y}-12-31`,
    }
  }

  return { from: '', to: '' }
}

function formatDurationHm(minutes) {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h}h 0min`
  return `${h}h ${m}min`
}

function formatPercent(part, total) {
  if (!total || total <= 0) return '0%'
  const pct = (part / total) * 100
  if (pct > 0 && pct < 1) return '<1%'
  return `${Math.round(pct)}%`
}

function getBookingDuration(booking) {
  const explicit = Number(booking.durationMinutes)
  if (explicit > 0) return explicit
  const srv = SERVICES.find(
    (s) =>
      (booking.serviceId && s.id === booking.serviceId) ||
      (booking.serviceName && s.name === booking.serviceName)
  )
  return srv?.durationMinutes || 150
}

function getBookingSizeCategory(booking) {
  if (
    booking.serviceId === 'trimming' ||
    (booking.serviceName || '').toLowerCase().includes('trymowanie')
  ) {
    return 'Trymowanie'
  }
  if (booking.serviceId) {
    const inferred = inferSizeFromServiceId(booking.serviceId)
    if (['S', 'M', 'L', 'XL', 'XXL'].includes(inferred)) return inferred
  }
  const nameUpper = (booking.serviceName || '').toUpperCase()
  for (const size of ['XXL', 'XL', 'S', 'M', 'L']) {
    if (nameUpper.includes(`ROZMIAR ${size}`)) return size
  }
  return 'M'
}

function resolveBookingDog(booking, dogs) {
  const matchedDog = dogs.find((d) => doesBookingBelongToDog(booking, d)) || null
  const parsed = parseDogNameAndBreed(booking.dogName)
  const name = matchedDog?.name || parsed.name || booking.dogName || 'Pies'
  const breed =
    (booking.breed || '').trim() ||
    parsed.breed ||
    (matchedDog?.breed || '').trim()
  const ownerName =
    (booking.ownerName || '').trim() || (matchedDog?.ownerName || '').trim()
  const phone = (booking.phone || '').trim() || (matchedDog?.phone || '').trim()

  const key = matchedDog
    ? `dog:${matchedDog.id}`
    : `virtual:${normalizePhone(booking.phone)}::${(parsed.name || booking.dogName || '').trim().toLowerCase()}`

  return {
    key,
    matchedDog,
    name,
    breed,
    ownerName,
    phone,
  }
}

const VALID_PRESETS = new Set(['month', 'prev_month', 'quarter', 'year', 'all', 'custom'])
const VALID_SIZES = new Set(['all', 'S', 'M', 'L'])

export default function StatsTab({ dogs = [], bookings = [], onSelectDogKey }) {
  const todayStr = getTodayDateStr()
  const initialRange = useMemo(() => getPresetRange('month', todayStr), [todayStr])
  const [searchParams, setSearchParams] = useSearchParams()

  const [datePreset, setDatePreset] = useState(() => {
    const p = searchParams.get('preset')
    return VALID_PRESETS.has(p) ? p : 'month'
  })
  const [dateFrom, setDateFrom] = useState(() => {
    const p = searchParams.get('preset')
    const f = searchParams.get('from')
    if (p === 'custom' && f && /^\d{4}-\d{2}-\d{2}$/.test(f)) return f
    if (VALID_PRESETS.has(p) && p !== 'custom') return getPresetRange(p, todayStr).from
    return initialRange.from
  })
  const [dateTo, setDateTo] = useState(() => {
    const p = searchParams.get('preset')
    const t = searchParams.get('to')
    if (p === 'custom' && t && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t
    if (VALID_PRESETS.has(p) && p !== 'custom') return getPresetRange(p, todayStr).to
    return initialRange.to
  })
  const [selectedBreed, setSelectedBreed] = useState(() => searchParams.get('breed') || '')
  const [selectedSize, setSelectedSize] = useState(() => {
    const s = searchParams.get('size')
    return VALID_SIZES.has(s) ? s : 'all'
  })

  useEffect(() => {
    const curPreset = searchParams.get('preset') || 'month'
    const curFrom = searchParams.get('from') || ''
    const curTo = searchParams.get('to') || ''
    const curBreed = searchParams.get('breed') || ''
    const curSize = searchParams.get('size') || 'all'
    const targetFrom = datePreset === 'custom' ? dateFrom : ''
    const targetTo = datePreset === 'custom' ? dateTo : ''

    if (
      curPreset === datePreset &&
      curFrom === targetFrom &&
      curTo === targetTo &&
      curBreed === selectedBreed &&
      curSize === selectedSize
    ) {
      return
    }

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (datePreset !== 'month') {
          next.set('preset', datePreset)
        } else {
          next.delete('preset')
        }
        if (datePreset === 'custom' && dateFrom) {
          next.set('from', dateFrom)
        } else {
          next.delete('from')
        }
        if (datePreset === 'custom' && dateTo) {
          next.set('to', dateTo)
        } else {
          next.delete('to')
        }
        if (selectedBreed) {
          next.set('breed', selectedBreed)
        } else {
          next.delete('breed')
        }
        if (selectedSize !== 'all') {
          next.set('size', selectedSize)
        } else {
          next.delete('size')
        }
        return next
      },
      { replace: true }
    )
  }, [datePreset, dateFrom, dateTo, selectedBreed, selectedSize, searchParams, setSearchParams])

  const handleSelectPreset = (presetId) => {
    setDatePreset(presetId)
    const range = getPresetRange(presetId, todayStr)
    setDateFrom(range.from)
    setDateTo(range.to)
  }

  const handleCustomDateFrom = (val) => {
    setDatePreset('custom')
    setDateFrom(val)
  }

  const handleCustomDateTo = (val) => {
    setDatePreset('custom')
    setDateTo(val)
  }

  const handleResetFilters = () => {
    handleSelectPreset('month')
    setSelectedBreed('')
    setSelectedSize('all')
  }

  // Wzbogać wizyty raz o wyliczone pola (rasa, wielkość, czas, klucz psa)
  const enrichedBookings = useMemo(() => {
    return bookings.map((b) => {
      const dogInfo = resolveBookingDog(b, dogs)
      const sizeCategory = getBookingSizeCategory(b)
      const durationMinutes = getBookingDuration(b)
      const actualRaw = Number(b.actualDurationMinutes)
      const actualDurationMinutes =
        Number.isFinite(actualRaw) && actualRaw > 0 ? Math.round(actualRaw) : null
      const price = getBookingPrice(b)
      const normBreed = normalizeBreedText(dogInfo.breed)
      return {
        ...b,
        _dogInfo: dogInfo,
        _sizeCategory: sizeCategory,
        _durationMinutes: durationMinutes,
        _actualDurationMinutes: actualDurationMinutes,
        _price: price,
        _normBreed: normBreed,
      }
    })
  }, [bookings, dogs])

  // Lista ras występujących w wizytach (posortowana wg częstości)
  const availableBreeds = useMemo(() => {
    const map = new Map()
    enrichedBookings.forEach((b) => {
      if (!b._normBreed || !b._dogInfo.breed) return
      if (!map.has(b._normBreed)) {
        map.set(b._normBreed, {
          norm: b._normBreed,
          label: b._dogInfo.breed,
          count: 0,
        })
      }
      map.get(b._normBreed).count += 1
    })
    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.label.localeCompare(b.label, 'pl', { sensitivity: 'base' })
    })
  }, [enrichedBookings])

  // Filtrowanie wizyt wg zakresu dat, rasy i wielkości/usługi
  const filteredBookings = useMemo(() => {
    return enrichedBookings.filter((b) => {
      if (dateFrom && b.date < dateFrom) return false
      if (dateTo && b.date > dateTo) return false
      if (selectedBreed && b._normBreed !== selectedBreed) return false
      if (selectedSize !== 'all' && b._sizeCategory !== selectedSize) return false
      return true
    })
  }, [enrichedBookings, dateFrom, dateTo, selectedBreed, selectedSize])

  // KPI + dane do wykresów
  const stats = useMemo(() => {
    const totalVisits = filteredBookings.length
    let totalMinutes = 0
    let totalRevenue = 0
    const uniqueDogKeys = new Set()
    const workingDaysSet = new Set()

    const sizeMap = new Map(
      SIZE_BUCKETS.map((s) => [s.id, { ...s, count: 0, minutes: 0, revenue: 0 }])
    )
    const breedMap = new Map()
    const weekdayCounts = Array(7).fill(0)
    const sourceMap = new Map(
      SOURCE_BUCKETS.map((s) => [s.id, { ...s, count: 0 }])
    )
    const charCounts = {
      severeMatting: 0,
      shortCutConsent: 0,
      fleasTicks: 0,
    }
    const loyalMap = new Map()

    // Plan vs Realny czas (wyłącznie wizyty z uzupełnionym actualDurationMinutes)
    let measuredCount = 0
    let measuredPlannedSum = 0
    let measuredActualSum = 0
    const measuredSizeMap = new Map(
      SIZE_BUCKETS.map((s) => [
        s.id,
        { ...s, count: 0, sumPlanned: 0, sumActual: 0 },
      ])
    )
    const measuredBreedMap = new Map()

    filteredBookings.forEach((b) => {
      const dur = b._durationMinutes
      const price = b._price
      totalMinutes += dur
      totalRevenue += price
      uniqueDogKeys.add(b._dogInfo.key)
      if (b.date) workingDaysSet.add(b.date)

      // Wielkość / usługa
      const sizeEntry = sizeMap.get(b._sizeCategory)
      if (sizeEntry) {
        sizeEntry.count += 1
        sizeEntry.minutes += dur
        sizeEntry.revenue += price
      }

      // Rasa psa
      if (b._normBreed && b._dogInfo.breed) {
        if (!breedMap.has(b._normBreed)) {
          breedMap.set(b._normBreed, {
            norm: b._normBreed,
            label: b._dogInfo.breed,
            count: 0,
          })
        }
        breedMap.get(b._normBreed).count += 1
      }

      // Dzień tygodnia (Pn=0 ... Nd=6)
      if (b.date && /^\d{4}-\d{2}-\d{2}$/.test(b.date)) {
        const [y, m, d] = b.date.split('-').map(Number)
        const dt = new Date(y, m - 1, d)
        const wd = (dt.getDay() + 6) % 7
        weekdayCounts[wd] += 1
      }

      // Źródło zapisu
      if (sourceMap.has(b.source)) {
        sourceMap.get(b.source).count += 1
      }

      // Charakterystyka wizyt (z checkboxów visitFlags)
      if (b.visitFlags?.severeMatting) charCounts.severeMatting += 1
      if (b.visitFlags?.shortCutConsent) charCounts.shortCutConsent += 1
      if (b.visitFlags?.fleasTicks) charCounts.fleasTicks += 1

      // Najwierniejsi klienci
      const dogKey = b._dogInfo.key
      if (!loyalMap.has(dogKey)) {
        loyalMap.set(dogKey, {
          key: dogKey,
          name: b._dogInfo.name,
          breed: b._dogInfo.breed,
          ownerName: b._dogInfo.ownerName,
          count: 0,
          totalMinutes: 0,
          totalRevenue: 0,
          lastVisitDate: b.date || '',
        })
      }
      const client = loyalMap.get(dogKey)
      client.count += 1
      client.totalMinutes += dur
      client.totalRevenue += price
      if (b.date && (!client.lastVisitDate || b.date > client.lastVisitDate)) {
        client.lastVisitDate = b.date
      }

      // Plan vs Realny czas
      if (b._actualDurationMinutes !== null) {
        const act = b._actualDurationMinutes
        measuredCount += 1
        measuredPlannedSum += dur
        measuredActualSum += act

        const mSize = measuredSizeMap.get(b._sizeCategory)
        if (mSize) {
          mSize.count += 1
          mSize.sumPlanned += dur
          mSize.sumActual += act
        }

        if (b._normBreed && b._dogInfo.breed) {
          if (!measuredBreedMap.has(b._normBreed)) {
            measuredBreedMap.set(b._normBreed, {
              norm: b._normBreed,
              label: b._dogInfo.breed,
              count: 0,
              sumPlanned: 0,
              sumActual: 0,
            })
          }
          const mb = measuredBreedMap.get(b._normBreed)
          mb.count += 1
          mb.sumPlanned += dur
          mb.sumActual += act
        }
      }
    })

    const workingDaysCount = workingDaysSet.size
    const avgVisitsPerDay =
      workingDaysCount > 0 ? (totalVisits / workingDaysCount).toFixed(1) : '0.0'
    const avgRevenuePerVisit =
      totalVisits > 0 ? Math.round(totalRevenue / totalVisits) : 0

    const sizeStats = Array.from(sizeMap.values())
    const maxSizeMinutes = Math.max(1, ...sizeStats.map((s) => s.minutes))

    const topBreeds = Array.from(breedMap.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count
        return a.label.localeCompare(b.label, 'pl', { sensitivity: 'base' })
      })
      .slice(0, 10)
    const maxBreedCount = Math.max(1, ...topBreeds.map((b) => b.count))

    const weekdayStats = WEEKDAYS_FULL_PL.map((wd, idx) => ({
      ...wd,
      count: weekdayCounts[idx],
    }))
    const maxWeekdayCount = Math.max(1, ...weekdayCounts)

    const sourceStats = Array.from(sourceMap.values())

    const topClients = Array.from(loyalMap.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count
        if (b.lastVisitDate !== a.lastVisitDate) {
          return (b.lastVisitDate || '').localeCompare(a.lastVisitDate || '')
        }
        return a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' })
      })
      .slice(0, 10)

    const planVsActualSizes = Array.from(measuredSizeMap.values()).map((row) => {
      const avgPlanned = row.count > 0 ? Math.round(row.sumPlanned / row.count) : 0
      const avgActual = row.count > 0 ? Math.round(row.sumActual / row.count) : 0
      const avgDiff =
        row.count > 0 ? Math.round((row.sumActual - row.sumPlanned) / row.count) : 0
      return { ...row, avgPlanned, avgActual, avgDiff }
    })

    const planVsActualBreeds = Array.from(measuredBreedMap.values())
      .map((row) => ({
        ...row,
        avgPlanned: Math.round(row.sumPlanned / row.count),
        avgActual: Math.round(row.sumActual / row.count),
        avgDiff: Math.round((row.sumActual - row.sumPlanned) / row.count),
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count
        return a.label.localeCompare(b.label, 'pl', { sensitivity: 'base' })
      })
      .slice(0, 10)

    const planVsActual = {
      measuredCount,
      avgDiffMinutes:
        measuredCount > 0
          ? Math.round((measuredActualSum - measuredPlannedSum) / measuredCount)
          : 0,
      avgPlannedMinutes:
        measuredCount > 0 ? Math.round(measuredPlannedSum / measuredCount) : 0,
      avgActualMinutes:
        measuredCount > 0 ? Math.round(measuredActualSum / measuredCount) : 0,
      sizes: planVsActualSizes,
      breeds: planVsActualBreeds,
    }

    return {
      totalVisits,
      totalMinutes,
      totalRevenue,
      avgRevenuePerVisit,
      uniqueDogsCount: uniqueDogKeys.size,
      workingDaysCount,
      avgVisitsPerDay,
      sizeStats,
      maxSizeMinutes,
      topBreeds,
      maxBreedCount,
      weekdayStats,
      maxWeekdayCount,
      sourceStats,
      charCounts,
      topClients,
      planVsActual,
    }
  }, [filteredBookings])

  const hasActiveCustomFilter =
    datePreset !== 'month' || selectedBreed !== '' || selectedSize !== 'all'

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sekcja filtrów */}
      <section className="bg-white rounded-[20px] sm:rounded-[24px] hard-shadow-lg overflow-hidden">
        <div className="flex items-center justify-between gap-2 p-3.5 sm:px-5 sm:py-4 bg-[#b0ddd3]/55 border-b border-[#2d374a]/15">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-[10px] bg-white/85 border border-[#2d374a]/18 flex items-center justify-center shrink-0">
              <Filter className="w-4 h-4 text-[#2d374a]" />
            </div>
            <div>
              <h2 className="font-title text-lg sm:text-xl text-[#2d374a] leading-tight">
                Statystyki salonu
              </h2>
              <p className="text-xs text-[#294156]/80 font-semibold">
                Dane obliczane na bieżąco z wizyt i kart psów
              </p>
            </div>
          </div>

          {hasActiveCustomFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-[10px] bg-white/85 hover:bg-[#f3e206] border border-[#2d374a]/18 text-xs font-bold text-[#2d374a] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetuj</span>
            </button>
          )}
        </div>

        <div className="p-3.5 sm:p-5 space-y-3.5">

        {/* Szybkie przyciski zakresu dat */}
        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold uppercase tracking-wide text-[#294156]/75">
            Zakres dat
          </span>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {[
              { id: 'week', label: 'Ten tydzień' },
              { id: 'month', label: 'Ten miesiąc' },
              { id: 'prevMonth', label: 'Poprzedni miesiąc' },
              { id: 'year', label: 'Ten rok' },
              { id: 'all', label: 'Wszystkie' },
            ].map((preset) => {
              const isActive = datePreset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`px-3 py-1.5 min-h-[38px] rounded-[10px] border text-xs sm:text-sm font-bold cursor-pointer transition-all ${
                    isActive
                      ? 'bg-[#f3e206] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                      : 'bg-[#f9f9f9] border-[#2d374a]/15 text-[#294156] hover:border-[#2d374a]/35 hover:bg-white'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Własny zakres dat (Od - Do) + Rasa + Wielkość */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
          <div className="space-y-1">
            <label
              htmlFor="stats-date-from"
              className="block text-xs font-bold text-[#294156]"
            >
              Od
            </label>
            <DatePicker
              id="stats-date-from"
              value={dateFrom}
              onChange={handleCustomDateFrom}
              compact
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="stats-date-to"
              className="block text-xs font-bold text-[#294156]"
            >
              Do
            </label>
            <DatePicker
              id="stats-date-to"
              value={dateTo}
              onChange={handleCustomDateTo}
              align="right"
              compact
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="stats-breed-filter"
              className="block text-xs font-bold text-[#294156]"
            >
              Rasa psa
            </label>
            <select
              id="stats-breed-filter"
              value={selectedBreed}
              onChange={(e) => setSelectedBreed(e.target.value)}
              className="input-brutal !min-h-[44px] py-2 text-sm bg-white"
            >
              <option value="">Wszystkie rasy ({availableBreeds.length})</option>
              {availableBreeds.map((b) => (
                <option key={b.norm} value={b.norm}>
                  {b.label} ({b.count})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="stats-size-filter"
              className="block text-xs font-bold text-[#294156]"
            >
              Wielkość / usługa
            </label>
            <select
              id="stats-size-filter"
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="input-brutal !min-h-[44px] py-2 text-sm bg-white"
            >
              {SIZE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        </div>
      </section>

      {/* Główne kafelki KPI */}
      <section
        aria-label="Podsumowanie KPI"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        <div className="bg-[#c2e8fb] rounded-[18px] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#2d374a]/80">
              Wizyty
            </span>
            <Calendar className="w-4 h-4 text-[#2d374a] shrink-0" />
          </div>
          <div>
            <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
              {stats.totalVisits}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#294156]/80 mt-1">
              w wybranym okresie
            </p>
          </div>
        </div>

        <div className="bg-[#b0ddd3] rounded-[18px] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#2d374a]/80">
              Czas pracy
            </span>
            <Clock className="w-4 h-4 text-[#2d374a] shrink-0" />
          </div>
          <div>
            <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
              {formatDurationHm(stats.totalMinutes)}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#294156]/80 mt-1">
              łącznie przy stole
            </p>
          </div>
        </div>

        <div className="bg-[#f3e206] rounded-[18px] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#2d374a]/80">
              Unikalne psy
            </span>
            <Dog className="w-4 h-4 text-[#2d374a] shrink-0" />
          </div>
          <div>
            <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
              {stats.uniqueDogsCount}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#294156]/80 mt-1">
              różnych czworonogów
            </p>
          </div>
        </div>

        <div className="bg-[#e6c6db] rounded-[18px] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#2d374a]/80">
              Śr. / dzień pracy
            </span>
            <TrendingUp className="w-4 h-4 text-[#2d374a] shrink-0" />
          </div>
          <div>
            <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
              {stats.avgVisitsPerDay}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#294156]/80 mt-1">
              {stats.workingDaysCount > 0
                ? `z ${stats.workingDaysCount} dni z wizytami`
                : 'brak dni z wizytami'}
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-[#d8f3dc] rounded-[18px] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#2d374a]/80">
              Przychód
            </span>
            <Wallet className="w-4 h-4 text-[#2d374a] shrink-0" />
          </div>
          <div>
            <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
              {formatPrice(stats.totalRevenue)}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#294156]/80 mt-1">
              {stats.totalVisits > 0
                ? `śr. ${formatPrice(stats.avgRevenuePerVisit)} / wizyta`
                : 'brak wizyt'}
            </p>
          </div>
        </div>
      </section>

      {stats.totalVisits === 0 ? (
        <section className="bg-white rounded-[20px] hard-shadow-md p-6 sm:p-8 text-center space-y-2">
          <BarChart3 className="w-10 h-10 text-[#2d374a]/40 mx-auto" />
          <h3 className="font-title text-xl text-[#2d374a]">
            Brak wizyt dla wybranych filtrów
          </h3>
          <p className="text-sm text-[#294156]/80 max-w-md mx-auto">
            Zmień zakres dat, rasę lub wielkość psa powyżej, aby zobaczyć wykresy i
            rankingi.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {/* 1. Wg wielkości / usługi */}
          <section className="bg-white rounded-[20px] hard-shadow-md overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#c2e8fb]/55 border-b border-[#2d374a]/15">
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-[#2d374a]" />
                <h3 className="font-title text-lg text-[#2d374a]">
                  Wg wielkości / usługi
                </h3>
              </div>
              <span className="text-xs font-bold text-[#294156]/80">
                % czasu pracy
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-2.5">
              {stats.sizeStats.map((item) => {
                const timePct =
                  stats.totalMinutes > 0
                    ? Math.round((item.minutes / stats.totalMinutes) * 100)
                    : 0
                const barWidth =
                  item.minutes > 0
                    ? Math.max(6, Math.round((item.minutes / stats.maxSizeMinutes) * 100))
                    : 0

                return (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-bold text-[#2d374a]">
                        {item.label}
                      </span>
                      <span className="font-semibold text-[#294156] tabular-nums">
                        {item.count} wiz. · {formatDurationHm(item.minutes)} ·{' '}
                        <strong className="text-[#2d374a]">
                          {formatPrice(item.revenue)}
                        </strong>{' '}
                        ({timePct}%)
                      </span>
                    </div>
                    <div className="h-3.5 w-full rounded-full bg-[#f9f9f9] border border-[#2d374a]/15 overflow-hidden">
                      <div
                        className="h-full rounded-full border-r border-[#2d374a]/20 transition-all duration-300"
                        style={{
                          width: `${barWidth}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* 2. Wg dni tygodnia (Pon–Ndz) */}
          <section className="bg-white rounded-[20px] hard-shadow-md overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#e6c6db]/55 border-b border-[#2d374a]/15">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#2d374a]" />
                <h3 className="font-title text-lg text-[#2d374a]">
                  Wg dni tygodnia
                </h3>
              </div>
              <span className="text-xs font-bold text-[#294156]/80">
                Rozkład Pn–Nd
              </span>
            </div>

            <div className="p-4 sm:p-5">
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 items-end h-44 pt-2">
              {stats.weekdayStats.map((wd) => {
                const heightPct =
                  wd.count > 0
                    ? Math.max(12, Math.round((wd.count / stats.maxWeekdayCount) * 100))
                    : 0
                const isPeak = wd.count > 0 && wd.count === stats.maxWeekdayCount

                return (
                  <div
                    key={wd.idx}
                    className="flex flex-col items-center justify-end h-full gap-1.5"
                    title={`${wd.label}: ${wd.count} wizyt`}
                  >
                    <span className="text-xs font-extrabold text-[#2d374a] tabular-nums">
                      {wd.count}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[38px] rounded-t-[8px] border border-[#2d374a]/18 transition-all duration-300 ${
                          wd.count === 0
                            ? 'bg-gray-100 border-dashed border-[#2d374a]/15 h-1.5'
                            : isPeak
                              ? 'bg-[#f3e206] shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                              : 'bg-[#c2e8fb]'
                        }`}
                        style={wd.count > 0 ? { height: `${heightPct}%` } : undefined}
                      />
                    </div>
                    <span className="text-[11px] sm:text-xs font-extrabold text-[#294156]">
                      {wd.short}
                    </span>
                  </div>
                )
              })}
            </div>
            </div>
          </section>

          {/* 3. Wg rasy psa (TOP 10) */}
          <section className="bg-white rounded-[20px] hard-shadow-md overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#b0ddd3]/55 border-b border-[#2d374a]/15">
              <div className="flex items-center gap-2">
                <Dog className="w-4 h-4 text-[#2d374a]" />
                <h3 className="font-title text-lg text-[#2d374a]">
                  Wg rasy psa (TOP 10)
                </h3>
              </div>
              <span className="text-xs font-bold text-[#294156]/80">
                Udział w wizytach
              </span>
            </div>

            <div className="p-4 sm:p-5">

            {stats.topBreeds.length === 0 ? (
              <p className="text-sm text-[#294156]/75 py-4">
                Brak uzupełnionych ras w wizytach z wybranego okresu.
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.topBreeds.map((breed, idx) => {
                  const barWidth = Math.max(
                    8,
                    Math.round((breed.count / stats.maxBreedCount) * 100)
                  )
                  return (
                    <div key={breed.norm} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-bold text-[#2d374a] truncate">
                          {idx + 1}. {breed.label}
                        </span>
                        <span className="font-semibold text-[#294156] shrink-0 tabular-nums">
                          {breed.count} ({formatPercent(breed.count, stats.totalVisits)})
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[#f9f9f9] border border-[#2d374a]/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#b0ddd3] border-r border-[#2d374a]/20 transition-all duration-300"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            </div>
          </section>

          {/* 4. Wg źródła zapisu + Charakterystyka wizyt */}
          <div className="space-y-4 sm:space-y-5">
            <section className="bg-white rounded-[20px] hard-shadow-md overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#f3e206]/30 border-b border-[#2d374a]/15">
                <div className="flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#2d374a]" />
                  <h3 className="font-title text-lg text-[#2d374a]">
                    Wg źródła zapisu
                  </h3>
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5">

              {/* Pasek skumulowany */}
              <div className="h-5 w-full rounded-full border border-[#2d374a]/18 overflow-hidden flex bg-[#f9f9f9]">
                {stats.sourceStats.map((src) => {
                  if (src.count === 0) return null
                  const pct = (src.count / stats.totalVisits) * 100
                  return (
                    <div
                      key={src.id}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: src.color,
                      }}
                      title={`${src.label}: ${src.count} (${formatPercent(src.count, stats.totalVisits)})`}
                      className="h-full border-r border-[#2d374a]/20 last:border-r-0"
                    />
                  )
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {stats.sourceStats.map((src) => (
                  <div
                    key={src.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#f9f9f9] border border-[#2d374a]/15 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 border border-[#2d374a]/35 ${src.dotClass}`}
                      />
                      <span className="font-bold text-[#2d374a] truncate">
                        {src.label}
                      </span>
                    </div>
                    <span className="font-extrabold text-[#294156] shrink-0 tabular-nums">
                      {src.count}{' '}
                      <span className="font-semibold text-[#294156]/70">
                        ({formatPercent(src.count, stats.totalVisits)})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              </div>
            </section>

            {/* Charakterystyka wizyt (z checkboxów) */}
            <section className="bg-white rounded-[20px] hard-shadow-md overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#c2e8fb]/55 border-b border-[#2d374a]/15">
                <Sparkles className="w-4 h-4 text-[#2d374a]" />
                <h3 className="font-title text-lg text-[#2d374a]">
                  Charakterystyka wizyt
                </h3>
              </div>

              <div className="p-4 sm:p-5 space-y-2.5">
                {CHARACTERISTIC_ITEMS.map(({ key, label, barColor, badgeBg, Icon }) => {
                  const count = stats.charCounts[key] || 0
                  const pct =
                    stats.totalVisits > 0
                      ? Math.round((count / stats.totalVisits) * 100)
                      : 0
                  return (
                    <div
                      key={key}
                      className="p-2.5 rounded-[12px] bg-[#f9f9f9] border border-[#2d374a]/15 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-[8px] border border-[#2d374a]/35 flex items-center justify-center shrink-0 ${badgeBg}`}
                          >
                            <Icon className="w-3.5 h-3.5 text-[#2d374a]" />
                          </span>
                          <span className="font-bold text-[#2d374a] truncate">
                            {label}
                          </span>
                        </div>
                        <span className="font-extrabold text-[#2d374a] shrink-0 tabular-nums">
                          {count}{' '}
                          <span className="font-semibold text-[#294156]/75">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white border border-[#2d374a]/20 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${count > 0 ? Math.max(4, pct) : 0}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>

          {/* 5. Plan vs Realny czas */}
          <section className="lg:col-span-2 bg-white rounded-[20px] hard-shadow-md overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#b0ddd3]/55 border-b border-[#2d374a]/15">
              <div className="flex items-center gap-2">
                <Timer className="w-5 h-5 text-[#2d374a]" />
                <h3 className="font-title text-lg sm:text-xl text-[#2d374a]">
                  Plan vs Realny czas
                </h3>
              </div>
              <span className="text-xs font-bold text-[#294156]/80">
                Tylko wizyty z wpisanym realnym czasem ({stats.planVsActual.measuredCount} z{' '}
                {stats.totalVisits})
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Mały kafelek KPI: Średnia różnica czasu + liczba zmierzonych wizyt */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#f9f9f9] rounded-[14px] border border-[#2d374a]/18 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#294156]/75">
                      Średnia różnica czasu
                    </div>
                    <div
                      className={`font-title text-2xl leading-tight mt-0.5 tabular-nums ${
                        stats.planVsActual.measuredCount > 0
                          ? getDiffTextClasses(stats.planVsActual.avgDiffMinutes)
                          : 'text-[#2d374a]/50'
                      }`}
                    >
                      {stats.planVsActual.measuredCount > 0
                        ? formatDurationDiff(stats.planVsActual.avgDiffMinutes)
                        : '—'}
                    </div>
                    <div className="text-[11px] font-semibold text-[#294156]/75">
                      na wizytę względem planu
                    </div>
                  </div>
                  <Clock className="w-5 h-5 text-[#2d374a]/70 shrink-0" />
                </div>

                <div className="bg-[#f9f9f9] rounded-[14px] border border-[#2d374a]/18 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#294156]/75">
                      Zmierzone wizyty
                    </div>
                    <div className="font-title text-2xl text-[#2d374a] leading-tight mt-0.5 tabular-nums">
                      {stats.planVsActual.measuredCount}
                    </div>
                    <div className="text-[11px] font-semibold text-[#294156]/75">
                      {stats.totalVisits > 0
                        ? `${formatPercent(stats.planVsActual.measuredCount, stats.totalVisits)} z wybranych wizyt`
                        : 'brak wizyt'}
                    </div>
                  </div>
                  <Timer className="w-5 h-5 text-[#2d374a]/70 shrink-0" />
                </div>

                <div className="bg-[#f9f9f9] rounded-[14px] border border-[#2d374a]/18 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#294156]/75">
                      Średnio plan / realnie
                    </div>
                    <div className="font-title text-xl text-[#2d374a] leading-tight mt-0.5 tabular-nums">
                      {stats.planVsActual.measuredCount > 0
                        ? `${formatDurationHm(stats.planVsActual.avgPlannedMinutes)} / ${formatDurationHm(stats.planVsActual.avgActualMinutes)}`
                        : '—'}
                    </div>
                    <div className="text-[11px] font-semibold text-[#294156]/75">
                      średni czas trwania wizyty
                    </div>
                  </div>
                  <Scissors className="w-5 h-5 text-[#2d374a]/70 shrink-0" />
                </div>
              </div>

              {stats.planVsActual.measuredCount === 0 ? (
                <div className="rounded-[14px] border border-dashed border-[#2d374a]/20 bg-[#f9f9f9]/70 p-4 text-center text-xs sm:text-sm font-semibold text-[#294156]/80">
                  Brak zmierzonych wizyt dla wybranych filtrów. Uzupełnij „Realny czas
                  pielęgnacji” w Kalendarzu (widok Dzień / edycja wizyty) lub w Historii
                  wizyt w Karcie psa.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Tabela wg wielkości / usługi */}
                  <div className="border border-[#2d374a]/15 rounded-[14px] overflow-hidden bg-[#f9f9f9]/50">
                    <div className="px-3.5 py-2.5 bg-[#c2e8fb]/40 border-b border-[#2d374a]/12 text-xs font-extrabold uppercase tracking-wide text-[#2d374a]">
                      Wg wielkości / usługi
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-[#2d374a]/12 text-[11px] font-extrabold uppercase text-[#294156]/75 bg-white/70">
                            <th className="py-2 px-3">Rozmiar</th>
                            <th className="py-2 px-2 text-right">Śr. plan</th>
                            <th className="py-2 px-2 text-right">Śr. realnie</th>
                            <th className="py-2 px-2 text-right">Różnica</th>
                            <th className="py-2 px-3 text-right">Podpowiedź</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#2d374a]/10">
                          {stats.planVsActual.sizes.map((row) => (
                            <tr key={row.id} className="bg-white/60">
                              <td className="py-2 px-3 font-bold text-[#2d374a] whitespace-nowrap">
                                {row.shortLabel}
                                {row.count > 0 && (
                                  <span className="ml-1 text-[11px] font-semibold text-[#294156]/65">
                                    ({row.count})
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums font-semibold text-[#294156]">
                                {row.count > 0 ? formatDurationHm(row.avgPlanned) : '—'}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums font-bold text-[#2d374a]">
                                {row.count > 0 ? formatDurationHm(row.avgActual) : '—'}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums">
                                {row.count > 0 ? (
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${getDiffBadgeClasses(row.avgDiff)}`}
                                  >
                                    {formatDurationDiff(row.avgDiff)}
                                  </span>
                                ) : (
                                  <span className="text-[#294156]/45">—</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                {row.count > 0 && row.avgDiff <= -15 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-[11px] font-extrabold text-emerald-800">
                                    Możesz skrócić
                                  </span>
                                ) : row.count > 0 && row.avgDiff >= 15 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-[11px] font-extrabold text-rose-800">
                                    Warto wydłużyć
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-[#294156]/55">
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Tabela TOP ras */}
                  <div className="border border-[#2d374a]/15 rounded-[14px] overflow-hidden bg-[#f9f9f9]/50">
                    <div className="px-3.5 py-2.5 bg-[#e6c6db]/40 border-b border-[#2d374a]/12 text-xs font-extrabold uppercase tracking-wide text-[#2d374a]">
                      TOP ras (zmierzone)
                    </div>
                    {stats.planVsActual.breeds.length === 0 ? (
                      <div className="p-4 text-xs font-semibold text-[#294156]/70 text-center">
                        Brak wizyt z uzupełnioną rasą wśród zmierzonych wizyt.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-[#2d374a]/12 text-[11px] font-extrabold uppercase text-[#294156]/75 bg-white/70">
                              <th className="py-2 px-3">Rasa</th>
                              <th className="py-2 px-2 text-right">Śr. plan</th>
                              <th className="py-2 px-2 text-right">Śr. realnie</th>
                              <th className="py-2 px-2 text-right">Różnica</th>
                              <th className="py-2 px-3 text-right">Podpowiedź</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#2d374a]/10">
                            {stats.planVsActual.breeds.map((row) => (
                              <tr key={row.norm} className="bg-white/60">
                                <td className="py-2 px-3 font-bold text-[#2d374a] max-w-[150px] truncate">
                                  <span title={row.label}>{row.label}</span>
                                  <span className="ml-1 text-[11px] font-semibold text-[#294156]/65">
                                    ({row.count})
                                  </span>
                                </td>
                                <td className="py-2 px-2 text-right tabular-nums font-semibold text-[#294156]">
                                  {formatDurationHm(row.avgPlanned)}
                                </td>
                                <td className="py-2 px-2 text-right tabular-nums font-bold text-[#2d374a]">
                                  {formatDurationHm(row.avgActual)}
                                </td>
                                <td className="py-2 px-2 text-right tabular-nums">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${getDiffBadgeClasses(row.avgDiff)}`}
                                  >
                                    {formatDurationDiff(row.avgDiff)}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right whitespace-nowrap">
                                  {row.avgDiff <= -15 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-[11px] font-extrabold text-emerald-800">
                                      Możesz skrócić
                                    </span>
                                  ) : row.avgDiff >= 15 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-[11px] font-extrabold text-rose-800">
                                      Warto wydłużyć
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-[#294156]/55">
                                      —
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 6. Top najwierniejszych klientów (Wg liczby wizyt) */}
          <section className="lg:col-span-2 bg-white rounded-[20px] hard-shadow-md overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 bg-[#e6c6db]/55 border-b border-[#2d374a]/15">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#2d374a]" />
                <h3 className="font-title text-lg sm:text-xl text-[#2d374a]">
                  Top najwierniejszych klientów
                </h3>
              </div>
              <span className="text-xs font-bold text-[#294156]/80">
                Kliknij, aby otworzyć kartę psa
              </span>
            </div>

            <div className="p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {stats.topClients.map((client, idx) => (
                <button
                  key={client.key}
                  type="button"
                  onClick={() => onSelectDogKey?.(client.key)}
                  className="w-full text-left p-3 rounded-[14px] bg-[#f9f9f9] hover:bg-[#f3e206]/40 border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] flex items-center justify-between gap-3 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-[10px] border border-[#2d374a]/18 flex items-center justify-center font-title text-sm shrink-0 ${
                        idx === 0
                          ? 'bg-[#f3e206] text-[#2d374a]'
                          : idx === 1
                            ? 'bg-[#c2e8fb] text-[#2d374a]'
                            : idx === 2
                              ? 'bg-[#e6c6db] text-[#2d374a]'
                              : 'bg-white text-[#294156]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm sm:text-base text-[#2d374a] truncate">
                        {client.name}
                      </div>
                      <div className="text-xs text-[#294156]/80 truncate">
                        {client.breed || 'Rasa nieznana'}
                        {client.ownerName ? ` · ${client.ownerName}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-extrabold text-sm text-[#2d374a] tabular-nums">
                        {client.count} {client.count === 1 ? 'wizyta' : client.count < 5 ? 'wizyty' : 'wizyt'}
                      </div>
                      <div className="text-[11px] font-semibold text-[#294156]/70 tabular-nums">
                        {formatDurationHm(client.totalMinutes)} ·{' '}
                        <span className="font-bold text-[#2d374a]">
                          {formatPrice(client.totalRevenue)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#2d374a]/60" />
                  </div>
                </button>
              ))}
            </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
