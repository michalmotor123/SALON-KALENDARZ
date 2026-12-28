import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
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
import {
  createBooking,
  subscribeAvailableDays,
  subscribeBookings,
} from '../services/bookingService'
import {
  formatDurationLabel,
  formatPolishDate,
  formatShortDate,
  generateAvailableSlots,
  getTodayDateStr,
} from '../utils/slots'

export default function ClientBookingPage() {
  const [availableDays, setAvailableDays] = useState([])
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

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

  // Tylko dni od dzisiaj w górę, które udostępnił administrator
  const upcomingDays = useMemo(() => {
    return availableDays
      .filter((d) => d.date >= todayStr && d.active !== false)
      .map((day) => {
        const dayBookings = bookings.filter((b) => b.date === day.date)
        const slots = generateAvailableSlots(day, dayBookings)
        return {
          ...day,
          slots,
        }
      })
  }, [availableDays, bookings, todayStr])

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
      const stillFree = activeDay.slots.some((s) => s.time === selectedSlot.time)
      if (!stillFree) {
        setSelectedSlot(null)
        setSubmitError('Wybrana godzina została właśnie zarezerwowana. Wybierz inny termin.')
      }
    }
  }, [activeDay, selectedSlot])

  const handleSelectDay = (date) => {
    setSelectedDate(date)
    setSelectedSlot(null)
    setSubmitError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')

    if (!activeDay || !selectedSlot) {
      setSubmitError('Wybierz dzień i godzinę wizyty.')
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
        time: selectedSlot.time,
        endTime: selectedSlot.endTime,
        durationMinutes: selectedSlot.durationMinutes,
        ownerName,
        dogName,
        phone,
        notes,
      })

      setConfirmedBooking({
        date: activeDay.date,
        time: selectedSlot.time,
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
    setSelectedDate(null)
    setSelectedSlot(null)
    setSubmitError('')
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
                <CalendarDays className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span className="capitalize">{formatPolishDate(confirmedBooking.date)}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 shrink-0 text-[#2d374a]" />
                <span>
                  Godz. {confirmedBooking.time} – {confirmedBooking.endTime}{' '}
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
              {/* Faliste podkreślenie SVG pod nagłówkiem */}
              <svg
                viewBox="0 0 260 14"
                className="w-48 sm:w-64 h-3 mt-1 block"
                aria-hidden="true"
              >
                <path
                  d="M2,8 Q35,2 68,8 T134,8 T200,8 T258,8"
                  fill="none"
                  stroke="#e6c6db"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M2,8 Q35,2 68,8 T134,8 T200,8 T258,8"
                  fill="none"
                  stroke="#2d374a"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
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

      {/* KROK 1: Wybór dnia */}
      <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-9 h-9 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
            1
          </span>
          <div>
            <h2 className="font-title text-2xl text-[#2d374a] leading-none">
              Wybierz dzień
            </h2>
            <p className="font-hand text-lg text-[#294156]">
              Pokazujemy tylko aktualnie otwarte terminy
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 rounded-[16px] bg-[#f9f9f9] border-2 border-[#2d374a]/20 animate-pulse"
              />
            ))}
          </div>
        ) : upcomingDays.length === 0 ? (
          <div className="bg-[#c2e8fb] speech-bubble border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] p-5 text-center">
            <Sparkles className="w-7 h-7 mx-auto mb-2 text-[#2d374a]" />
            <p className="font-bold text-lg text-[#2d374a]">
              Aktualnie brak wolnych dni w kalendarzu.
            </p>
            <p className="text-sm text-[#294156] mt-1">
              Zajrzyj wkrótce — nowe terminy pojawiają się na bieżąco!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
            {upcomingDays.map((day) => {
              const { dayNum, weekday, monthShort } = formatShortDate(day.date)
              const isSelected = selectedDate === day.date
              const freeCount = day.slots.length

              return (
                <button
                  key={day.id}
                  type="button"
                  disabled={freeCount === 0}
                  onClick={() => handleSelectDay(day.date)}
                  className={`interactive-card rounded-[16px] p-3.5 sm:p-4 text-left flex flex-col justify-between min-h-[104px] cursor-pointer ${
                    isSelected
                      ? 'bg-[#c2e8fb]'
                      : freeCount === 0
                      ? 'bg-gray-100 opacity-60 cursor-not-allowed'
                      : 'bg-[#f9f9f9] hover:bg-[#e6c6db]/45'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#294156]">
                      {weekday}
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full border border-[#2d374a] ${
                        freeCount > 0 ? 'bg-[#b0ddd3]' : 'bg-white'
                      }`}
                    >
                      {freeCount > 0 ? `${freeCount} wolne` : 'Brak'}
                    </span>
                  </div>

                  <div className="mt-2">
                    <span className="font-title text-3xl text-[#2d374a] leading-none block">
                      {dayNum}
                    </span>
                    <span className="text-sm font-semibold text-[#294156] capitalize">
                      {monthShort}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* KROK 2: Wybór godziny */}
      {activeDay && (
        <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-9 h-9 rounded-full bg-[#b0ddd3] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
              2
            </span>
            <div>
              <h2 className="font-title text-2xl text-[#2d374a] leading-none">
                Wybierz godzinę
              </h2>
              <p className="font-hand text-lg text-[#294156] capitalize">
                {formatPolishDate(activeDay.date)} • czas wizyty:{' '}
                {formatDurationLabel(activeDay.slotDurationMinutes || 150)}
              </p>
            </div>
          </div>

          {activeDay.slots.length === 0 ? (
            <div className="bg-[#e6c6db] rounded-[16px] border-2 border-[#2d374a] p-4 font-semibold text-[#294156]">
              Wszystkie godziny w tym dniu zostały już zarezerwowane. Wybierz inny dzień powyżej.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {activeDay.slots.map((slot) => {
                const isSelected = selectedSlot?.time === slot.time
                return (
                  <button
                    key={slot.time}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slot)
                      setSubmitError('')
                    }}
                    className={`interactive-card rounded-[16px] py-3.5 px-4 min-h-[58px] flex flex-col items-center justify-center cursor-pointer ${
                      isSelected
                        ? 'bg-[#c2e8fb]'
                        : 'bg-[#f9f9f9] hover:bg-[#c2e8fb]/40'
                    }`}
                  >
                    <span className="font-title text-xl sm:text-2xl text-[#2d374a] leading-none">
                      {slot.time}
                    </span>
                    <span className="text-xs font-semibold text-[#294156] mt-1">
                      do {slot.endTime}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* KROK 3: Formularz kontaktowy */}
      {activeDay && selectedSlot && (
        <section className="bg-white rounded-[24px] hard-shadow-pink p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-9 h-9 rounded-full bg-[#f3e206] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center font-title text-lg text-[#2d374a]">
              3
            </span>
            <div>
              <h2 className="font-title text-2xl text-[#2d374a] leading-none">
                Dane do rezerwacji
              </h2>
              <p className="font-hand text-lg text-[#294156]">
                Termin: {selectedSlot.time} – {selectedSlot.endTime}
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
