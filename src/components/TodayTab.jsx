import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Dog,
  FileText,
  MessageSquare,
  Phone,
  Scissors,
  StickyNote,
  Sun,
  User,
} from 'lucide-react'
import {
  ActualDurationBadge,
  formatActualDurationHm,
  getPlannedBookingMinutes,
} from './ActualDurationControl'
import VisitCompletionPanel from './VisitCompletionPanel'
import VisitPhotosSection from './VisitPhotosSection'
import {
  formatPrice,
  formatPriceDiff,
  getBookingPrice,
  getBookingServiceShortLabel,
  getPriceDiffBadgeClasses,
} from '../constants/services'
import { updateBookingVisitDetails } from '../services/bookingService'
import { getOptimizedDogPhotoUrl } from '../services/cloudinaryService'
import {
  findMatchingDog,
  normalizeDogName,
  normalizePhone,
  parseDogNameAndBreed,
  resolveBookingDogDisplay,
} from '../services/dogService'
import {
  getCalendarVisibleDogTags,
  getDogTagCategory,
  getDogTagPillStyle,
  hasAnyGroomingRecipeValue,
  normalizeGroomingRecipe,
} from '../constants/dogTags'
import { getDailyPastelColor, getNataliaGreeting } from '../constants/greetings'
import {
  getTodayDateStr,
  minutesToTime,
  timeToMinutes,
} from '../utils/slots'

function addDaysToDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + deltaDays)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function formatTodayHeaderDate(dateObj) {
  const formatted = dateObj.toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

function formatTomorrowHeaderDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function renderGreetingWithHighlight(text) {
  const parts = text.split('Natalia')
  if (parts.length === 1) return text

  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && (
        <span className="font-extrabold">Natalia</span>
      )}
    </Fragment>
  ))
}

function getBookingStartMin(booking) {
  return timeToMinutes(booking.startTime || booking.time || '00:00')
}

function getBookingEndMin(booking) {
  if (booking.endTime) {
    const end = timeToMinutes(booking.endTime)
    if (end > 0) return end
  }
  return getBookingStartMin(booking) + getPlannedBookingMinutes(booking)
}

function getCleanTelPhone(phone) {
  if (!phone) return ''
  return String(phone).replace(/\s+/g, '')
}

function formatSmsPhoneWithPL(phone) {
  if (!phone) return ''
  const raw = String(phone).trim()
  if (raw.startsWith('+')) {
    return `+${raw.slice(1).replace(/\D/g, '')}`
  }
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length === 9) return `+48${digits}`
  if (digits.length === 11 && digits.startsWith('48')) return `+${digits}`
  return digits
}

function getDogCardKey(booking, matchedDog) {
  if (matchedDog?.id) return `dog:${matchedDog.id}`
  const { name } = parseDogNameAndBreed(booking.dogName)
  const normPhone = normalizePhone(booking.phone)
  const normName = (name || normalizeDogName(booking.dogName) || '').toLowerCase()
  return `virtual:${normPhone}::${normName}`
}

function getSuggestedBookingPrice(booking, allBookings, matchedDog) {
  const normPhone = normalizePhone(booking.phone)
  const { name } = parseDogNameAndBreed(booking.dogName)
  const normName = normalizeDogName(name || booking.dogName)

  const pastWithActualPrice = allBookings
    .filter((b) => {
      if (b.id === booking.id) return false
      if (!(Number(b.actualPrice) > 0)) return false
      if (matchedDog?.id && b.dogId && b.dogId === matchedDog.id) return true
      const bPhone = normalizePhone(b.phone)
      const { name: bParsedName } = parseDogNameAndBreed(b.dogName)
      const bName = normalizeDogName(bParsedName || b.dogName)
      return Boolean(normPhone && bPhone === normPhone && normName && bName === normName)
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return (b.startTime || b.time || '').localeCompare(a.startTime || a.time || '')
    })

  if (pastWithActualPrice.length > 0) {
    return Number(pastWithActualPrice[0].actualPrice)
  }

  return getBookingPrice(booking)
}

function getDogStatusLamp(tags) {
  const validTags = getCalendarVisibleDogTags(tags)
  if (validTags.length === 0) return null

  const warningTags = validTags.filter((t) => getDogTagCategory(t) === 'warning')
  if (warningTags.length > 0) {
    return {
      colorClass: 'bg-[#ed254f] shadow-[0_0_0_3px_rgba(237,37,79,0.18)]',
      title: `Uwaga: ${warningTags.join(', ')}`,
    }
  }

  const mediumTags = validTags.filter((t) => {
    const cat = getDogTagCategory(t)
    return cat === 'health' || cat === 'organizational' || cat === 'custom'
  })
  if (mediumTags.length > 0) {
    return {
      colorClass: 'bg-amber-400 shadow-[0_0_0_3px_rgba(251,191,36,0.28)]',
      title: `Średnio łatwy / wymaga uwagi: ${mediumTags.join(', ')}`,
    }
  }

  return {
    colorClass: 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.22)]',
    title: `Łatwy / pozytywny: ${validTags.join(', ')}`,
  }
}

function GroomingRecipeCompact({ recipe, compact = false }) {
  const norm = normalizeGroomingRecipe(recipe)
  if (!hasAnyGroomingRecipeValue(norm)) return null

  const fields = [
    { key: 'body', label: 'Ciało', value: norm.body },
    { key: 'head', label: 'Głowa', value: norm.head },
    { key: 'paws', label: 'Łapy', value: norm.paws },
    { key: 'ears', label: 'Uszy', value: norm.ears },
  ].filter((f) => f.value)

  return (
    <div
      className={`rounded-[12px] border border-[#2d374a]/15 bg-white/85 ${
        compact ? 'p-2.5' : 'p-3'
      } space-y-1.5`}
    >
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]">
        <Scissors className="w-3.5 h-3.5 text-[#2d374a]" />
        <span>Receptura strzyżenia</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
        {fields.map((field) => (
          <div
            key={field.key}
            className="bg-[#f9f9f9] border border-[#2d374a]/10 rounded-[8px] px-2.5 py-1.5 text-[#294156]"
          >
            <span className="font-extrabold text-[#2d374a]">{field.label}: </span>
            <span className="font-medium break-words">{field.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TodayTab({
  bookings = [],
  dogs = [],
  onOpenDogCard,
  onZoomImage,
}) {
  const [now, setNow] = useState(() => new Date())
  const [expandedBookingIds, setExpandedBookingIds] = useState(() => new Set())
  const [isTodayExpanded, setIsTodayExpanded] = useState(true)
  const [isTomorrowExpanded, setIsTomorrowExpanded] = useState(true)

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date())
    }, 30000)
    return () => clearInterval(timer)
  }, [])

  const todayStr = getTodayDateStr()
  const tomorrowStr = useMemo(() => addDaysToDateStr(todayStr, 1), [todayStr])

  const todayBookings = useMemo(() => {
    return bookings
      .filter((b) => b.date === todayStr)
      .slice()
      .sort((a, b) => {
        const aTime = a.startTime || a.time || ''
        const bTime = b.startTime || b.time || ''
        return aTime.localeCompare(bTime)
      })
  }, [bookings, todayStr])

  const tomorrowBookings = useMemo(() => {
    return bookings
      .filter((b) => b.date === tomorrowStr)
      .slice()
      .sort((a, b) => {
        const aTime = a.startTime || a.time || ''
        const bTime = b.startTime || b.time || ''
        return aTime.localeCompare(bTime)
      })
  }, [bookings, tomorrowStr])

  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const isEvening = now.getHours() >= 18

  const greetingText = useMemo(() => {
    return getNataliaGreeting({
      date: now,
      count: todayBookings.length,
    })
  }, [dayKey, isEvening, todayBookings.length])

  const greetingBgColor = useMemo(() => {
    return getDailyPastelColor(now)
  }, [dayKey])

  const daySummary = useMemo(() => {
    if (todayBookings.length === 0) {
      return {
        count: 0,
        completedCount: 0,
        start: '—',
        end: '—',
        revenue: 0,
        actualRevenue: 0,
        completedSuggestedRevenue: 0,
        priceDiff: 0,
        hasCompletedWithPrice: false,
        plannedDurationSum: 0,
        actualDurationSum: 0,
        durationDiff: 0,
        hasCompletedWithDuration: false,
      }
    }
    const first = todayBookings[0]
    const last = todayBookings[todayBookings.length - 1]
    const start = first.startTime || first.time || '—'
    const end = last.endTime || minutesToTime(getBookingEndMin(last))
    const revenue = todayBookings.reduce((sum, b) => sum + getBookingPrice(b), 0)
    const completedToday = todayBookings.filter((b) => b.status === 'completed')
    const completedWithPrice = completedToday.filter((b) => Number(b.actualPrice) > 0)
    const actualRevenue = completedWithPrice.reduce(
      (sum, b) => sum + Number(b.actualPrice),
      0
    )
    const completedSuggestedRevenue = completedWithPrice.reduce((sum, b) => {
      const matchedDog = findMatchingDog(dogs, {
        dogId: b.dogId,
        dogName: b.dogName,
        phone: b.phone,
      })
      return sum + getSuggestedBookingPrice(b, bookings, matchedDog)
    }, 0)
    const hasCompletedWithPrice = completedWithPrice.length > 0
    const priceDiff = hasCompletedWithPrice
      ? Math.round(actualRevenue - completedSuggestedRevenue)
      : 0

    const completedWithDuration = completedToday.filter(
      (b) => Number(b.actualDurationMinutes) > 0
    )
    const hasCompletedWithDuration = completedWithDuration.length > 0
    const plannedDurationSum = completedWithDuration.reduce(
      (sum, b) => sum + getPlannedBookingMinutes(b),
      0
    )
    const actualDurationSum = completedWithDuration.reduce(
      (sum, b) => sum + Math.round(Number(b.actualDurationMinutes)),
      0
    )
    const durationDiff = hasCompletedWithDuration
      ? Math.round(actualDurationSum - plannedDurationSum)
      : 0

    return {
      count: todayBookings.length,
      completedCount: completedToday.length,
      start,
      end,
      revenue,
      actualRevenue,
      completedSuggestedRevenue,
      priceDiff,
      hasCompletedWithPrice,
      plannedDurationSum,
      actualDurationSum,
      durationDiff,
      hasCompletedWithDuration,
    }
  }, [todayBookings, bookings, dogs])

  const handleToggleCompleted = async (booking) => {
    const isCompleted = booking.status === 'completed'
    if (!isCompleted) {
      setExpandedBookingIds((prev) => {
        const next = new Set(prev)
        next.add(booking.id)
        return next
      })
      await updateBookingVisitDetails(booking.id, { status: 'completed' })
    } else {
      await updateBookingVisitDetails(booking.id, { status: 'scheduled' })
    }
  }

  const toggleExpanded = (bookingId) => {
    setExpandedBookingIds((prev) => {
      const next = new Set(prev)
      if (next.has(bookingId)) {
        next.delete(bookingId)
      } else {
        next.add(bookingId)
      }
      return next
    })
  }

  return (
    <div className="space-y-5">
      {/* 1. Nagłówek powitalny */}
      <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
        <div
          className="p-5 sm:p-6 border-b border-[#2d374a]/12 space-y-2 transition-colors duration-300"
          style={{ backgroundColor: greetingBgColor }}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#294156]/80">
            <Sun className="w-4 h-4 text-[#2d374a]" />
            <span>{formatTodayHeaderDate(now)}</span>
          </div>

          <h1 className="font-title text-2xl sm:text-3xl text-[#2d374a] m-0 leading-snug">
            {renderGreetingWithHighlight(greetingText)}
          </h1>
        </div>

        {/* Minimalistyczne kafelki podsumowania dnia */}
        <div className="p-3 sm:p-5 grid grid-cols-3 gap-1.5 sm:gap-3 bg-white">
          <div className="rounded-[12px] sm:rounded-[16px] bg-[#f9f9f9] border border-[#2d374a]/15 px-1.5 py-2 sm:p-3 text-center min-w-0">
            <p className="text-[10px] sm:text-xs font-bold text-[#294156]/75 m-0 truncate">
              Start – Koniec
            </p>
            {daySummary.count === 0 ? (
              <p className="font-title text-lg sm:text-2xl text-[#2d374a] m-0 mt-0.5 tabular-nums leading-tight">
                —
              </p>
            ) : (
              <div className="mt-0.5 space-y-0.5">
                <p className="font-title text-base sm:text-xl text-[#2d374a] m-0 tabular-nums leading-tight">
                  {daySummary.start}
                </p>
                <p className="font-title text-sm sm:text-lg text-[#294156]/70 m-0 tabular-nums leading-tight">
                  {daySummary.end}
                </p>
              </div>
            )}
          </div>

          <div
            title={
              daySummary.hasCompletedWithDuration
                ? `Realnie: ${formatActualDurationHm(daySummary.actualDurationSum)} vs plan: ${formatActualDurationHm(daySummary.plannedDurationSum)}`
                : 'Uzupełnij realny czas po zakończeniu wizyty, aby zobaczyć bilans'
            }
            className={`rounded-[12px] sm:rounded-[16px] border px-1.5 py-2 sm:p-3 text-center min-w-0 ${
              !daySummary.hasCompletedWithDuration || daySummary.durationDiff === 0
                ? 'bg-[#f9f9f9] border-[#2d374a]/15'
                : daySummary.durationDiff < 0
                ? 'bg-emerald-50/75 border-emerald-500/30'
                : 'bg-rose-50/75 border-rose-500/30'
            }`}
          >
            <p className="text-[10px] sm:text-xs font-bold text-[#294156]/75 m-0 truncate">
              Bilans czasu
            </p>
            {!daySummary.hasCompletedWithDuration ? (
              <p className="font-title text-lg sm:text-2xl text-[#2d374a] m-0 mt-0.5 tabular-nums leading-tight">
                —
              </p>
            ) : (
              <>
                <p
                  className={`font-title text-lg sm:text-2xl m-0 mt-0.5 tabular-nums leading-tight truncate ${
                    daySummary.durationDiff < 0
                      ? 'text-emerald-800'
                      : daySummary.durationDiff > 0
                      ? 'text-rose-800'
                      : 'text-[#2d374a]'
                  }`}
                >
                  {daySummary.durationDiff === 0
                    ? '0 min'
                    : formatActualDurationHm(Math.abs(daySummary.durationDiff))}
                </p>
                <span
                  className={`inline-block mt-1 px-1.5 py-0.2 rounded-full border text-[9px] sm:text-[11px] font-extrabold ${
                    daySummary.durationDiff < 0
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : daySummary.durationDiff > 0
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {daySummary.durationDiff < 0
                    ? 'zaoszczędzono'
                    : daySummary.durationDiff > 0
                    ? 'stracono'
                    : 'na czas'}
                </span>
              </>
            )}
          </div>

          <div className="rounded-[12px] sm:rounded-[16px] bg-[#d8f3dc]/65 border border-[#2d374a]/18 px-1.5 py-2 sm:p-3 text-center min-w-0">
            <p className="text-[10px] sm:text-xs font-bold text-[#294156]/80 m-0 truncate">
              Utarg dziś
            </p>
            <p className="font-title text-lg sm:text-2xl text-[#2d374a] m-0 mt-0.5 tabular-nums leading-tight truncate">
              {formatPrice(daySummary.actualRevenue)}
            </p>
            {daySummary.revenue > 0 && (
              <p className="text-[9px] sm:text-[11px] font-bold text-[#294156]/65 m-0 truncate tabular-nums">
                plan: {formatPrice(daySummary.revenue)}
              </p>
            )}
            {daySummary.hasCompletedWithPrice && (
              <span
                title={`Zrealizowane wizyty: ${formatPrice(daySummary.actualRevenue)} vs sugerowane ${formatPrice(daySummary.completedSuggestedRevenue)}`}
                className={`inline-block mt-1 px-1.5 py-0.2 rounded-full border text-[10px] sm:text-[11px] font-extrabold tabular-nums ${getPriceDiffBadgeClasses(daySummary.priceDiff)}`}
              >
                {formatPriceDiff(daySummary.priceDiff)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 2. Animowana lista dzisiejszych wizyt */}
      <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isTodayExpanded}
          onClick={() => setIsTodayExpanded((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setIsTodayExpanded((prev) => !prev)
            }
          }}
          className={`flex items-center justify-between gap-2 p-4 sm:px-6 sm:py-4 bg-[#c2e8fb]/55 hover:bg-[#c2e8fb]/75 transition-colors cursor-pointer select-none ${
            isTodayExpanded ? 'border-b border-[#2d374a]/15' : ''
          }`}
        >
          <div className="flex items-center gap-2">
            <Coffee className="w-5 h-5 text-[#2d374a]" />
            <h2 className="font-title text-xl sm:text-2xl text-[#2d374a] m-0">
              Dzisiejsze wizyty
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-[#2d374a]/15 text-xs font-extrabold text-[#2d374a] tabular-nums">
            {todayBookings.length}
          </span>
        </div>

        {isTodayExpanded && (
        <div className="p-4 sm:p-6">
        {todayBookings.length === 0 ? (
          <div className="rounded-[16px] bg-[#f9f9f9] border border-dashed border-[#2d374a]/20 p-6 text-center space-y-1">
            <Dog className="w-8 h-8 text-[#294156]/45 mx-auto" />
            <p className="font-bold text-base text-[#2d374a] m-0">
              Brak zaplanowanych wizyt na dziś
            </p>
            <p className="text-sm font-medium text-[#294156]/75 m-0">
              Czas na spokojną kawę i przygotowanie salonu.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayBookings.map((booking, idx) => {
              const isExpanded = expandedBookingIds.has(booking.id)
              const isCompleted = booking.status === 'completed'
              const matchedDog = findMatchingDog(dogs, {
                dogId: booking.dogId,
                dogName: booking.dogName,
                phone: booking.phone,
              })
              const display = resolveBookingDogDisplay(booking, matchedDog)
              const displayName = display.dogName || 'Pies'
              const displayBreed = display.breed
              const displayOwnerName = display.ownerName
              const displayPhone = display.phone
              const allTags = getCalendarVisibleDogTags(matchedDog?.tags)
              const statusLamp = getDogStatusLamp(allTags)
              const cleanPhone = getCleanTelPhone(displayPhone)
              const dogKey = getDogCardKey(booking, matchedDog)
              const startTime = booking.startTime || booking.time || ''
              const bookingPrice = getBookingPrice(booking)
              const serviceLabel = getBookingServiceShortLabel(booking)
              const hasRecipe = hasAnyGroomingRecipeValue(matchedDog?.groomingRecipe)
              const savedVisitNote = booking.visitNote || booking.visitNotes || ''
              const suggestedPrice = getSuggestedBookingPrice(
                booking,
                bookings,
                matchedDog
              )
              const actualDurationNum = Number(booking.actualDurationMinutes)
              const hasActualDuration =
                Number.isFinite(actualDurationNum) && actualDurationNum > 0
              const actualPriceNum = Number(booking.actualPrice)
              const hasActualPrice =
                Number.isFinite(actualPriceNum) && actualPriceNum > 0
              const priceDiff =
                hasActualPrice && suggestedPrice > 0
                  ? Math.round(actualPriceNum - suggestedPrice)
                  : 0
              const hasVisitSummary =
                hasActualDuration || hasActualPrice || Boolean(booking.paymentMethod)

              return (
                <article
                  key={booking.id}
                  style={{ animationDelay: `${idx * 65}ms` }}
                  className={`today-stagger-item rounded-[16px] border overflow-hidden transition-all hover:shadow-[0_4px_12px_rgba(45,55,74,0.1)] ${
                    isCompleted
                      ? 'bg-emerald-50/45 border-emerald-500/60'
                      : 'bg-[#f9f9f9] border-[#2d374a]/18'
                  }`}
                >
                  {/* Wersja zwinięta / nagłówek akordeonu */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(booking.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggleExpanded(booking.id)
                      }
                    }}
                    className={`p-3 sm:p-4 cursor-pointer select-none transition-colors ${
                      isCompleted ? 'hover:bg-emerald-50/80' : 'hover:bg-[#f3f5f8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 sm:gap-4">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {/* Góra karty: godzina, cena, krótka etykieta usługi */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs sm:text-sm font-extrabold tabular-nums shrink-0 ${
                              isCompleted
                                ? 'bg-emerald-100/70 border-emerald-400/50 text-[#2d374a]/65 line-through'
                                : 'bg-[#f3e206] border-[#2d374a]/18 text-[#2d374a]'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            <span>
                              {startTime}
                              {booking.endTime ? ` – ${booking.endTime}` : ''}
                            </span>
                          </span>

                          {bookingPrice > 0 && (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#d8f3dc] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] tabular-nums">
                              {formatPrice(bookingPrice)}
                            </span>
                          )}

                          {serviceLabel && (
                            <span
                              title={booking.serviceName || serviceLabel}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#2d374a]/15 text-xs font-extrabold text-[#2d374a]"
                            >
                              <Scissors className="w-3.5 h-3.5 shrink-0 text-[#294156]/70" />
                              <span>{serviceLabel}</span>
                            </span>
                          )}
                        </div>

                        {/* Dane psa i kontakt (układ jak w kalendarzu) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#294156]">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
                              <Dog className="w-4 h-4 text-[#2d374a] shrink-0" />
                              {statusLamp && (
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusLamp.colorClass}`}
                                  title={statusLamp.title}
                                />
                              )}
                              <span
                                className={
                                  isCompleted ? 'text-[#2d374a]/75' : 'text-[#2d374a]'
                                }
                              >
                                {displayName}
                                {displayBreed ? ` (${displayBreed})` : ''}
                              </span>
                            </div>

                            {allTags.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 pl-6">
                                {allTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight ${getDogTagPillStyle(tag)}`}
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-bold text-sm sm:text-base self-start">
                            {displayOwnerName && (
                              <div className="flex items-center gap-2">
                                <User className="w-4 h-4 text-[#2d374a] shrink-0" />
                                <span>{displayOwnerName}</span>
                              </div>
                            )}

                            {displayPhone && (
                              <div className="flex items-center gap-2">
                                <Phone className="w-4 h-4 text-[#2d374a] shrink-0" />
                                <a
                                  href={`tel:${cleanPhone}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="underline decoration-[#2d374a]/35 hover:decoration-[#2d374a] text-[#294156]"
                                >
                                  {displayPhone}
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Miniaturka, ikona karty psa + strzałka akordeonu */}
                      <div className="flex items-start gap-1.5 sm:gap-2 shrink-0">
                        {matchedDog?.photoUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onZoomImage?.({
                                src: matchedDog.photoUrl,
                                alt: displayName,
                              })
                            }}
                            aria-label={`Powiększ zdjęcie: ${displayName}`}
                            title="Kliknij, aby powiększyć"
                            className="p-0 border-0 bg-transparent rounded-full cursor-pointer shrink-0 group"
                          >
                            <img
                              src={getOptimizedDogPhotoUrl(
                                matchedDog.photoUrl,
                                'c_fill,w_160,h_160,q_auto,f_auto',
                                matchedDog.photoCrop
                              )}
                              alt={displayName}
                              loading="lazy"
                              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-[#2d374a]/20 shadow-[0_2px_6px_rgba(45,55,74,0.14)] group-hover:scale-105 transition-transform object-cover bg-white ${
                                isCompleted ? 'opacity-80' : ''
                              }`}
                            />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenDogCard?.(dogKey)
                          }}
                          title={`Karta psa: ${displayName}`}
                          aria-label={`Karta psa: ${displayName}`}
                          className="w-9 h-9 rounded-full bg-[#e6f6f2] hover:bg-[#b0ddd3] border border-[#2d374a]/18 hover:border-[#2d374a]/35 flex items-center justify-center text-[#2d374a] cursor-pointer transition-colors shrink-0"
                        >
                          <BookOpen className="w-4 h-4" />
                        </button>

                        <span
                          className={`w-8 h-9 rounded-full flex items-center justify-center text-[#294156] transition-transform duration-300 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isCompleted}
                        aria-label={`Oznacz wizytę ${displayName} jako odbytą`}
                        title={isCompleted ? 'Odznacz jako nieodbytą' : 'Oznacz jako odbytą'}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleCompleted(booking)
                        }}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-[12px] border transition-colors cursor-pointer shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-100/90 border-emerald-500/50 text-emerald-900'
                            : 'bg-white hover:bg-[#c2e8fb]/50 border-[#2d374a]/20 text-[#294156]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-[6px] flex items-center justify-center border transition-colors ${
                            isCompleted
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-[#2d374a]/35'
                          }`}
                        >
                          {isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold leading-none">
                          Odbyta
                        </span>
                      </button>

                      {cleanPhone && (
                        <>
                          <a
                            href={`tel:${cleanPhone}`}
                            onClick={(e) => e.stopPropagation()}
                            title={`Zadzwoń: ${displayPhone}`}
                            aria-label={`Zadzwoń do ${displayName}`}
                            className="w-9 h-9 rounded-full bg-white hover:bg-[#b0ddd3] border border-[#2d374a]/18 flex items-center justify-center text-[#2d374a] transition-colors shrink-0"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                          <a
                            href={`sms:${cleanPhone}`}
                            onClick={(e) => e.stopPropagation()}
                            title={`Wyślij SMS: ${displayPhone}`}
                            aria-label={`Wyślij SMS do ${displayName}`}
                            className="w-9 h-9 rounded-full bg-white hover:bg-[#f3e206] border border-[#2d374a]/18 flex items-center justify-center text-[#2d374a] transition-colors shrink-0"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </a>
                        </>
                      )}
                    </div>

                    {hasVisitSummary && (
                      <div className="mt-2.5 pt-2.5 border-t border-dashed border-[#2d374a]/15 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#294156]/65">
                          Podsumowanie:
                        </span>
                        <ActualDurationBadge
                          plannedMinutes={getPlannedBookingMinutes(booking)}
                          actualMinutes={booking.actualDurationMinutes}
                        />
                        {(hasActualPrice || booking.paymentMethod) && (
                          <span
                            title={
                              hasActualPrice && suggestedPrice > 0
                                ? `Sugerowana: ${formatPrice(suggestedPrice)} · Realnie: ${formatPrice(actualPriceNum)}`
                                : undefined
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-emerald-500/40 text-xs font-extrabold text-[#2d374a] tabular-nums"
                          >
                            <Banknote className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                            {hasActualPrice && <span>{formatPrice(actualPriceNum)}</span>}
                            {hasActualPrice && suggestedPrice > 0 && priceDiff !== 0 && (
                              <span
                                className={`px-1.5 py-0.2 rounded-full border text-[11px] font-extrabold ${getPriceDiffBadgeClasses(priceDiff)}`}
                              >
                                {formatPriceDiff(priceDiff)}
                              </span>
                            )}
                            {hasActualPrice && booking.paymentMethod && (
                              <span className="text-[#294156]/45">·</span>
                            )}
                            {booking.paymentMethod && (
                              <span className="text-emerald-800">{booking.paymentMethod}</span>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Wersja rozwinięta (płynne rozwijanie CSS transition) */}
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                      isExpanded
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-3.5 sm:px-4 pb-4 pt-2 border-t border-[#2d374a]/10 space-y-3 bg-white/60">
                        {matchedDog?.generalNotes?.trim() && (
                          <div className="flex items-start gap-2 text-xs sm:text-sm font-medium text-[#294156] bg-white border border-[#2d374a]/12 rounded-[10px] px-3 py-2">
                            <StickyNote className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                            <span className="whitespace-pre-line break-words">
                              {matchedDog.generalNotes.trim()}
                            </span>
                          </div>
                        )}

                        {booking.notes && (
                          <div className="flex items-start gap-2 text-xs sm:text-sm font-medium text-[#294156] bg-[#c2e8fb]/40 border border-[#2d374a]/15 rounded-[10px] px-3 py-2">
                            <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                            <span>{booking.notes}</span>
                          </div>
                        )}

                        {savedVisitNote && !isCompleted && (
                          <div className="flex items-start gap-2 text-xs sm:text-sm font-medium text-[#294156] bg-[#f3e206]/25 border border-[#2d374a]/15 rounded-[10px] px-3 py-2">
                            <FileText className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                            <span>
                              <strong className="font-bold">Notatka z wizyty:</strong>{' '}
                              {savedVisitNote}
                            </span>
                          </div>
                        )}

                        {hasRecipe && (
                          <GroomingRecipeCompact
                            recipe={matchedDog?.groomingRecipe}
                            compact
                          />
                        )}

                        {!isCompleted && (
                          <VisitPhotosSection
                            booking={booking}
                            dogName={displayName}
                            onZoomImage={onZoomImage}
                          />
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onOpenDogCard?.(dogKey)}
                            className="btn-base px-4 py-2 !min-h-[40px] rounded-[12px] bg-[#b0ddd3] hover:bg-[#9ad2c5] font-bold text-xs sm:text-sm text-[#2d374a]"
                          >
                            <BookOpen className="w-4 h-4 shrink-0" />
                            <span>Otwórz kartę</span>
                          </button>
                        </div>

                        {isCompleted && (
                          <VisitCompletionPanel
                            booking={booking}
                            suggestedPrice={suggestedPrice}
                            dogName={displayName}
                            onZoomImage={onZoomImage}
                            onSave={(details) =>
                              updateBookingVisitDetails(booking.id, {
                                status: 'completed',
                                ...details,
                              })
                            }
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        </div>
        )}
      </section>

      {/* 4. Sekcja „Do potwierdzenia / Jutro” */}
      <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isTomorrowExpanded}
          onClick={() => setIsTomorrowExpanded((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setIsTomorrowExpanded((prev) => !prev)
            }
          }}
          className={`flex flex-wrap items-center justify-between gap-2 p-4 sm:px-6 sm:py-4 bg-[#e6c6db]/55 hover:bg-[#e6c6db]/75 transition-colors cursor-pointer select-none ${
            isTomorrowExpanded ? 'border-b border-[#2d374a]/15' : ''
          }`}
        >
          <div className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#2d374a]" />
            <div>
              <h2 className="font-title text-xl sm:text-2xl text-[#2d374a] m-0">
                Do potwierdzenia / Jutro
              </h2>
              <p className="text-xs font-semibold text-[#294156]/75 m-0 capitalize">
                {formatTomorrowHeaderDate(tomorrowStr)}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-[#2d374a]/15 text-xs font-extrabold text-[#2d374a] tabular-nums">
            {tomorrowBookings.length}
          </span>
        </div>

        {isTomorrowExpanded && (
        <div className="p-4 sm:p-6">
        {tomorrowBookings.length === 0 ? (
          <div className="rounded-[16px] bg-[#f9f9f9] border border-dashed border-[#2d374a]/20 p-5 text-center">
            <p className="font-bold text-sm sm:text-base text-[#294156]/80 m-0">
              Brak zaplanowanych wizyt na jutro.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {tomorrowBookings.map((booking) => {
              const matchedDog = findMatchingDog(dogs, {
                dogId: booking.dogId,
                dogName: booking.dogName,
                phone: booking.phone,
              })
              const display = resolveBookingDogDisplay(booking, matchedDog)
              const displayName = display.dogName || 'pieska'
              const displayBreed = display.breed
              const displayOwnerName = display.ownerName
              const allTags = getCalendarVisibleDogTags(matchedDog?.tags)
              const statusLamp = getDogStatusLamp(allTags)
              const visitTime = booking.startTime || booking.time || ''
              const smsPhone = formatSmsPhoneWithPL(display.phone)
              const smsBody = encodeURIComponent(
                `Cześć! Przypominam o jutrzejszej wizycie ${displayName} o godzinie ${visitTime}. Do zobaczenia w salonie!`
              )
              const smsHref = smsPhone ? `sms:${smsPhone}?body=${smsBody}` : null

              return (
                <div
                  key={booking.id}
                  className="rounded-[16px] bg-[#f9f9f9] border border-[#2d374a]/15 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#c2e8fb] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] tabular-nums shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{visitTime}</span>
                    </span>

                    {matchedDog?.photoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onZoomImage?.({
                            src: matchedDog.photoUrl,
                            alt: displayName,
                          })
                        }
                        aria-label={`Powiększ zdjęcie: ${displayName}`}
                        title="Kliknij, aby powiększyć"
                        className="p-0 border-0 bg-transparent rounded-full cursor-pointer shrink-0 group"
                      >
                        <img
                          src={getOptimizedDogPhotoUrl(
                            matchedDog.photoUrl,
                            'c_fill,w_96,h_96,q_auto,f_auto',
                            matchedDog.photoCrop
                          )}
                          alt={displayName}
                          loading="lazy"
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#2d374a]/20 shadow-[0_2px_6px_rgba(45,55,74,0.14)] group-hover:scale-105 transition-transform object-cover bg-white"
                        />
                      </button>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {statusLamp && (
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusLamp.colorClass}`}
                            title={statusLamp.title}
                          />
                        )}
                        <span className="font-bold text-sm sm:text-base text-[#2d374a]">
                          {displayName}
                        </span>
                        {displayBreed && (
                          <span className="text-xs sm:text-sm font-semibold text-[#294156]/75">
                            ({displayBreed})
                          </span>
                        )}
                      </div>
                      {displayOwnerName && (
                        <span className="block text-xs font-medium text-[#294156]/70">
                          {displayOwnerName}
                        </span>
                      )}
                      {allTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {allTags.map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold leading-tight ${getDogTagPillStyle(tag)}`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {smsHref ? (
                    <a
                      href={smsHref}
                      className="btn-base px-3.5 py-2 !min-h-[40px] rounded-[12px] bg-[#f3e206] hover:bg-[#e5d505] font-extrabold text-xs sm:text-sm text-[#2d374a] shrink-0"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      <span>Przypomnij SMS</span>
                    </a>
                  ) : (
                    <span className="text-xs font-semibold text-[#294156]/55">
                      Brak numeru
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
        </div>
        )}
      </section>
    </div>
  )
}
