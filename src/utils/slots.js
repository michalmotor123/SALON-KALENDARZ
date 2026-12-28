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
 * Generuje listę wolnych slotów czasowych dla danego dnia,
 * odfiltrowując godziny kolidujące z istniejącymi rezerwacjami (bookings).
 */
export function generateAvailableSlots(dayConfig, dayBookings = []) {
  if (!dayConfig) return []
  const startMin = timeToMinutes(dayConfig.startTime || '09:00')
  const endMin = timeToMinutes(dayConfig.endTime || '17:00')
  const duration = Number(dayConfig.slotDurationMinutes) || 150

  if (duration <= 0 || endMin <= startMin) return []

  const todayStr = getTodayDateStr()
  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const bookedIntervals = dayBookings.map((b) => {
    const bStart = timeToMinutes(b.time)
    const bDur = Number(b.durationMinutes) || duration
    return { start: bStart, end: bStart + bDur }
  })

  const slots = []
  let current = startMin

  while (current + duration <= endMin) {
    const slotStart = current
    const slotEnd = current + duration

    const isPastToday = dayConfig.date === todayStr && slotStart <= nowMinutes
    const hasOverlap = bookedIntervals.some(
      (b) => slotStart < b.end && slotEnd > b.start
    )

    if (!isPastToday && !hasOverlap) {
      slots.push({
        time: minutesToTime(slotStart),
        endTime: minutesToTime(slotEnd),
        durationMinutes: duration,
      })
    }

    current += duration
  }

  return slots
}
