export function timeToMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return 0
  const [h, m] = timeStr.split(':').map(Number)
  return h * 60 + m
}

export function minutesToTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatDurationLabel(minutes) {
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours === 0) return `${mins} min`
  if (mins === 0) return `${hours} godz.`
  return `${hours} godz. ${mins} min`
}

export function getTodayDateStr() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatPolishDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dateObj = new Date(y, m - 1, d)
  return dateObj.toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatShortDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dateObj = new Date(y, m - 1, d)
  return {
    dayNum: d,
    weekday: dateObj.toLocaleDateString('pl-PL', { weekday: 'short' }),
    monthShort: dateObj.toLocaleDateString('pl-PL', { month: 'short' }),
  }
}

/**
 * Generuje listę wolnych slotów czasowych (co `stepMinutes`, domyślnie 30 min)
 * dla danego dnia i wybranej długości usługi, wyłącznie w ramach ciągłych
 * wolnych okienek, w których usługa zmieści się w całości przed kolejną
 * rezerwacją lub przed końcem pracy dnia.
 */
export function generateAvailableSlots(
  dayConfig,
  dayBookings = [],
  serviceDurationMinutes,
  stepMinutes = 30,
  ignorePast = false
) {
  if (!dayConfig) return []
  const startMin = timeToMinutes(dayConfig.startTime || '09:00')
  const endMin = timeToMinutes(dayConfig.endTime || '17:00')
  const duration =
    Number(serviceDurationMinutes) ||
    Number(dayConfig.slotDurationMinutes) ||
    150

  if (duration <= 0 || stepMinutes <= 0 || endMin - startMin < duration) {
    return []
  }

  const todayStr = getTodayDateStr()
  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const bookedIntervals = dayBookings
    .map((b) => {
      const bStart = timeToMinutes(b.startTime || b.time)
      const bEnd = b.endTime
        ? timeToMinutes(b.endTime)
        : bStart + (Number(b.durationMinutes) || 150)
      return { start: bStart, end: bEnd }
    })
    .filter((b) => b.end > b.start)

  const slots = []
  let current = startMin

  while (current + duration <= endMin) {
    const slotStart = current
    const slotEnd = current + duration

    const isPastToday =
      !ignorePast && dayConfig.date === todayStr && slotStart <= nowMinutes
    const hasOverlap = bookedIntervals.some(
      (b) => slotStart < b.end && slotEnd > b.start
    )

    if (!isPastToday && !hasOverlap) {
      const formattedStart = minutesToTime(slotStart)
      slots.push({
        time: formattedStart,
        startTime: formattedStart,
        endTime: minutesToTime(slotEnd),
        durationMinutes: duration,
      })
    }

    current += stepMinutes
  }

  return slots
}

export const DEFAULT_DAY_CONFIG = {
  isOpen: true,
  startTime: '09:00',
  endTime: '17:00',
  manualStatus: 'auto',
}

/**
 * Zwraca efektywny status dnia dla klienta:
 * - 'available' (zielony)
 * - 'partial' (żółty)
 * - 'full' (czerwony)
 * - 'closed' (szary)
 */
export function getDayEffectiveStatus({
  dateStr,
  dayConfig,
  dayBookings = [],
  serviceDurationMinutes = 150,
  todayStr = getTodayDateStr(),
  ignorePast = false,
}) {
  const effectiveConfig = dayConfig || { ...DEFAULT_DAY_CONFIG, date: dateStr }

  const isOpen =
    typeof effectiveConfig.isOpen === 'boolean'
      ? effectiveConfig.isOpen
      : effectiveConfig.active !== false
  const manualStatus =
    effectiveConfig.manualStatus || (isOpen ? 'auto' : 'closed')

  if (!isOpen || manualStatus === 'closed') {
    return {
      status: 'closed',
      manualStatus: 'closed',
      isOpen: false,
      slots: [],
    }
  }

  if (!ignorePast && dateStr < todayStr) {
    return {
      status: 'closed',
      manualStatus,
      isOpen,
      slots: [],
    }
  }

  if (manualStatus === 'full') {
    return {
      status: 'full',
      manualStatus,
      isOpen,
      slots: [],
    }
  }

  const normalizedConfig = {
    ...effectiveConfig,
    date: effectiveConfig.date || dateStr,
  }
  const duration = Number(serviceDurationMinutes) || 150
  const slots = generateAvailableSlots(
    normalizedConfig,
    dayBookings,
    duration,
    30,
    ignorePast
  )

  if (slots.length === 0) {
    return {
      status: 'full',
      manualStatus,
      isOpen,
      slots: [],
    }
  }

  if (manualStatus === 'available') {
    return {
      status: 'available',
      manualStatus,
      isOpen,
      slots,
    }
  }

  if (manualStatus === 'partial') {
    return {
      status: 'partial',
      manualStatus,
      isOpen,
      slots,
    }
  }

  // manualStatus === 'auto': jeśli są już jakieś wizyty w tym dniu -> 'partial', inaczej 'available'
  const hasAnyBooking = dayBookings.length > 0
  return {
    status: hasAnyBooking ? 'partial' : 'available',
    manualStatus,
    isOpen,
    slots,
  }
}

/**
 * Zwraca listę wizyt z danego dnia, które czasowo nachodzą na podany przedział [startTime, endTime].
 */
export function findOverlappingBookings(
  dayBookings = [],
  startTime,
  endTime,
  excludeBookingId = null
) {
  const startMin = timeToMinutes(startTime)
  const endMin = timeToMinutes(endTime)
  if (endMin <= startMin) return []

  return dayBookings.filter((b) => {
    if (excludeBookingId && b.id === excludeBookingId) return false
    const bStart = timeToMinutes(b.startTime || b.time)
    const bEnd = b.endTime
      ? timeToMinutes(b.endTime)
      : bStart + (Number(b.durationMinutes) || 150)
    return startMin < bEnd && endMin > bStart
  })
}

/**
 * Wylicza procent zajętości dnia (0–100) na podstawie czasu trwania wizyt
 * względem godzin pracy salonu w danym dniu.
 */
export function getDayOccupancyPercent(dayConfig, dayBookings = []) {
  const startMin = timeToMinutes(
    (dayConfig && dayConfig.startTime) || DEFAULT_DAY_CONFIG.startTime
  )
  const endMin = timeToMinutes(
    (dayConfig && dayConfig.endTime) || DEFAULT_DAY_CONFIG.endTime
  )
  const totalMinutes = endMin - startMin
  if (totalMinutes <= 0 || !dayBookings.length) return 0

  const intervals = dayBookings
    .map((b) => {
      const bStart = timeToMinutes(b.startTime || b.time)
      const bEnd = b.endTime
        ? timeToMinutes(b.endTime)
        : bStart + (Number(b.durationMinutes) || 150)
      return {
        start: Math.max(startMin, bStart),
        end: Math.min(endMin, bEnd),
      }
    })
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start)

  if (!intervals.length) return 0

  let bookedMinutes = 0
  let curStart = intervals[0].start
  let curEnd = intervals[0].end
  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i].start <= curEnd) {
      curEnd = Math.max(curEnd, intervals[i].end)
    } else {
      bookedMinutes += curEnd - curStart
      curStart = intervals[i].start
      curEnd = intervals[i].end
    }
  }
  bookedMinutes += curEnd - curStart

  return Math.min(
    100,
    Math.max(0, Math.round((bookedMinutes / totalMinutes) * 100))
  )
}
