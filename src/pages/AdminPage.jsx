import { useEffect, useMemo, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dog,
  Lock,
  LogOut,
  Phone,
  Scissors,
  Trash2,
  User,
  MessageSquare,
  AlertCircle,
  Check,
} from 'lucide-react'
import { auth } from '../firebase'
import {
  deleteBooking,
  removeAvailableDay,
  saveAvailableDay,
  subscribeAvailableDays,
  subscribeBookings,
} from '../services/bookingService'
import {
  formatDurationLabel,
  formatPolishDate,
  getTodayDateStr,
} from '../utils/slots'

const DURATION_PRESETS = [
  { label: '1 godz.', minutes: 60 },
  { label: '1,5 godz.', minutes: 90 },
  { label: '2 godz.', minutes: 120 },
  { label: '2,5 godz.', minutes: 150 },
  { label: '3 godz.', minutes: 180 },
]

const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

export default function AdminPage() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  // Logowanie
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)

  // Dane z Firestore
  const [availableDays, setAvailableDays] = useState([])
  const [bookings, setBookings] = useState([])
  const [adminError, setAdminError] = useState('')

  // Kalendarz miesiąca
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth()) // 0-11

  // Domyślne ustawienia dla klikanych dni
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(150) // 2.5h domyślnie
  const [busyDate, setBusyDate] = useState(null)

  // Potwierdzenie usunięcia wizyty
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setAuthLoading(false)
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    if (!user) return

    const unsubDays = subscribeAvailableDays(
      (days) => setAvailableDays(days),
      () => setAdminError('Brak uprawnień lub błąd odczytu availableDays.')
    )

    const unsubBookings = subscribeBookings(
      (list) => setBookings(list),
      () => setAdminError('Brak uprawnień lub błąd odczytu bookings.')
    )

    return () => {
      unsubDays()
      unsubBookings()
    }
  }, [user])

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    setLoggingIn(true)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
    } catch {
      setLoginError('Nieprawidłowy e-mail lub hasło.')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    await signOut(auth)
  }

  const availableMap = useMemo(() => {
    const map = new Map()
    availableDays.forEach((d) => map.set(d.date, d))
    return map
  }, [availableDays])

  const bookingsByDate = useMemo(() => {
    const map = new Map()
    bookings.forEach((b) => {
      map.set(b.date, (map.get(b.date) || 0) + 1)
    })
    return map
  }, [bookings])

  // Generowanie komórek miesiąca (Pn-Nd)
  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    // getDay(): 0 = Nd, 1 = Pn ... 6 = Sb -> zamiana na Pn=0..Nd=6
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

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  // Jednym dotknięciem zaznacz / odznacz dzień
  const handleToggleDay = async (dateStr) => {
    setAdminError('')
    setBusyDate(dateStr)
    try {
      if (availableMap.has(dateStr)) {
        await removeAvailableDay(dateStr)
      } else {
        await saveAvailableDay({
          date: dateStr,
          startTime,
          endTime,
          slotDurationMinutes,
        })
      }
    } catch (err) {
      setAdminError(err.message || 'Nie udało się zapisać zmian w kalendarzu.')
    } finally {
      setBusyDate(null)
    }
  }

  const handleDeleteBooking = async (bookingId) => {
    setAdminError('')
    setDeletingId(bookingId)
    try {
      await deleteBooking(bookingId)
      setConfirmDeleteId(null)
    } catch (err) {
      setAdminError(err.message || 'Nie udało się odwołać wizyty.')
    } finally {
      setDeletingId(null)
    }
  }

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto py-12 text-center font-bold text-lg text-[#2d374a]">
        Sprawdzanie sesji...
      </div>
    )
  }

  // Ekran logowania
  if (!user) {
    return (
      <section className="max-w-md mx-auto py-6">
        <div className="bg-white card-organic hard-shadow-lg p-6 sm:p-8">
          <div className="w-14 h-14 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center mb-4">
            <Lock className="w-6 h-6 text-[#2d374a]" />
          </div>
          <h1 className="font-title text-3xl text-[#2d374a] mb-1">
            Panel salonu
          </h1>
          <p className="font-hand text-xl text-[#294156] mb-6">
            Zaloguj się, aby zarządzać terminami
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                E-mail
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@salon.pl"
                className="input-brutal"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Hasło
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-brutal"
              />
            </div>

            {loginError && (
              <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] rounded-[12px] px-4 py-2.5 text-sm font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="btn w-full mt-2"
            >
              {loggingIn ? 'Logowanie...' : 'Zaloguj się'}
            </button>
          </form>
        </div>
      </section>
    )
  }

  const todayStr = getTodayDateStr()

  return (
    <div className="space-y-8">
      {/* Pasek powitalny admina */}
      <div className="bg-white rounded-[24px] hard-shadow-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-title text-3xl text-[#2d374a] leading-none">
            Panel Administratora
          </h1>
          <p className="text-sm font-semibold text-[#294156] mt-1">
            Zalogowano jako: {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="btn-secondary !py-2 !px-5 !text-base self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Wyloguj</span>
        </button>
      </div>

      {adminError && (
        <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] rounded-[16px] p-4 flex items-center gap-3 font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{adminError}</span>
        </div>
      )}

      {/* Sekcja 1: Ustawienia godzin + Kalendarz 1-dotknięciem */}
      <section className="bg-white rounded-[24px] hard-shadow-lg p-5 sm:p-7 space-y-6">
        <div>
          <h2 className="font-title text-2xl text-[#2d374a] flex items-center gap-2">
            <Calendar className="w-6 h-6 text-[#2d374a]" />
            <span>Dostępne dni i godziny pracy</span>
          </h2>
          <p className="font-hand text-lg text-[#294156]">
            Ustaw godziny oraz czas wizyty, a następnie dotknij dni w kalendarzu, aby je włączyć lub wyłączyć.
          </p>
        </div>

        {/* Godziny od–do i czas trwania */}
        <div className="bg-[#f9f9f9] border-2 border-[#2d374a] rounded-[16px] p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label
                htmlFor="start-time"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Praca od:
              </label>
              <input
                id="start-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-brutal"
              />
            </div>
            <div>
              <label
                htmlFor="end-time"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Praca do:
              </label>
              <input
                id="end-time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input-brutal"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-sm text-[#2d374a] mb-2">
              Czas trwania wizyty ({formatDurationLabel(slotDurationMinutes)}):
            </label>
            <div className="flex flex-wrap gap-2">
              {DURATION_PRESETS.map((preset) => {
                const active = slotDurationMinutes === preset.minutes
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => setSlotDurationMinutes(preset.minutes)}
                    className={`px-3.5 py-2 rounded-[8px] border-2 border-[#2d374a] font-bold text-sm min-h-[44px] cursor-pointer transition-all ${
                      active
                        ? 'bg-[#c2e8fb] shadow-[2px_2px_0_#2d374a]'
                        : 'bg-white hover:bg-[#e6c6db]/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={15}
                  max={480}
                  step={15}
                  aria-label="Własny czas w minutach"
                  value={slotDurationMinutes}
                  onChange={(e) =>
                    setSlotDurationMinutes(Math.max(15, Number(e.target.value) || 60))
                  }
                  className="w-20 min-h-[44px] px-2.5 border-2 border-[#2d374a] rounded-[8px] bg-white font-bold text-center"
                />
                <span className="text-xs font-bold text-[#294156]">min</span>
              </div>
            </div>
          </div>
        </div>

        {/* Nawigacja miesiąca */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Poprzedni miesiąc"
            className="w-11 h-11 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center cursor-pointer active:translate-y-0.5"
          >
            <ChevronLeft className="w-5 h-5 text-[#2d374a]" />
          </button>

          <h3 className="font-title text-2xl text-[#2d374a] capitalize">
            {monthTitle}
          </h3>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Następny miesiąc"
            className="w-11 h-11 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center cursor-pointer active:translate-y-0.5"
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
                return <div key={`empty-${idx}`} className="min-h-[54px]" />
              }

              const dayConfig = availableMap.get(cell.dateStr)
              const isEnabled = Boolean(dayConfig)
              const isPast = cell.dateStr < todayStr
              const isBusy = busyDate === cell.dateStr
              const bookedCount = bookingsByDate.get(cell.dateStr) || 0

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleToggleDay(cell.dateStr)}
                  className={`relative min-h-[56px] sm:min-h-[68px] rounded-[12px] border-2 border-[#2d374a] flex flex-col items-center justify-center p-1 cursor-pointer transition-all select-none ${
                    isEnabled
                      ? 'bg-[#b0ddd3] shadow-[3px_3px_0_#2d374a]'
                      : isPast
                      ? 'bg-gray-100 opacity-50'
                      : 'bg-[#f9f9f9] hover:bg-[#c2e8fb]/50'
                  } ${isBusy ? 'opacity-60' : ''}`}
                >
                  <span className="font-title text-lg sm:text-xl text-[#2d374a] leading-none">
                    {cell.day}
                  </span>

                  {isEnabled && (
                    <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-bold text-[#2d374a]">
                      <Check className="w-3 h-3" />
                      <span className="hidden sm:inline">
                        {dayConfig.startTime}
                      </span>
                    </span>
                  )}

                  {bookedCount > 0 && (
                    <span
                      title={`${bookedCount} rezerwacje`}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#f3e206] border-2 border-[#2d374a] text-[11px] font-bold flex items-center justify-center text-[#2d374a]"
                    >
                      {bookedCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Sekcja 2: Lista zapisanych wizyt */}
      <section className="bg-white rounded-[24px] hard-shadow-md p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-title text-2xl text-[#2d374a] leading-none">
              Zapisane wizyty ({bookings.length})
            </h2>
            <p className="font-hand text-lg text-[#294156]">
              Posortowane chronologicznie od najbliższych
            </p>
          </div>
        </div>

        {bookings.length === 0 ? (
          <div className="bg-[#c2e8fb] speech-bubble border-2 border-[#2d374a] p-5 text-center font-semibold text-[#294156]">
            Brak zapisanych wizyt w bazie.
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => {
              const isConfirming = confirmDeleteId === booking.id
              const isDeleting = deletingId === booking.id

              return (
                <div
                  key={booking.id}
                  className="bg-[#f9f9f9] border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#c2e8fb] border border-[#2d374a] text-xs font-bold text-[#2d374a] capitalize">
                        {formatPolishDate(booking.date)}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f3e206] border border-[#2d374a] text-xs font-bold text-[#2d374a]">
                        <Clock className="w-3 h-3" />
                        {booking.startTime || booking.time}
                        {booking.endTime ? ` – ${booking.endTime}` : ''}
                      </span>
                      {booking.serviceName && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#b0ddd3] border border-[#2d374a] text-xs font-bold text-[#2d374a]">
                          <Scissors className="w-3 h-3" />
                          {booking.serviceName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[#294156] font-bold text-base sm:text-lg">
                      <span className="inline-flex items-center gap-1.5">
                        <Dog className="w-4 h-4 text-[#2d374a]" />
                        {booking.dogName}
                      </span>
                      {booking.ownerName && (
                        <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold">
                          <User className="w-4 h-4 text-[#2d374a]" />
                          {booking.ownerName}
                        </span>
                      )}
                      <a
                        href={`tel:${booking.phone}`}
                        className="inline-flex items-center gap-1.5 underline hover:text-[#2d374a]"
                      >
                        <Phone className="w-4 h-4 text-[#2d374a]" />
                        {booking.phone}
                      </a>
                    </div>

                    {booking.notes && (
                      <p className="mt-1.5 inline-flex items-start gap-1.5 text-xs sm:text-sm font-medium text-[#294156] bg-[#c2e8fb]/45 border border-[#2d374a]/40 rounded-[10px] px-2.5 py-1">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2d374a]" />
                        <span>{booking.notes}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteBooking(booking.id)}
                          className="px-4 py-2 min-h-[44px] rounded-[8px] bg-[#ed254f] text-white border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-sm cursor-pointer"
                        >
                          {isDeleting ? 'Usuwanie...' : 'Potwierdź usunięcie'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-2 min-h-[44px] rounded-[8px] bg-white border-2 border-[#2d374a] font-bold text-sm cursor-pointer"
                        >
                          Anuluj
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(booking.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[8px] bg-[#e6c6db] hover:bg-[#ed254f] hover:text-white border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] font-bold text-sm cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Usuń / Odwołaj</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
