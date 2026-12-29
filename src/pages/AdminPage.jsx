import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dog,
  Edit3,
  FileText,
  Lock,
  LogOut,
  MessageSquare,
  Phone,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { auth } from '../firebase'
import { SERVICES } from '../constants/services'
import {
  createAdminBooking,
  deleteBooking,
  saveAvailableDay,
  subscribeAvailableDays,
  subscribeBookings,
  updateAdminBooking,
  updateBookingVisitDetails,
} from '../services/bookingService'
import {
  createDog,
  findMatchingDog,
  getServiceIdForSize,
  inferSizeFromServiceId,
  normalizeDogName,
  normalizePhone,
  parseDogNameAndBreed,
  searchMatchingDogs,
  subscribeDogs,
  syncUnlinkedBookings,
  updateDogLastVisitDate,
} from '../services/dogService'
import DogsTab from '../components/DogsTab'
import BreedAutocomplete from '../components/BreedAutocomplete'
import {
  DEFAULT_VISIT_FLAGS,
  VisitCharacteristicsForm,
  VisitFlagBadges,
} from '../components/VisitCharacteristics'
import {
  findOverlappingBookings,
  formatPolishDate,
  getDayEffectiveStatus,
  getTodayDateStr,
  minutesToTime,
  timeToMinutes,
} from '../utils/slots'

const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

const MANUAL_STATUS_OPTIONS = [
  {
    value: 'auto',
    label: 'Auto',
    shortLabel: 'Auto',
    hint: 'Wylicza się z godzin i wizyt',
    dotClass: 'bg-[#c2e8fb]',
    checkClass: 'text-[#2d374a]',
    activeBg: 'bg-[#c2e8fb]',
  },
  {
    value: 'available',
    label: 'Dostępny',
    shortLabel: 'Dostępny',
    hint: 'Zielony dla klientów',
    dotClass: 'bg-emerald-500',
    checkClass: 'text-white',
    activeBg: 'bg-[#b0ddd3]',
  },
  {
    value: 'partial',
    label: 'Częściowo zajęty',
    shortLabel: 'Częściowo',
    hint: 'Żółty dla klientów',
    dotClass: 'bg-amber-400',
    checkClass: 'text-[#2d374a]',
    activeBg: 'bg-[#f3e206]',
  },
  {
    value: 'full',
    label: 'Brak miejsc',
    shortLabel: 'Brak miejsc',
    hint: 'Czerwony dla klientów',
    dotClass: 'bg-[#ed254f]',
    checkClass: 'text-white',
    activeBg: 'bg-[#ed254f] text-white',
  },
  {
    value: 'closed',
    label: 'Zamknięte',
    shortLabel: 'Zamknięte',
    hint: 'Szary / niedostępny online',
    dotClass: 'bg-gray-300',
    checkClass: 'text-[#2d374a]',
    activeBg: 'bg-gray-200',
  },
]

const BOOKING_SOURCES = ['Telefon', 'SMS', 'Inna platforma', 'Online']

const SOURCE_BADGE_STYLES = {
  Online: 'bg-[#b0ddd3] text-[#2d374a]',
  Telefon: 'bg-[#c2e8fb] text-[#2d374a]',
  SMS: 'bg-[#f3e206] text-[#2d374a]',
  'Inna platforma': 'bg-[#e6c6db] text-[#2d374a]',
}

const STATUS_DOT_STYLES = {
  available: 'bg-emerald-500',
  partial: 'bg-amber-400',
  full: 'bg-[#ed254f]',
  closed: 'bg-gray-300',
}

const STATUS_BORDER_STYLES = {
  available: 'border-emerald-600 bg-emerald-50/70',
  partial: 'border-amber-500 bg-amber-50/80',
  full: 'border-[#ed254f] bg-rose-50/80',
  closed: 'border-[#2d374a]/25 bg-[#f9f9f9]',
}

const STATUS_LABEL_PL = {
  available: 'Dostępny (zielony)',
  partial: 'Częściowo zajęty (żółty)',
  full: 'Brak miejsc (czerwony)',
  closed: 'Zamknięte (szary)',
}

function getServiceShortLabel(service) {
  if (service.id === 'trimming') return 'Trymowanie'
  const match = service.badge.match(/Rozmiar\s+[A-Z]+/)
  return match ? match[0] : service.badge
}

function findServiceForBooking(booking) {
  if (booking.serviceId) {
    const byId = SERVICES.find((s) => s.id === booking.serviceId)
    if (byId) return byId
  }
  if (booking.serviceName) {
    const byName = SERVICES.find((s) => s.name === booking.serviceName)
    if (byName) return byName
  }
  return SERVICES[0]
}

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
  const [dogs, setDogs] = useState([])
  const [bookingsLoaded, setBookingsLoaded] = useState(false)
  const [dogsLoaded, setDogsLoaded] = useState(false)
  const [adminError, setAdminError] = useState('')

  // Nawigacja zakładek panelu admina (synchronizowana z URL, aby odświeżenie zachowywało widok)
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'dogs' ? 'dogs' : 'calendar'
  const selectedDogKey =
    activeTab === 'dogs' ? searchParams.get('dog') || null : null

  function navigateAdminTab(tab, dogKey = null) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (tab === 'dogs') {
        next.set('tab', 'dogs')
        if (dogKey) {
          next.set('dog', dogKey)
        } else {
          next.delete('dog')
        }
      } else {
        next.delete('tab')
        next.delete('dog')
      }
      return next
    })
  }

  function handleSelectDogKey(dogKey) {
    navigateAdminTab('dogs', dogKey)
  }

  const [creatingDogFromBookingId, setCreatingDogFromBookingId] = useState(null)

  const todayStr = getTodayDateStr()
  const [todayYear, todayMonth] = todayStr.split('-').map(Number)

  // Kalendarz miesiąca i wybrany dzień
  const [viewYear, setViewYear] = useState(todayYear)
  const [viewMonth, setViewMonth] = useState(todayMonth - 1)
  const [selectedDate, setSelectedDate] = useState(todayStr)

  // Ustawienia dostępności wybranego dnia
  const [dayStartTime, setDayStartTime] = useState('09:00')
  const [dayEndTime, setDayEndTime] = useState('17:00')
  const [dayManualStatus, setDayManualStatus] = useState('closed')
  const [savingDay, setSavingDay] = useState(false)
  const [daySavedMsg, setDaySavedMsg] = useState('')
  const [showDaySettings, setShowDaySettings] = useState(false)

  // Usuwanie wizyty
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  // Modal dodawania / edycji wizyty
  const [modalOpen, setModalOpen] = useState(false)
  const [editingBookingId, setEditingBookingId] = useState(null)
  const [formServiceId, setFormServiceId] = useState(SERVICES[0].id)
  const [formDate, setFormDate] = useState(todayStr)
  const [formStartTime, setFormStartTime] = useState('10:00')
  const [formEndTime, setFormEndTime] = useState('12:30')
  const [formOwnerName, setFormOwnerName] = useState('')
  const [formDogName, setFormDogName] = useState('')
  const [formBreed, setFormBreed] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formSource, setFormSource] = useState('Telefon')
  const [formNotes, setFormNotes] = useState('')
  const [formVisitFlags, setFormVisitFlags] = useState(DEFAULT_VISIT_FLAGS)
  const [formVisitNotes, setFormVisitNotes] = useState('')
  const [formDogId, setFormDogId] = useState('')
  const [activeSuggestionField, setActiveSuggestionField] = useState(null)
  const [formError, setFormError] = useState('')
  const [savingBooking, setSavingBooking] = useState(false)

  const dayPanelRef = useRef(null)
  const syncInProgressRef = useRef(false)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setAuthLoading(false)
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    if (!user) {
      setBookingsLoaded(false)
      setDogsLoaded(false)
      return
    }

    const unsubDays = subscribeAvailableDays(
      (days) => setAvailableDays(days),
      () => setAdminError('Brak uprawnień lub błąd odczytu availableDays.')
    )

    const unsubBookings = subscribeBookings(
      (list) => {
        setBookings(list)
        setBookingsLoaded(true)
      },
      () => setAdminError('Brak uprawnień lub błąd odczytu bookings.')
    )

    const unsubDogs = subscribeDogs(
      (list) => {
        setDogs(list)
        setDogsLoaded(true)
      },
      () => setAdminError('Brak uprawnień lub błąd odczytu dogs.')
    )

    return () => {
      unsubDays()
      unsubBookings()
      unsubDogs()
    }
  }, [user])

  // Automatyczna synchronizacja nieprzypisanych wizyt w tle po otwarciu/odświeżeniu #/admin
  useEffect(() => {
    if (!user || !bookingsLoaded || !dogsLoaded) return
    const hasUnlinked = bookings.some((b) => !b.dogId)
    if (!hasUnlinked) return

    if (syncInProgressRef.current) return

    let cancelled = false
    const runSync = async () => {
      syncInProgressRef.current = true
      try {
        await syncUnlinkedBookings(bookings, dogs)
      } catch (err) {
        if (!cancelled) {
          console.error('Błąd automatycznej synchronizacji wizyt z kartami psów:', err)
        }
      } finally {
        syncInProgressRef.current = false
      }
    }

    runSync()

    return () => {
      cancelled = true
    }
  }, [user, bookingsLoaded, dogsLoaded, bookings, dogs])

  const availableMap = useMemo(() => {
    const map = new Map()
    availableDays.forEach((d) => map.set(d.date, d))
    return map
  }, [availableDays])

  const bookingsByDateMap = useMemo(() => {
    const map = new Map()
    bookings.forEach((b) => {
      const list = map.get(b.date) || []
      list.push(b)
      map.set(b.date, list)
    })
    return map
  }, [bookings])

  // Synchronizuj lokalny formularz dostępności dnia przy zmianie wybranego dnia lub danych z Firestore
  const selectedDayConfig = availableMap.get(selectedDate)
  useEffect(() => {
    if (selectedDayConfig) {
      const isOpen =
        typeof selectedDayConfig.isOpen === 'boolean'
          ? selectedDayConfig.isOpen
          : selectedDayConfig.active !== false
      const status =
        selectedDayConfig.manualStatus || (isOpen ? 'auto' : 'closed')
      setDayStartTime(selectedDayConfig.startTime || '09:00')
      setDayEndTime(selectedDayConfig.endTime || '17:00')
      setDayManualStatus(isOpen ? status : 'closed')
    } else {
      setDayStartTime('09:00')
      setDayEndTime('17:00')
      setDayManualStatus('auto')
    }
    setDaySavedMsg('')
    setConfirmDeleteId(null)
  }, [selectedDate, selectedDayConfig])

  const selectedDayBookings = useMemo(
    () => bookingsByDateMap.get(selectedDate) || [],
    [bookingsByDateMap, selectedDate]
  )

  const selectedDayEffective = useMemo(
    () =>
      getDayEffectiveStatus({
        dateStr: selectedDate,
        dayConfig: selectedDayConfig,
        dayBookings: selectedDayBookings,
        serviceDurationMinutes: 150,
        todayStr,
        ignorePast: true,
      }),
    [selectedDate, selectedDayConfig, selectedDayBookings, todayStr]
  )

  // Generowanie komórek miesiąca (Pn-Nd)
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

  const handleSelectDay = (dateStr) => {
    setSelectedDate(dateStr)
    setAdminError('')
  }

  const handleSaveDayAvailability = async (overrideStatus = null) => {
    const statusToSave = overrideStatus || dayManualStatus
    if (timeToMinutes(dayEndTime) <= timeToMinutes(dayStartTime)) {
      setAdminError('Godzina zakończenia pracy musi być późniejsza niż godzina rozpoczęcia.')
      return
    }
    setAdminError('')
    setSavingDay(true)
    setDaySavedMsg('')
    try {
      await saveAvailableDay({
        date: selectedDate,
        isOpen: statusToSave !== 'closed',
        startTime: dayStartTime,
        endTime: dayEndTime,
        manualStatus: statusToSave,
      })
      setDayManualStatus(statusToSave)
      setDaySavedMsg('Zapisano dostępność')
      setTimeout(() => setDaySavedMsg(''), 2500)
    } catch (err) {
      setAdminError(err.message || 'Nie udało się zapisać dostępności dnia.')
    } finally {
      setSavingDay(false)
    }
  }

  const handleDeleteBooking = async (bookingId) => {
    setAdminError('')
    setDeletingId(bookingId)
    try {
      await deleteBooking(bookingId)
      setConfirmDeleteId(null)
    } catch (err) {
      setAdminError(err.message || 'Nie udało się usunąć wizyty.')
    } finally {
      setDeletingId(null)
    }
  }

  // Otwieranie modala dodawania / edycji
  const openAddModal = () => {
    const defaultService = SERVICES[0]
    const defaultStart = '10:00'
    const defaultEnd = minutesToTime(
      timeToMinutes(defaultStart) + defaultService.durationMinutes
    )
    setEditingBookingId(null)
    setFormServiceId(defaultService.id)
    setFormDate(selectedDate)
    setFormStartTime(defaultStart)
    setFormEndTime(defaultEnd)
    setFormOwnerName('')
    setFormDogName('')
    setFormBreed('')
    setFormPhone('')
    setFormSource('Telefon')
    setFormNotes('')
    setFormVisitFlags(DEFAULT_VISIT_FLAGS)
    setFormVisitNotes('')
    setFormDogId('')
    setActiveSuggestionField(null)
    setFormError('')
    setModalOpen(true)
  }

  const openEditModal = (booking) => {
    const matchedService = findServiceForBooking(booking)
    const start = booking.startTime || booking.time || '10:00'
    const end =
      booking.endTime ||
      minutesToTime(
        timeToMinutes(start) +
          (Number(booking.durationMinutes) || matchedService.durationMinutes)
      )
    const parsedDog = parseDogNameAndBreed(booking.dogName)
    setEditingBookingId(booking.id)
    setFormServiceId(matchedService.id)
    setFormDate(booking.date)
    setFormStartTime(start)
    setFormEndTime(end)
    setFormOwnerName(booking.ownerName || '')
    setFormDogName(booking.breed ? booking.dogName || '' : parsedDog.name || booking.dogName || '')
    setFormBreed(booking.breed || parsedDog.breed || '')
    setFormPhone(booking.phone || '')
    setFormSource(booking.source || 'Online')
    setFormNotes(booking.notes || '')
    setFormVisitFlags({
      ...DEFAULT_VISIT_FLAGS,
      ...(booking.visitFlags || {}),
    })
    setFormVisitNotes(booking.visitNotes || '')
    setFormDogId(booking.dogId || '')
    setActiveSuggestionField(null)
    setFormError('')
    setModalOpen(true)
  }

  const matchedModalDog = useMemo(() => {
    if (!modalOpen) return null
    return findMatchingDog(dogs, {
      dogId: formDogId,
      dogName: formDogName,
      phone: formPhone,
    })
  }, [modalOpen, dogs, formDogId, formDogName, formPhone])

  const dogSuggestions = useMemo(() => {
    if (!modalOpen || !user) return []
    return searchMatchingDogs(dogs, {
      phoneQuery: formPhone,
      dogNameQuery: formDogName,
    })
  }, [modalOpen, user, dogs, formPhone, formDogName])

  const renderDogSuggestions = (fieldKey, title) => {
    if (activeSuggestionField !== fieldKey || dogSuggestions.length === 0 || matchedModalDog) {
      return null
    }
    return (
      <div className="mt-1 bg-white border-2 border-[#2d374a] rounded-[12px] shadow-[4px_4px_0_#2d374a] max-h-52 overflow-y-auto divide-y divide-[#2d374a]/15 z-30">
        <div className="px-3 py-1.5 bg-[#f3e206]/45 text-[11px] font-extrabold text-[#2d374a] flex items-center justify-between">
          <span>{title}</span>
          <button
            type="button"
            onClick={() => setActiveSuggestionField(null)}
            className="underline cursor-pointer"
          >
            Ukryj
          </button>
        </div>
        {dogSuggestions.map((dog) => (
          <button
            key={dog.id}
            type="button"
            onClick={() => handleSelectSuggestedDog(dog)}
            className="w-full text-left px-3 py-2 hover:bg-[#c2e8fb]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-[#2d374a]">
                {dog.name}
                {dog.breed ? ` (${dog.breed})` : ''}
              </span>
              {dog.sizeCategory && (
                <span className="px-1.5 py-0.5 rounded bg-[#b0ddd3] border border-[#2d374a] text-[10px] font-extrabold text-[#2d374a]">
                  {dog.sizeCategory}
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-[#294156]">
              {dog.ownerName ? `${dog.ownerName} • ` : ''}
              {dog.phone}
            </div>
          </button>
        ))}
      </div>
    )
  }

  const handleSelectSuggestedDog = (dog) => {
    setFormDogId(dog.id)
    setFormOwnerName(dog.ownerName || '')
    setFormPhone(dog.phone || '')
    setFormDogName(dog.name || '')
    setFormBreed(dog.breed || '')
    const matchedServiceId = getServiceIdForSize(dog.sizeCategory)
    if (matchedServiceId) {
      setFormServiceId(matchedServiceId)
      const service = SERVICES.find((s) => s.id === matchedServiceId)
      if (service && formStartTime && formStartTime.includes(':')) {
        const startMin = timeToMinutes(formStartTime)
        setFormEndTime(minutesToTime(startMin + service.durationMinutes))
      }
    }
    setActiveSuggestionField(null)
  }

  const handleFormDogNameChange = (value) => {
    setFormDogName(value)
    setActiveSuggestionField('dog')
    if (formDogId) {
      const selected = dogs.find((d) => d.id === formDogId)
      const selectedNormName = selected
        ? selected.normalizedDogName || normalizeDogName(selected.name)
        : ''
      if (normalizeDogName(value) !== selectedNormName) {
        setFormDogId('')
      }
    }
  }

  const handleFormPhoneChange = (value) => {
    setFormPhone(value)
    setActiveSuggestionField('phone')
    if (formDogId) {
      const selected = dogs.find((d) => d.id === formDogId)
      const selectedNormPhone = selected
        ? selected.normalizedPhone || normalizePhone(selected.phone)
        : ''
      if (normalizePhone(value) !== selectedNormPhone) {
        setFormDogId('')
      }
    }
  }

  const handleCreateDogFromBooking = async (booking) => {
    setAdminError('')
    setCreatingDogFromBookingId(booking.id)
    try {
      const { name, breed } = parseDogNameAndBreed(booking.dogName)
      const newDogId = await createDog({
        name: name || booking.dogName,
        breed: booking.breed || breed,
        sizeCategory: inferSizeFromServiceId(booking.serviceId),
        ownerName: booking.ownerName || '',
        phone: booking.phone || '',
        generalNotes: '',
      })
      await updateBookingVisitDetails(booking.id, { dogId: newDogId })
    } catch (err) {
      setAdminError(err.message || 'Nie udało się utworzyć karty psa.')
    } finally {
      setCreatingDogFromBookingId(null)
    }
  }

  const handleFormServiceChange = (serviceId) => {
    setFormServiceId(serviceId)
    const service = SERVICES.find((s) => s.id === serviceId)
    if (service && formStartTime) {
      const startMin = timeToMinutes(formStartTime)
      setFormEndTime(minutesToTime(startMin + service.durationMinutes))
    }
  }

  const handleFormStartTimeChange = (newStart) => {
    setFormStartTime(newStart)
    const service = SERVICES.find((s) => s.id === formServiceId)
    if (service && newStart && newStart.includes(':')) {
      const startMin = timeToMinutes(newStart)
      setFormEndTime(minutesToTime(startMin + service.durationMinutes))
    }
  }

  // Sprawdzanie kolizji na żywo w modalu
  const overlappingBookings = useMemo(() => {
    if (!modalOpen || !formDate || !formStartTime || !formEndTime) return []
    const dateBookings = bookingsByDateMap.get(formDate) || []
    return findOverlappingBookings(
      dateBookings,
      formStartTime,
      formEndTime,
      editingBookingId
    )
  }, [
    modalOpen,
    formDate,
    formStartTime,
    formEndTime,
    bookingsByDateMap,
    editingBookingId,
  ])

  const handleSaveBooking = async (e) => {
    e.preventDefault()
    setFormError('')

    const startMin = timeToMinutes(formStartTime)
    const endMin = timeToMinutes(formEndTime)
    if (!formDate) {
      setFormError('Wybierz datę wizyty.')
      return
    }
    if (endMin <= startMin) {
      setFormError('Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia.')
      return
    }
    if (formDogName.trim().length < 2) {
      setFormError('Wpisz imię psa (min. 2 znaki).')
      return
    }
    if (formPhone.trim().length < 5) {
      setFormError('Wpisz numer telefonu klienta.')
      return
    }

    const service = SERVICES.find((s) => s.id === formServiceId) || SERVICES[0]

    setSavingBooking(true)
    try {
      let resolvedDogId = formDogId || matchedModalDog?.id || ''
      const existingDog = resolvedDogId
        ? dogs.find((d) => d.id === resolvedDogId)
        : null

      if (existingDog) {
        await updateDogLastVisitDate(
          existingDog.id,
          existingDog.lastVisitDate,
          formDate
        )
      } else {
        const parsed = parseDogNameAndBreed(formDogName)
        resolvedDogId = await createDog({
          name: parsed.name || formDogName,
          breed: formBreed.trim() || parsed.breed,
          sizeCategory: inferSizeFromServiceId(service.id),
          ownerName: formOwnerName,
          phone: formPhone,
          generalNotes: '',
          lastVisitDate: formDate,
        })
      }

      const payload = {
        date: formDate,
        serviceId: service.id,
        serviceName: service.name,
        startTime: formStartTime,
        endTime: formEndTime,
        durationMinutes: endMin - startMin,
        ownerName: formOwnerName,
        dogName: formDogName,
        breed: formBreed,
        phone: formPhone,
        source: formSource,
        notes: formNotes,
        dogId: resolvedDogId,
        visitFlags: formVisitFlags,
        visitNotes: formVisitNotes,
      }

      if (editingBookingId) {
        await updateAdminBooking(editingBookingId, payload)
      } else {
        await createAdminBooking(payload)
      }
      setSelectedDate(formDate)
      setModalOpen(false)
    } catch (err) {
      setFormError(err.message || 'Nie udało się zapisać wizyty.')
    } finally {
      setSavingBooking(false)
    }
  }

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
            Zaloguj się, aby otworzyć księgę wizyt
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

  return (
    <div className="space-y-5 pb-20 md:pb-0">
      {/* Pasek górny CRM */}
      <div className="bg-white rounded-[22px] hard-shadow-md p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
            Księga Wizyt (CRM)
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[#294156] mt-1 truncate">
            {user.email}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddModal}
            className="btn !py-2 !px-3.5 sm:!px-5 !text-sm sm:!text-base"
          >
            <Plus className="w-4 h-4" />
            <span>Dodaj wizytę</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Wyloguj"
            className="btn-secondary !py-2 !px-3 !text-sm"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Wyloguj</span>
          </button>
        </div>
      </div>

      {/* Nawigacja zakładek u góry (widoczna na każdym ekranie) */}
      <nav
        aria-label="Sekcje panelu administratora"
        className="grid grid-cols-2 gap-2 bg-white rounded-[18px] hard-shadow-md p-2"
      >
        <button
          type="button"
          onClick={() => navigateAdminTab('calendar')}
          className={`min-h-[46px] px-4 py-2 rounded-[12px] border-2 font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-all ${
            activeTab === 'calendar'
              ? 'bg-[#c2e8fb] border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-[#2d374a]'
              : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
          }`}
        >
          <Calendar className="w-5 h-5 shrink-0" />
          <span>Kalendarz</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeTab === 'dogs') {
              handleSelectDogKey(null)
            } else {
              navigateAdminTab('dogs')
            }
          }}
          className={`min-h-[46px] px-4 py-2 rounded-[12px] border-2 font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-all ${
            activeTab === 'dogs'
              ? 'bg-[#f3e206] border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-[#2d374a]'
              : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
          }`}
        >
          <BookOpen className="w-5 h-5 shrink-0" />
          <span>Karty psów</span>
          {dogs.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#2d374a] text-white text-xs font-extrabold">
              {dogs.length}
            </span>
          )}
        </button>
      </nav>

      {adminError && (
        <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] rounded-[16px] p-4 flex items-center justify-between gap-3 font-semibold">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{adminError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdminError('')}
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'dogs' ? (
        <DogsTab
          dogs={dogs}
          bookings={bookings}
          selectedDogKey={selectedDogKey}
          onSelectDogKey={handleSelectDogKey}
        />
      ) : (
        <>
          {/* Sekcja 1: Kalendarz miesięczny */}
      <section className="bg-white rounded-[24px] hard-shadow-lg p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Poprzedni miesiąc"
            className="w-11 h-11 rounded-full bg-[#e6c6db] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center cursor-pointer active:translate-y-0.5"
          >
            <ChevronLeft className="w-5 h-5 text-[#2d374a]" />
          </button>

          <div className="text-center">
            <h2 className="font-title text-xl sm:text-2xl text-[#2d374a] capitalize leading-none">
              {monthTitle}
            </h2>
            <p className="text-xs font-semibold text-[#294156] mt-1">
              Dotknij dzień, aby zobaczyć wizyty i ustawienia
            </p>
          </div>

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
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5 text-center">
            {WEEKDAYS_PL.map((wd) => (
              <div
                key={wd}
                className="text-xs sm:text-sm font-bold text-[#294156] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-[52px]" />
              }

              const dayConfig = availableMap.get(cell.dateStr)
              const dayBookings = bookingsByDateMap.get(cell.dateStr) || []
              const bookedCount = dayBookings.length
              const isSelected = selectedDate === cell.dateStr
              const isToday = cell.dateStr === todayStr

              const { status } = getDayEffectiveStatus({
                dateStr: cell.dateStr,
                dayConfig,
                dayBookings,
                serviceDurationMinutes: 150,
                todayStr,
                ignorePast: true,
              })

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => handleSelectDay(cell.dateStr)}
                  className={`relative min-h-[54px] sm:min-h-[66px] rounded-[12px] border-2 flex flex-col items-center justify-center p-1 cursor-pointer transition-all select-none ${
                    isSelected
                      ? 'bg-[#c2e8fb] border-[#2d374a] shadow-[3px_3px_0_#2d374a] -translate-y-0.5 ring-2 ring-[#2d374a]/30'
                      : `${STATUS_BORDER_STYLES[status]} hover:border-[#2d374a]`
                  }`}
                >
                  <span
                    className={`font-title text-base sm:text-xl leading-none ${
                      isToday ? 'underline decoration-2' : ''
                    } text-[#2d374a]`}
                  >
                    {cell.day}
                  </span>

                  {/* Kropka statusu widocznego dla klientów */}
                  <div className="mt-1.5 flex items-center gap-1">
                    <span
                      title={STATUS_LABEL_PL[status]}
                      className={`w-2.5 h-2.5 rounded-full border border-[#2d374a] ${STATUS_DOT_STYLES[status]}`}
                    />
                    {isToday && (
                      <span className="text-[9px] font-extrabold uppercase text-[#2d374a] hidden sm:inline">
                        Dziś
                      </span>
                    )}
                  </div>

                  {/* Licznik wpisanych wizyt */}
                  {bookedCount > 0 && (
                    <span
                      title={`Wizyty: ${bookedCount}`}
                      className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#2d374a] text-white border border-white text-[11px] font-bold flex items-center justify-center shadow-sm"
                    >
                      {bookedCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Minimalistyczny pasek dostępności dnia dla klientów (jednocześnie legenda) */}
        <div className="bg-[#f9f9f9] border-2 border-[#2d374a]/20 rounded-[16px] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#2d374a]">
              <span
                className={`w-2.5 h-2.5 rounded-full border border-[#2d374a] shrink-0 ${
                  STATUS_DOT_STYLES[selectedDayEffective.status]
                }`}
              />
              <span>
                {selectedDate.split('-').reverse().slice(0, 2).join('.')} · Klient widzi:{' '}
                <span className="underline decoration-[#2d374a]/30">
                  {STATUS_LABEL_PL[selectedDayEffective.status].split(' (')[0]}
                </span>
              </span>
              {daySavedMsg && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                  <Check className="w-3 h-3" />
                  <span>Zapisano</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowDaySettings((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all cursor-pointer ${
                showDaySettings
                  ? 'bg-[#c2e8fb] border-[#2d374a] text-[#2d374a]'
                  : 'bg-white border-[#2d374a]/30 text-[#294156] hover:border-[#2d374a]'
              }`}
              title="Zmień godziny pracy tego dnia"
            >
              <Clock className="w-3 h-3" />
              <span>
                {dayStartTime}–{dayEndTime}
              </span>
            </button>
          </div>

          {/* 5 kolorowych kropek statusu */}
          <div className="grid grid-cols-5 gap-1 sm:gap-2">
            {MANUAL_STATUS_OPTIONS.map((opt) => {
              const active = dayManualStatus === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingDay}
                  onClick={() => handleSaveDayAvailability(opt.value)}
                  title={opt.hint}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-[12px] border-2 transition-all cursor-pointer select-none ${
                    active
                      ? 'bg-white border-[#2d374a] shadow-[2px_2px_0_#2d374a]'
                      : 'border-transparent hover:bg-white/70'
                  }`}
                >
                  <span
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                      opt.dotClass
                    } ${
                      active
                        ? 'border-[#2d374a] scale-105'
                        : 'border-[#2d374a]/45'
                    }`}
                  >
                    {opt.value === 'auto' ? (
                      <span className="text-[11px] font-extrabold text-[#2d374a] leading-none">
                        A
                      </span>
                    ) : active ? (
                      <Check className={`w-4 h-4 stroke-[3] ${opt.checkClass}`} />
                    ) : null}
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] leading-tight text-center ${
                      active
                        ? 'font-extrabold text-[#2d374a]'
                        : 'font-semibold text-[#294156]/80'
                    }`}
                  >
                    {opt.shortLabel}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Rozwijane godziny pracy tego dnia */}
          {showDaySettings && (
            <div className="pt-2 border-t border-[#2d374a]/15 flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[100px]">
                <label
                  htmlFor="day-start-time"
                  className="block font-bold text-[11px] text-[#2d374a] mb-0.5"
                >
                  Od:
                </label>
                <input
                  id="day-start-time"
                  type="time"
                  value={dayStartTime}
                  onChange={(e) => setDayStartTime(e.target.value)}
                  className="input-brutal !min-h-[38px] !py-1 !text-xs"
                />
              </div>
              <div className="flex-1 min-w-[100px]">
                <label
                  htmlFor="day-end-time"
                  className="block font-bold text-[11px] text-[#2d374a] mb-0.5"
                >
                  Do:
                </label>
                <input
                  id="day-end-time"
                  type="time"
                  value={dayEndTime}
                  onChange={(e) => setDayEndTime(e.target.value)}
                  className="input-brutal !min-h-[38px] !py-1 !text-xs"
                />
              </div>
              <button
                type="button"
                disabled={savingDay}
                onClick={() => handleSaveDayAvailability()}
                className="btn-secondary !min-h-[38px] !py-1.5 !px-3 !text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingDay ? 'Zapis...' : 'Zapisz godziny'}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Sekcja 2: Szczegółowy widok wybranego dnia */}
      <section
        ref={dayPanelRef}
        className="bg-white rounded-[24px] hard-shadow-lg p-4 sm:p-6 space-y-5"
      >
        {/* Nagłówek dnia + przycisk Dodaj wizytę */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-[#2d374a]/15">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#f9f9f9] border border-[#2d374a] text-xs font-bold text-[#2d374a]">
                <span
                  className={`w-2.5 h-2.5 rounded-full border border-[#2d374a] ${
                    STATUS_DOT_STYLES[selectedDayEffective.status]
                  }`}
                />
                <span>Klient widzi: {STATUS_LABEL_PL[selectedDayEffective.status]}</span>
              </span>
            </div>
            <h2 className="font-title text-2xl sm:text-3xl text-[#2d374a] capitalize leading-tight">
              {formatPolishDate(selectedDate)}
            </h2>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="btn w-full sm:w-auto shrink-0"
          >
            <Plus className="w-5 h-5" />
            <span>+ Dodaj wizytę</span>
          </button>
        </div>

        {/* Chronologiczna lista wizyt wybranego dnia */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-xl text-[#2d374a] flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              <span>Wizyty tego dnia ({selectedDayBookings.length})</span>
            </h3>
          </div>

          {selectedDayBookings.length === 0 ? (
            <div className="bg-[#c2e8fb]/45 border-2 border-[#2d374a] rounded-[16px] p-5 text-center space-y-3">
              <p className="font-semibold text-[#294156]">
                Brak wpisanych wizyt na ten dzień.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="btn-secondary !py-2 !px-4 !text-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Dodaj pierwszą wizytę</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDayBookings.map((booking) => {
                const isConfirming = confirmDeleteId === booking.id
                const isDeleting = deletingId === booking.id
                const source = booking.source || 'Online'
                const sourceStyle =
                  SOURCE_BADGE_STYLES[source] || 'bg-gray-100 text-[#2d374a]'
                const matchedDog = findMatchingDog(dogs, booking)
                const isCreatingDog = creatingDogFromBookingId === booking.id

                return (
                  <article
                    key={booking.id}
                    className="bg-[#f9f9f9] border-2 border-[#2d374a] shadow-[4px_4px_0_#2d374a] rounded-[16px] p-4 space-y-3"
                  >
                    {/* Góra karty: przedział godzinowy, źródło, usługa */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f3e206] border-2 border-[#2d374a] text-sm font-extrabold text-[#2d374a]">
                          <Clock className="w-4 h-4" />
                          <span>
                            {booking.startTime || booking.time}
                            {booking.endTime ? ` – ${booking.endTime}` : ''}
                          </span>
                        </span>

                        <span
                          className={`px-2.5 py-0.5 rounded-full border border-[#2d374a] text-xs font-bold ${sourceStyle}`}
                        >
                          {source}
                        </span>
                      </div>

                      {booking.serviceName && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#2d374a] text-xs font-bold text-[#2d374a]">
                          <Scissors className="w-3.5 h-3.5 shrink-0" />
                          <span>{booking.serviceName}</span>
                        </span>
                      )}
                    </div>

                    {/* Dane psa i kontakt */}
                    <div
                      className={`grid grid-cols-1 ${
                        booking.ownerName ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                      } gap-2 text-[#294156]`}
                    >
                      {booking.ownerName && (
                        <div className="flex items-center gap-2 font-bold text-base">
                          <User className="w-4 h-4 text-[#2d374a] shrink-0" />
                          <span>{booking.ownerName}</span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 font-bold text-base">
                        <Dog className="w-4 h-4 text-[#2d374a] shrink-0" />
                        <span>
                          {booking.dogName}
                          {booking.breed ? ` (${booking.breed})` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 font-bold text-base">
                        <Phone className="w-4 h-4 text-[#2d374a] shrink-0" />
                        <a
                          href={`tel:${booking.phone}`}
                          className="underline text-[#2d374a] hover:opacity-80"
                        >
                          {booking.phone}
                        </a>
                      </div>
                    </div>

                    {/* Notatka */}
                    {booking.notes && (
                      <div className="flex items-start gap-2 text-sm font-medium text-[#294156] bg-[#c2e8fb]/45 border border-[#2d374a]/40 rounded-[10px] px-3 py-2">
                        <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                        <span>{booking.notes}</span>
                      </div>
                    )}

                    {/* Notatka z wizyty (dzienniczek) */}
                    {booking.visitNotes && (
                      <div className="flex items-start gap-2 text-sm font-medium text-[#294156] bg-[#f3e206]/25 border border-[#2d374a]/40 rounded-[10px] px-3 py-2">
                        <FileText className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                        <span>
                          <strong className="font-bold">Notatka z wizyty:</strong>{' '}
                          {booking.visitNotes}
                        </span>
                      </div>
                    )}

                    {/* Powiązanie z kartą psa */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div>
                        {matchedDog ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigateAdminTab('dogs', `dog:${matchedDog.id}`)
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-[8px] bg-[#b0ddd3] hover:bg-[#9ed3c7] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-xs sm:text-sm text-[#2d374a] cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Karta psa: {matchedDog.name}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isCreatingDog}
                            onClick={() => handleCreateDogFromBooking(booking)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-[8px] bg-[#f3e206] hover:bg-[#e5d505] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-xs sm:text-sm text-[#2d374a] cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {isCreatingDog
                                ? 'Tworzenie karty...'
                                : '+ Utwórz kartę psa'}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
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
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(booking)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[8px] bg-[#c2e8fb] hover:bg-[#b0ddd3] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-sm text-[#2d374a] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                            <span>Edytuj</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(booking.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[8px] bg-[#e6c6db] hover:bg-[#ed254f] hover:text-white border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-sm text-[#2d374a] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Usuń</span>
                          </button>
                        </>
                      )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
        </>
      )}

      {/* Stała dolna nawigacja na telefonach (mobile-first) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t-2 border-[#2d374a] px-3 py-2 shadow-[0_-4px_0_rgba(45,55,74,0.12)]">
        <div className="max-w-lg mx-auto grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => navigateAdminTab('calendar')}
            className={`min-h-[46px] rounded-[12px] border-2 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-[#c2e8fb] border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/30 text-[#294156]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Kalendarz</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeTab === 'dogs') {
                handleSelectDogKey(null)
              } else {
                navigateAdminTab('dogs')
              }
            }}
            className={`min-h-[46px] rounded-[12px] border-2 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'dogs'
                ? 'bg-[#f3e206] border-[#2d374a] shadow-[2px_2px_0_#2d374a] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/30 text-[#294156]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Karty psów</span>
          </button>
        </div>
      </div>

      {/* Modal dodawania i edycji wizyty */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#2d374a]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-modal-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border-2 border-[#2d374a] shadow-[0_-4px_0_#2d374a] sm:shadow-[6px_6px_0_#2d374a] max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="booking-modal-title"
                className="font-title text-2xl text-[#2d374a]"
              >
                {editingBookingId ? 'Edytuj wizytę' : 'Nowa wizyta'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Zamknij"
                className="w-10 h-10 rounded-full bg-[#f9f9f9] border-2 border-[#2d374a] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5 text-[#2d374a]" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="space-y-4">
              {/* Usługa / kategoria psa */}
              <div>
                <label className="block font-bold text-sm text-[#2d374a] mb-2">
                  Usługa / kategoria psa
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SERVICES.map((srv) => {
                    const active = formServiceId === srv.id
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => handleFormServiceChange(srv.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-[10px] border-2 border-[#2d374a] text-left cursor-pointer transition-all ${
                          active
                            ? 'bg-[#c2e8fb] shadow-[2px_2px_0_#2d374a]'
                            : 'bg-[#f9f9f9] hover:bg-[#e6c6db]/35'
                        }`}
                      >
                        <span className="block font-bold text-xs sm:text-sm text-[#2d374a] leading-tight">
                          {getServiceShortLabel(srv)}
                        </span>
                        <span className="block text-[11px] font-semibold text-[#294156]">
                          {srv.durationMinutes} min
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Data + godziny */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="booking-date"
                    className="block font-bold text-sm text-[#2d374a] mb-1"
                  >
                    Data
                  </label>
                  <input
                    id="booking-date"
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="input-brutal !min-h-[44px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="booking-start"
                    className="block font-bold text-sm text-[#2d374a] mb-1"
                  >
                    Od godziny
                  </label>
                  <input
                    id="booking-start"
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => handleFormStartTimeChange(e.target.value)}
                    className="input-brutal !min-h-[44px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="booking-end"
                    className="block font-bold text-sm text-[#2d374a] mb-1"
                  >
                    Do godziny
                  </label>
                  <input
                    id="booking-end"
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="input-brutal !min-h-[44px]"
                  />
                </div>
              </div>

              {/* Ostrzeżenie o kolizji (pozwala zapisać) */}
              {overlappingBookings.length > 0 && (
                <div className="bg-[#f3e206]/65 border-2 border-[#2d374a] rounded-[12px] p-3 flex items-start gap-2.5 text-sm font-bold text-[#2d374a]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#ed254f]" />
                  <div>
                    <p className="m-0">
                      Uwaga: wybrane godziny nachodzą na inną wizytę:
                    </p>
                    <ul className="mt-1 space-y-0.5 text-xs font-semibold">
                      {overlappingBookings.map((b) => (
                        <li key={b.id}>
                          • {b.startTime || b.time} – {b.endTime} ({b.dogName})
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs font-normal">
                      Możesz mimo to zapisać tę wizytę.
                    </p>
                  </div>
                </div>
              )}

              {/* Dane właściciela i psa */}
              <div>
                <label
                  htmlFor="booking-owner"
                  className="block font-bold text-sm text-[#2d374a] mb-1"
                >
                  Imię i nazwisko właściciela{' '}
                  <span className="font-normal text-xs text-[#294156]">
                    (opcjonalnie)
                  </span>
                </label>
                <input
                  id="booking-owner"
                  type="text"
                  placeholder="np. Anna Kowalska"
                  value={formOwnerName}
                  onChange={(e) => setFormOwnerName(e.target.value)}
                  className="input-brutal !min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <label
                    htmlFor="booking-dog"
                    className="block font-bold text-sm text-[#2d374a] mb-1"
                  >
                    Imię psa *
                  </label>
                  <input
                    id="booking-dog"
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="np. Fafik"
                    value={formDogName}
                    onFocus={() => setActiveSuggestionField('dog')}
                    onChange={(e) => handleFormDogNameChange(e.target.value)}
                    className="input-brutal !min-h-[44px]"
                  />
                  {renderDogSuggestions('dog', 'Podpowiedzi z kart psów')}
                </div>

                <div>
                  <label
                    htmlFor="booking-breed"
                    className="block font-bold text-sm text-[#2d374a] mb-1"
                  >
                    Rasa psa
                  </label>
                  <BreedAutocomplete
                    id="booking-breed"
                    value={formBreed}
                    onChange={setFormBreed}
                    placeholder="np. Pudel Miniaturowy"
                    className="!min-h-[44px]"
                  />
                </div>
              </div>

              <div className="relative">
                <label
                  htmlFor="booking-phone"
                  className="block font-bold text-sm text-[#2d374a] mb-1"
                >
                  Numer telefonu
                </label>
                <input
                  id="booking-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="off"
                  placeholder="np. 500 600 700"
                  value={formPhone}
                  onFocus={() => setActiveSuggestionField('phone')}
                  onChange={(e) => handleFormPhoneChange(e.target.value)}
                  className="input-brutal !min-h-[44px]"
                />
                {renderDogSuggestions('phone', 'Pasujące karty psów')}
              </div>

              {/* Automatyczne sprawdzanie karty psa */}
              {formDogName.trim().length >= 2 && formPhone.trim().length >= 5 && (
                <div>
                  {matchedModalDog ? (
                    <div className="bg-[#b0ddd3]/60 border-2 border-[#2d374a] rounded-[12px] px-3 py-2 text-xs sm:text-sm font-bold text-[#2d374a] flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0 text-emerald-700" />
                      <span>
                        Połączono z kartą psa: {matchedModalDog.name}
                        {matchedModalDog.breed ? ` (${matchedModalDog.breed})` : ''}
                      </span>
                    </div>
                  ) : (
                    <div className="bg-[#f3e206]/35 border-2 border-[#2d374a] rounded-[12px] px-3 py-2 text-xs sm:text-sm font-bold text-[#2d374a] flex items-center gap-2">
                      <Dog className="w-4 h-4 shrink-0 text-[#2d374a]" />
                      <span>
                        Brak karty — nowa karta psa zostanie utworzona automatycznie po zapisie
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Źródło zapisu */}
              <div>
                <label className="block font-bold text-sm text-[#2d374a] mb-2">
                  Źródło zapisu
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BOOKING_SOURCES.map((src) => {
                    const active = formSource === src
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setFormSource(src)}
                        className={`min-h-[44px] px-2.5 py-2 rounded-[10px] border-2 border-[#2d374a] font-bold text-xs sm:text-sm cursor-pointer transition-all ${
                          active
                            ? `${SOURCE_BADGE_STYLES[src]} shadow-[2px_2px_0_#2d374a]`
                            : 'bg-white hover:bg-gray-50'
                        }`}
                      >
                        {src}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Notatka wewnętrzna */}
              <div>
                <label
                  htmlFor="booking-notes"
                  className="block font-bold text-sm text-[#2d374a] mb-1"
                >
                  Notatka wewnętrzna{' '}
                  <span className="font-normal text-xs text-[#294156]">
                    (opcjonalnie)
                  </span>
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  placeholder="np. strzyżenie na krótko, wrażliwe łapy"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="input-brutal !min-h-[72px] py-2 resize-y"
                />
              </div>

              {/* Notatka z wizyty */}
              <VisitCharacteristicsForm
                idPrefix="modal-visit"
                visitNotes={formVisitNotes}
                onNotesChange={setFormVisitNotes}
                showSaveButton={false}
              />

              {formError && (
                <div className="bg-[#ed254f] text-white border-2 border-[#2d374a] rounded-[12px] px-4 py-2.5 text-sm font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary w-full sm:w-auto !min-h-[44px]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={savingBooking}
                  className="btn w-full sm:w-auto !min-h-[44px]"
                >
                  {savingBooking
                    ? 'Zapisywanie...'
                    : editingBookingId
                    ? 'Zapisz zmiany'
                    : 'Zapisz wizytę'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
