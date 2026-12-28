import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dog,
  Heart,
  Lock,
  MessageSquare,
  Phone,
  Sparkles,
  User,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { SERVICES, getServiceImage } from '../constants/services'
import {
  createBooking,
  subscribeAvailableDays,
  subscribeBookings,
} from '../services/bookingService'
import {
  formatDurationLabel,
  formatPolishDate,
  generateAvailableSlots,
  getTodayDateStr,
} from '../utils/slots'

const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

function formatSlotsCountLabel(count) {
  if (count === 1) return '1 wolny'
  if (count >= 2 && count <= 4) return `${count} wolne`
  return `${count} wolnych`
}

export default function ClientBookingPage() {
  const [availableDays, setAvailableDays] = useState([])
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [selectedService, setSelectedService] = useState(null)
  const [selectedDate, setSelectedDate] = useState(null)
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [ownerName, setOwnerName] = useState('')
  const [dogName, setDogName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [confirmedBooking, setConfirmedBooking] = useState(null)

  useEffect(() => {
    let daysReady = false
    let bookingsReady = false

    const checkReady = () => {
      if (daysReady && bookingsReady) setLoading(false)
    }

    const unsubDays = subscribeAvailableDays(
      (days) => {
        setAvailableDays(days)
        daysReady = true
        checkReady()
      },
      () => {
        setLoadError('Nie udało się pobrać dostępnych terminów. Sprawdź połączenie lub konfigurację bazy.')
        setLoading(false)
      }
    )

    const unsubBookings = subscribeBookings(
      (list) => {
        setBookings(list)
        bookingsReady = true
        checkReady()
      },
      () => {
        setLoadError('Nie udało się pobrać aktualnych rezerwacji.')
        setLoading(false)
      }
    )

    return () => {
      unsubDays()
      unsubBookings()
    }
  }, [])

  const todayStr = getTodayDateStr()
  const [todayYear, todayMonth] = todayStr.split('-').map(Number)
  const currentYear = todayYear
  const currentMonth = todayMonth - 1

  const [viewYear, setViewYear] = useState(currentYear)
  const [viewMonth, setViewMonth] = useState(currentMonth)
  const [hasNavigatedMonth, setHasNavigatedMonth] = useState(false)

  // Tylko dni od dzisiaj w górę, które udostępnił administrator
  // i w których zmieści się wybrana usługa w ciągłym wolnym okienku
  const upcomingDays = useMemo(() => {
    if (!selectedService) return []

    return availableDays
      .filter((d) => d.date >= todayStr && d.active !== false)
      .map((day) => {
        const dayBookings = bookings.filter((b) => b.date === day.date)
        const slots = generateAvailableSlots(
          day,
          dayBookings,
          selectedService.durationMinutes,
          30
        )
        return {
          ...day,
          slots,
        }
      })
      .filter((day) => day.slots.length > 0)
  }, [availableDays, bookings, todayStr, selectedService])

  const upcomingDaysMap = useMemo(() => {
    const map = new Map()
    upcomingDays.forEach((d) => {
      map.set(d.date, d)
    })
    return map
  }, [upcomingDays])

  const viewedMonthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`

  const availableInViewedMonth = useMemo(
    () => upcomingDays.filter((d) => d.date.startsWith(viewedMonthPrefix)),
    [upcomingDays, viewedMonthPrefix]
  )

  // Jeśli w bieżącym miesiącu nie ma wolnych dni, automatycznie przeskocz do pierwszego miesiąca z dostępnymi terminami
  useEffect(() => {
    if (hasNavigatedMonth || upcomingDays.length === 0) return
    const hasInViewed = upcomingDays.some((d) =>
      d.date.startsWith(viewedMonthPrefix)
    )
    if (!hasInViewed) {
      const [y, m] = upcomingDays[0].date.split('-').map(Number)
      setViewYear(y)
      setViewMonth(m - 1)
    }
  }, [hasNavigatedMonth, upcomingDays, viewedMonthPrefix])

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const startOffset = (firstDay.getDay() + 6) % 7

    const cells = []
    for (let i = 0; i < startOffset; i++) {
      cells.push(null)
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const m = String(viewMonth + 1).padStart(2, '0')
      const d = String(day).padStart(2, '0')
      cells.push({
        day,
        dateStr: `${viewYear}-${m}-${d}`,
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString('pl-PL', {
    month: 'long',
    year: 'numeric',
  })

  const isCurrentMonth = viewYear === currentYear && viewMonth === currentMonth

  const handlePrevMonth = () => {
    if (isCurrentMonth) return
    setHasNavigatedMonth(true)
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    setHasNavigatedMonth(true)
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const jumpToMonthOfDate = (dateStr) => {
    const [y, m] = dateStr.split('-').map(Number)
    setViewYear(y)
    setViewMonth(m - 1)
    setHasNavigatedMonth(true)
  }

  // Jeśli wybrany dzień zniknął (np. admin go odznaczył), wyczyść wybór
  useEffect(() => {
    if (selectedDate && !upcomingDays.some((d) => d.date === selectedDate)) {
      setSelectedDate(null)
      setSelectedSlot(null)
    }
  }, [upcomingDays, selectedDate])

  const activeDay = useMemo(
    () => upcomingDays.find((d) => d.date === selectedDate) || null,
    [upcomingDays, selectedDate]
  )

  // Jeśli wybrana godzina została właśnie zajęta przez kogoś innego na żywo (onSnapshot), odznacz ją
  useEffect(() => {
    if (selectedSlot && activeDay) {
      const stillFree = activeDay.slots.some(
        (s) => s.startTime === selectedSlot.startTime
      )
      if (!stillFree) {
        setSelectedSlot(null)
        setSubmitError('Wybrana godzina została właśnie zarezerwowana. Wybierz inny termin.')
      }
    }
  }, [activeDay, selectedSlot])

  const handleSelectService = (service) => {
    setSelectedService(service)
    setSelectedSlot(null)
    setSubmitError('')
    setHasNavigatedMonth(false)
  }

  const handleSelectDay = (date) => {
    setSelectedDate(date)
    setSelectedSlot(null)
    setSubmitError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')

    if (!selectedService || !activeDay || !selectedSlot) {
      setSubmitError('Wybierz usługę, dzień i godzinę wizyty.')
      return
    }

    if (ownerName.trim().length < 2) {
      setSubmitError('Wpisz swoje imię i nazwisko (min. 2 znaki).')
      return
    }

    if (dogName.trim().length < 2) {
      setSubmitError('Wpisz imię psa i rasę (min. 2 znaki).')
      return
    }

    const digitsOnly = phone.replace(/\D/g, '')
    if (digitsOnly.length < 7) {
      setSubmitError('Wpisz poprawny numer telefonu (min. 7 cyfr).')
      return
    }

    setSubmitting(true)
    try {
      await createBooking({
        date: activeDay.date,
        serviceName: selectedService.name,
        startTime: selectedSlot.startTime,
        time: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        durationMinutes: selectedSlot.durationMinutes,
        ownerName,
        dogName,
        phone,
        notes,
      })

      setConfirmedBooking({
        date: activeDay.date,
        serviceName: selectedService.name,
        startTime: selectedSlot.startTime,
        time: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        durationMinutes: selectedSlot.durationMinutes,
        ownerName: ownerName.trim(),
        dogName: dogName.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      })
      setSelectedSlot(null)
      setOwnerName('')
      setDogName('')
      setPhone('')
      setNotes('')
    } catch (err) {
      setSubmitError(err.message || 'Nie udało się zapisać rezerwacji. Spróbuj ponownie.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetAfterConfirm = () => {
    setConfirmedBooking(null)
    setSelectedService(null)
    setSelectedDate(null)
    setSelectedSlot(null)
    setSubmitError('')
    setHasNavigatedMonth(false)
    setViewYear(currentYear)
    setViewMonth(currentMonth)
  }

  // Widok potwierdzenia rezerwacji
  if (confirmedBooking) {
    const dogFirstName = confirmedBooking.dogName.split(',')[0].trim()

    return (
      <section className="max-w-xl mx-auto py-4">
        <div className="bg-white card-organic hard-shadow-lg p-6 sm:p-8 relative overflow-hidden">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#b0ddd3] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-xs font-extrabold uppercase tracking-wider text-[#2d374a] mb-4">
            <CheckCircle2 className="w-4 h-4 text-[#2d374a]" />
            <span>Wizyta potwierdzona!</span>
          </div>

          <h1 className="font-title text-3xl sm:text-4xl text-[#2d374a] leading-tight mb-2">
            Mamy to! Wizyta zarezerwowana.
          </h1>
          <p className="text-base sm:text-lg font-semibold text-[#294156] mb-5">
            Twój termin został zablokowany w kalendarzu. Do zobaczenia z {dogFirstName}!
          </p>

          <div className="bg-[#c2e8fb] speech-bubble border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] p-5 my-5">
            <p className="font-hand text-2xl text-[#2d374a] mb-2">
              Szczegóły Twojej rezerwacji:
            </p>
            <ul className="space-y-2 text-base sm:text-lg font-semibold text-[#294156]">
              <li className="flex items-center gap-2.5">
                <img
                  src={getServiceImage(confirmedBooking.serviceId, confirmedBooking.serviceName)}
                  alt=""
                  className="w-7 h-5 object-contain shrink-0"
                />
                <span>{confirmedBooking.serviceName}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CalendarDays className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span className="capitalize">{formatPolishDate(confirmedBooking.date)}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span>
                  Godz. {confirmedBooking.startTime || confirmedBooking.time} –{' '}
                  {confirmedBooking.endTime}{' '}
                  <span className="text-sm font-normal">
                    ({formatDurationLabel(confirmedBooking.durationMinutes)})
                  </span>
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <Dog className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span>Psiak: {confirmedBooking.dogName}</span>
              </li>
              {confirmedBooking.ownerName && (
                <li className="flex items-center gap-2.5">
                  <User className="w-5 h-5 shrink-0 text-[#2d374a]" />
                  <span>Opiekun: {confirmedBooking.ownerName}</span>
                </li>
              )}
              <li className="flex items-center gap-2.5">
                <Phone className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span>Telefon: {confirmedBooking.phone}</span>
              </li>
              {confirmedBooking.notes && (
                <li className="flex items-start gap-2.5 pt-1">
                  <MessageSquare className="w-5 h-5 shrink-0 text-[#2d374a] mt-0.5" />
                  <span className="text-sm sm:text-base font-medium">
                    Uwaga: {confirmedBooking.notes}
                  </span>
                </li>
              )}
            </ul>
          </div>

          <div className="bg-[#e6c6db]/45 border-2 border-[#2d374a] rounded-[16px] p-4 mb-6 text-sm sm:text-base text-[#294156] font-medium">
            Jeśli coś Ci wypadnie, daj znać jak najszybciej SMS-em lub telefonicznie, żebym mógł zwolnić godzinę dla innego stałego klienta.
          </div>

          <button
            type="button"
            onClick={handleResetAfterConfirm}
            className="btn-secondary w-full sm:w-auto"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Umów kolejną wizytę</span>
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      {/* Sekcja Hero / Powitanie */}
      <section className="relative bg-white card-organic hard-shadow-lg p-5 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f3e206] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-xs font-extrabold uppercase tracking-wider text-[#2d374a] mb-3">
              <Lock className="w-3.5 h-3.5" />
              <span>Tylko dla stałych klientów</span>
            </div>

            <h1 className="font-title text-3xl sm:text-4xl text-[#2d374a] leading-tight block">
              Strefa Stałego Klienta
            </h1>
            <p className="mt-3 text-[#294156] text-base sm:text-lg max-w-xl font-medium">
              Prywatny kalendarz rezerwacji dla naszych stałych czworonożnych gości. Liczba dni jest mocno ograniczona, więc łap swój termin.
            </p>
          </div>

          {/* Okrągły element dekoracyjny z pulsującą obwódką */}
          <div className="hidden sm:flex shrink-0 w-20 h-20 rounded-full bg-[#c2e8fb] border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] items-center justify-center play-pulse mt-1">
            <Dog className="w-10 h-10 text-[#2d374a]" />
          </div>
        </div>

        <div className="mt-5 bg-[#b0ddd3]/40 border-2 border-[#2d374a] rounded-[18px] shadow-[3px_3px_0_#2d374a] p-4 sm:p-5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] flex items-center justify-center shrink-0 mt-0.5">
            <Heart className="w-4 h-4 text-[#2d374a]" />
          </div>
          <p className="text-sm sm:text-base font-medium text-[#294156] leading-relaxed">
            W każdym miesiącu otwieram wybrane dni wyłącznie dla psów, które już znam i które są pod moją stałą opieką. Jeśli dostajesz ten link, Twój psiak ma pierwszeństwo.{' '}
            <span className="font-bold text-[#2d374a]">
              Proszę – nie przekazuj tego adresu dalej.
            </span>
          </p>
        </div>
      </section>

      {loadError && (
        <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] rounded-[16px] p-4 flex items-center gap-3 font-semibold">
          <AlertCircle className="w-6 h-6 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* KROK 1: Wybór usługi */}
      <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-9 h-9 rounded-full bg-[#f3e206] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
            1
          </span>
          <div>
            <h2 className="font-title text-2xl text-[#2d374a] leading-none">
              Wybierz usługę
            </h2>
            <p className="font-hand text-lg text-[#294156]">
              Dopasujemy wolne dni i godziny do czasu trwania wizyty
            </p>
          </div>
        </div>

        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 py-1 pb-3 -mx-1 px-1 no-scrollbar sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:py-0 sm:pb-0 sm:mx-0 sm:px-0">
          {SERVICES.map((service) => {
            const isSelected = selectedService?.id === service.id
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleSelectService(service)}
                className={`interactive-card shrink-0 w-[82%] max-w-[300px] snap-start sm:w-auto sm:max-w-none rounded-[18px] p-4 sm:p-5 text-left flex flex-col justify-between gap-3 min-h-[104px] cursor-pointer ${
                  isSelected
                    ? 'bg-[#c2e8fb]'
                    : 'bg-[#f9f9f9] hover:bg-[#e6c6db]/45'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-title text-lg sm:text-xl text-[#2d374a] leading-snug">
                    {service.name}
                  </span>
                  <span className="w-16 h-12 sm:w-20 sm:h-14 rounded-2xl bg-white border-2 border-[#2d374a] flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    <img
                      src={service.image}
                      alt={service.name}
                      className="w-full h-full object-contain"
                    />
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b0ddd3] border border-[#2d374a] text-xs sm:text-sm font-bold text-[#2d374a]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {service.durationMinutes} min ({service.durationLabel})
                    </span>
                  </span>
                </div>
              </button>
            )
          })}
        </div>
        <p className="sm:hidden text-xs font-bold text-[#294156]/75 mt-1 text-right">
          Przesuń palcem w bok →
        </p>
      </section>

      {/* KROK 2: Wybór dnia (widoczny dopiero po wyborze usługi) */}
      {selectedService && (
        <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-9 h-9 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
              2
            </span>
            <div>
              <h2 className="font-title text-2xl text-[#2d374a] leading-none">
                Wybierz dzień
              </h2>
              <p className="font-hand text-lg text-[#294156]">
                Dni z wolnym okienkiem na: {selectedService.name} ({selectedService.durationLabel})
              </p>
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              <div className="h-11 rounded-[16px] bg-[#f9f9f9] border-2 border-[#2d374a]/20 animate-pulse" />
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 28 }).map((_, n) => (
                  <div
                    key={n}
                    className="h-14 sm:h-16 rounded-[12px] bg-[#f9f9f9] border-2 border-[#2d374a]/20 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : upcomingDays.length === 0 ? (
            <div className="bg-[#c2e8fb] speech-bubble border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] p-5 text-center">
              <Sparkles className="w-7 h-7 mx-auto mb-2 text-[#2d374a]" />
              <p className="font-bold text-lg text-[#2d374a]">
                Brak wolnych dni dla wybranej usługi ({selectedService.durationLabel}).
              </p>
              <p className="text-sm text-[#294156] mt-1">
                Zajrzyj wkrótce lub sprawdź inną usługę — nowe terminy pojawiają się na bieżąco!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Nawigacja miesiąca */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  disabled={isCurrentMonth}
                  aria-label="Poprzedni miesiąc"
                  className={`w-11 h-11 rounded-full border-2 border-[#2d374a] flex items-center justify-center transition-all ${
                    isCurrentMonth
                      ? 'bg-gray-100 opacity-40 cursor-not-allowed'
                      : 'bg-[#e6c6db] shadow-[3px_3px_0_#2d374a] cursor-pointer active:translate-y-0.5'
                  }`}
                >
                  <ChevronLeft className="w-5 h-5 text-[#2d374a]" />
                </button>

                <h3 className="font-title text-xl sm:text-2xl text-[#2d374a] capitalize text-center">
                  {monthTitle}
                </h3>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Następny miesiąc"
                  className="w-11 h-11 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center cursor-pointer active:translate-y-0.5 transition-all"
                >
                  <ChevronRight className="w-5 h-5 text-[#2d374a]" />
                </button>
              </div>

              {/* Siatka kalendarza */}
              <div>
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2 text-center">
                  {WEEKDAYS_PL.map((wd) => (
                    <div
                      key={wd}
                      className="text-xs sm:text-sm font-bold text-[#294156] py-1"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {monthCells.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="min-h-[54px] sm:min-h-[68px]"
                        />
                      )
                    }

                    const availableDay = upcomingDaysMap.get(cell.dateStr)
                    const isAvailable = Boolean(availableDay)
                    const isSelected = selectedDate === cell.dateStr
                    const isPast = cell.dateStr < todayStr
                    const isToday = cell.dateStr === todayStr
                    const freeCount = availableDay ? availableDay.slots.length : 0

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleSelectDay(cell.dateStr)}
                        aria-label={
                          isAvailable
                            ? `${formatPolishDate(cell.dateStr)} — ${formatSlotsCountLabel(freeCount)}`
                            : `${formatPolishDate(cell.dateStr)} — brak wolnych terminów`
                        }
                        className={`relative min-h-[54px] sm:min-h-[68px] rounded-[12px] border-2 flex flex-col items-center justify-center p-1 transition-all select-none ${
                          isSelected
                            ? 'bg-[#c2e8fb] border-[#2d374a] shadow-[3px_3px_0_#2d374a] -translate-y-0.5 cursor-pointer'
                            : isAvailable
                            ? 'bg-[#b0ddd3] border-[#2d374a] shadow-[3px_3px_0_#2d374a] hover:bg-[#c2e8fb]/70 hover:-translate-y-0.5 cursor-pointer'
                            : isPast
                            ? 'bg-gray-100/80 border-[#2d374a]/15 text-[#2d374a]/30 cursor-not-allowed'
                            : 'bg-[#f9f9f9] border-[#2d374a]/20 text-[#2d374a]/35 cursor-not-allowed'
                        }`}
                      >
                        <span
                          className={`font-title text-base sm:text-xl leading-none ${
                            isAvailable || isSelected
                              ? 'text-[#2d374a]'
                              : 'text-[#2d374a]/35'
                          }`}
                        >
                          {cell.day}
                        </span>

                        {isAvailable && (
                          <span className="mt-1 inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-white/85 border border-[#2d374a] text-[10px] sm:text-[11px] font-extrabold text-[#2d374a] leading-none">
                            <span className="sm:hidden">{freeCount}</span>
                            <span className="hidden sm:inline">
                              {formatSlotsCountLabel(freeCount)}
                            </span>
                          </span>
                        )}

                        {isToday && (
                          <span
                            title="Dzisiaj"
                            className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#f3e206] border border-[#2d374a]"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Informacja, gdy w oglądanym miesiącu brak wolnych dni */}
              {availableInViewedMonth.length === 0 && (
                <div className="bg-[#c2e8fb]/60 border-2 border-[#2d374a] rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm sm:text-base font-semibold text-[#2d374a]">
                    W tym miesiącu nie ma już wolnych terminów dla wybranej usługi.
                  </p>
                  {(() => {
                    const nextDay =
                      upcomingDays.find((d) => d.date > viewedMonthPrefix) ||
                      upcomingDays[0]
                    return (
                      <button
                        type="button"
                        onClick={() => jumpToMonthOfDate(nextDay.date)}
                        className="btn-secondary shrink-0 text-sm !min-h-[40px] px-4"
                      >
                        Pokaż najbliższy wolny miesiąc
                      </button>
                    )
                  })()}
                </div>
              )}

              {/* Legenda */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm font-semibold text-[#294156]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-[5px] bg-[#b0ddd3] border-2 border-[#2d374a] inline-block" />
                  <span>Dostępny dzień (kliknij, aby zobaczyć godziny)</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-[5px] bg-[#c2e8fb] border-2 border-[#2d374a] inline-block" />
                  <span>Wybrany dzień</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-[5px] bg-[#f9f9f9] border-2 border-[#2d374a]/25 inline-block" />
                  <span>Brak wolnych terminów</span>
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* KROK 3: Wybór godziny */}
      {selectedService && activeDay && (
        <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-9 h-9 rounded-full bg-[#b0ddd3] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
              3
            </span>
            <div>
              <h2 className="font-title text-2xl text-[#2d374a] leading-none">
                Wybierz godzinę
              </h2>
              <p className="font-hand text-lg text-[#294156] capitalize">
                {formatPolishDate(activeDay.date)} • czas wizyty: {selectedService.durationLabel}
              </p>
            </div>
          </div>

          {activeDay.slots.length === 0 ? (
            <div className="bg-[#e6c6db] rounded-[16px] border-2 border-[#2d374a] p-4 font-semibold text-[#294156]">
              Wszystkie godziny w tym dniu zostały już zarezerwowane. Wybierz inny dzień powyżej.
            </div>
          ) : (
            <>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 py-1 pb-3 -mx-1 px-1 no-scrollbar sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:py-0 sm:pb-0 sm:mx-0 sm:px-0">
                {activeDay.slots.map((slot) => {
                  const isSelected = selectedSlot?.startTime === slot.startTime
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(slot)
                        setSubmitError('')
                      }}
                      className={`interactive-card shrink-0 w-[132px] snap-start sm:w-auto rounded-[16px] py-3.5 px-4 min-h-[58px] flex flex-col items-center justify-center cursor-pointer ${
                        isSelected
                          ? 'bg-[#c2e8fb]'
                          : 'bg-[#f9f9f9] hover:bg-[#c2e8fb]/40'
                      }`}
                    >
                      <span className="font-title text-xl sm:text-2xl text-[#2d374a] leading-none">
                        {slot.startTime}
                      </span>
                      <span className="text-xs font-semibold text-[#294156] mt-1">
                        do {slot.endTime}
                      </span>
                    </button>
                  )
                })}
              </div>
              {activeDay.slots.length > 2 && (
                <p className="sm:hidden text-xs font-bold text-[#294156]/75 mt-1 text-right">
                  Przesuń palcem w bok →
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* KROK 4: Formularz kontaktowy */}
      {selectedService && activeDay && selectedSlot && (
        <section className="bg-white rounded-[24px] hard-shadow-pink p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-9 h-9 rounded-full bg-[#f3e206] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
              4
            </span>
            <div>
              <h2 className="font-title text-2xl text-[#2d374a] leading-none">
                Dane do rezerwacji
              </h2>
              <p className="font-hand text-lg text-[#294156]">
                {selectedService.name} • {selectedSlot.startTime} – {selectedSlot.endTime}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="ownerName"
                className="block font-bold text-base text-[#2d374a] mb-1.5"
              >
                Twoje imię i nazwisko
              </label>
              <input
                id="ownerName"
                type="text"
                required
                placeholder="np. Anna Nowak"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="input-brutal"
              />
            </div>

            <div>
              <label
                htmlFor="dogName"
                className="block font-bold text-base text-[#2d374a] mb-1.5"
              >
                Imię psa i rasa
              </label>
              <input
                id="dogName"
                type="text"
                required
                placeholder="np. Fafik, Border Collie"
                value={dogName}
                onChange={(e) => setDogName(e.target.value)}
                className="input-brutal"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block font-bold text-base text-[#2d374a] mb-1.5"
              >
                Numer telefonu
              </label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                required
                placeholder="np. 500 600 700"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-brutal"
              />
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block font-bold text-base text-[#2d374a] mb-1.5"
              >
                Krótka uwaga <span className="font-normal text-sm text-[#294156]">(opcjonalnie)</span>
              </label>
              <textarea
                id="notes"
                rows={3}
                placeholder="np. „tylko kąpiel i wyczesanie” albo „ostatnio była lekka wrażliwość przy łapach”"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-brutal !min-h-[88px] py-3 resize-y"
              />
            </div>

            {submitError && (
              <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] rounded-[12px] px-4 py-3 text-sm font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="btn w-full sm:w-auto"
              >
                {submitting ? 'Zapisywanie...' : 'Zarezerwuj wizytę'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
