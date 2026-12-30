import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dog,
  Edit3,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  Plus,
  Scissors,
  Sparkles,
  StickyNote,
  Sun,
  Timer,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { auth } from '../firebase'
import {
  ActualDurationBadge,
  default as ActualDurationControl,
  getPlannedBookingMinutes,
} from '../components/ActualDurationControl'
import {
  SERVICES,
  formatPrice,
  getBookingPrice,
  getBookingServiceShortLabel,
} from '../constants/services'
import {
  createAdminBooking,
  deleteBooking,
  saveAvailableDay,
  subscribeAvailableDays,
  subscribeBookings,
  syncBookingsDogInfo,
  updateAdminBooking,
  updateBookingVisitDetails,
} from '../services/bookingService'
import {
  addDogGalleryPhotos,
  createDog,
  doesBookingBelongToDog,
  findMatchingDog,
  getServiceIdForSize,
  inferSizeFromServiceId,
  normalizeDogName,
  normalizePhone,
  parseDogNameAndBreed,
  resolveBookingDogDisplay,
  searchMatchingDogs,
  subscribeDogs,
  syncUnlinkedBookings,
  updateDog,
  updateDogLastVisitDate,
} from '../services/dogService'
import {
  getCalendarVisibleDogTags,
  getDogTagPillStyle,
} from '../constants/dogTags'
import {
  getOptimizedDogPhotoUrl,
  uploadVisitPhoto,
} from '../services/cloudinaryService'
import DogsTab from '../components/DogsTab'
import StatsTab from '../components/StatsTab'
import TodayTab from '../components/TodayTab'
import BreedAutocomplete from '../components/BreedAutocomplete'
import TimePicker from '../components/TimePicker'
import DatePicker from '../components/DatePicker'
import ImageLightbox from '../components/ImageLightbox'
import PhoneActionLink from '../components/PhoneActionLink'
import { VisitCharacteristicsForm } from '../components/VisitCharacteristics'
import {
  findOverlappingBookings,
  formatShortDate,
  getDayEffectiveStatus,
  getDayOccupancyPercent,
  getTodayDateStr,
  minutesToTime,
  timeToMinutes,
} from '../utils/slots'

const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

const CALENDAR_VIEW_STORAGE_KEY = 'salon_admin_calendar_view'
const CALENDAR_STATE_STORAGE_KEY = 'salon_admin_calendar_state'
const CALENDAR_VIEWS = [
  { id: 'month', label: 'Miesiąc' },
  { id: 'week', label: 'Tydzień' },
  { id: 'day', label: 'Dzień' },
]

function DogThumbnail({ photoUrl, photoCrop, alt, onZoom }) {
  if (!photoUrl) return null
  const label = alt || 'Zdjęcie psa'
  return (
    <button
      type="button"
      onClick={() => onZoom?.({ src: photoUrl, alt: label })}
      aria-label={`Powiększ zdjęcie: ${label}`}
      title="Kliknij, aby powiększyć"
      className="p-0 border-0 bg-transparent rounded-full cursor-pointer group shrink-0"
    >
      <img
        src={getOptimizedDogPhotoUrl(photoUrl, undefined, photoCrop)}
        alt={label}
        loading="lazy"
        className="w-[74px] h-[74px] sm:w-[92px] sm:h-[92px] rounded-full border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] group-hover:scale-[1.03] transition-transform object-cover bg-white"
      />
    </button>
  )
}

function isValidDateStr(val) {
  if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false
  const [y, m, d] = val.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

function parseMonthStr(val) {
  if (!val || !/^\d{4}-\d{2}$/.test(val)) return null
  const [y, m] = val.split('-').map(Number)
  if (!y || m < 1 || m > 12) return null
  return { year: y, monthIndex: m - 1 }
}

function formatMonthStr(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

function readStoredCalendarState() {
  try {
    const raw = window.localStorage.getItem(CALENDAR_STATE_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function addDaysToDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + deltaDays)
  const ny = dt.getFullYear()
  const nm = String(dt.getMonth() + 1).padStart(2, '0')
  const nd = String(dt.getDate()).padStart(2, '0')
  return `${ny}-${nm}-${nd}`
}

function getWeekDays(anchorDateStr) {
  const [y, m, d] = anchorDateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const dayOfWeek = (dt.getDay() + 6) % 7
  const mondayStr = addDaysToDateStr(anchorDateStr, -dayOfWeek)
  return Array.from({ length: 7 }, (_, i) => addDaysToDateStr(mondayStr, i))
}

function formatWeekRangeTitle(weekDates) {
  if (!weekDates || weekDates.length === 0) return ''
  const [sy, sm, sd] = weekDates[0].split('-').map(Number)
  const [ey, em, ed] = weekDates[weekDates.length - 1].split('-').map(Number)
  const startDt = new Date(sy, sm - 1, sd)
  const endDt = new Date(ey, em - 1, ed)

  if (sy === ey && sm === em) {
    const monthYear = endDt.toLocaleDateString('pl-PL', {
      month: 'long',
      year: 'numeric',
    })
    return `${sd} – ${ed} ${monthYear}`
  }
  if (sy === ey) {
    const startPart = startDt.toLocaleDateString('pl-PL', {
      day: 'numeric',
      month: 'short',
    })
    const endPart = endDt.toLocaleDateString('pl-PL', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    return `${startPart} – ${endPart}`
  }
  const startFull = startDt.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const endFull = endDt.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return `${startFull} – ${endFull}`
}

function formatWeekDayHeader(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const weekday = dt.toLocaleDateString('pl-PL', { weekday: 'long' })
  const dayMonth = dt.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
  })
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${dayMonth}`
}

function formatSimpleDate(dateStr) {
  if (!dateStr || !dateStr.includes('-')) return dateStr || ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const weekdayShort = dt.toLocaleDateString('pl-PL', { weekday: 'short' })
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y} (${weekdayShort})`
}

function formatDurationCompact(minutes) {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h}h`
  return `${h}h ${m}min`
}

function formatVisitsCount(count) {
  if (count === 1) return '1 wizyta'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} wizyty`
  }
  return `${count} wizyt`
}

function getBookingSizeShort(booking) {
  const srv = findServiceForBooking(booking)
  if (srv.id === 'trimming') return 'Trymowanie'
  const match = srv.badge.match(/Rozmiar\s+([A-Z]+)/)
  return match ? match[1] : srv.badge
}

function getBookingMinutesRange(booking) {
  const startStr = booking.startTime || booking.time || '09:00'
  const startMin = timeToMinutes(startStr)
  const matchedService = findServiceForBooking(booking)
  const duration =
    Number(booking.durationMinutes) || matchedService.durationMinutes || 150
  const endMin = booking.endTime
    ? timeToMinutes(booking.endTime)
    : startMin + duration
  return {
    startMin,
    endMin: Math.max(startMin, endMin),
    durationMin: Math.max(0, endMin - startMin),
    startStr,
    endStr: booking.endTime || minutesToTime(startMin + duration),
  }
}

const WEEK_GRID_HOUR_HEIGHT = 64

const WEEK_BLOCK_STYLES = {
  Telefon:
    'bg-[#c2e8fb]/55 border-[#2d374a]/15 border-l-[4px] border-l-sky-600 hover:bg-[#c2e8fb]/80 hover:border-[#2d374a]/18',
  Instagram:
    'bg-[#f9c6d7]/55 border-[#2d374a]/15 border-l-[4px] border-l-pink-500 hover:bg-[#f9c6d7]/80 hover:border-[#2d374a]/18',
  Booksy:
    'bg-[#b0ddd3]/50 border-[#2d374a]/15 border-l-[4px] border-l-teal-600 hover:bg-[#b0ddd3]/75 hover:border-[#2d374a]/18',
  Facebook:
    'bg-[#c7d2fe]/55 border-[#2d374a]/15 border-l-[4px] border-l-indigo-600 hover:bg-[#c7d2fe]/80 hover:border-[#2d374a]/18',
  Online:
    'bg-[#b0ddd3]/50 border-[#2d374a]/15 border-l-[4px] border-l-emerald-600 hover:bg-[#b0ddd3]/75 hover:border-[#2d374a]/18',
  SMS: 'bg-[#f3e206]/35 border-[#2d374a]/15 border-l-[4px] border-l-amber-500 hover:bg-[#f3e206]/60 hover:border-[#2d374a]/18',
  'Inna platforma':
    'bg-[#e6c6db]/55 border-[#2d374a]/15 border-l-[4px] border-l-rose-500 hover:bg-[#e6c6db]/80 hover:border-[#2d374a]/18',
}

function layoutDayBookingsForGrid(dayBookings = []) {
  if (dayBookings.length === 0) return []
  const items = dayBookings
    .map((booking) => ({
      booking,
      range: getBookingMinutesRange(booking),
    }))
    .sort((a, b) => a.range.startMin - b.range.startMin)

  const clusters = []
  let currentCluster = []
  let clusterEnd = -1

  items.forEach((item) => {
    if (currentCluster.length === 0 || item.range.startMin < clusterEnd) {
      currentCluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.range.endMin)
    } else {
      clusters.push(currentCluster)
      currentCluster = [item]
      clusterEnd = item.range.endMin
    }
  })
  if (currentCluster.length > 0) clusters.push(currentCluster)

  const positioned = []
  clusters.forEach((cluster) => {
    const laneEnds = []
    const assigned = cluster.map((item) => {
      let laneIdx = laneEnds.findIndex((endMin) => endMin <= item.range.startMin)
      if (laneIdx === -1) {
        laneIdx = laneEnds.length
        laneEnds.push(item.range.endMin)
      } else {
        laneEnds[laneIdx] = item.range.endMin
      }
      return { ...item, colIndex: laneIdx }
    })
    const totalCols = Math.max(1, laneEnds.length)
    assigned.forEach((item) => {
      positioned.push({ ...item, totalCols })
    })
  })

  return positioned
}

function buildSmsReminderHref(booking) {
  const phone = (booking.phone || '').replace(/\s+/g, '')
  const dateLabel = booking.date
    ? booking.date.split('-').reverse().join('.')
    : ''
  const timeLabel = booking.startTime || booking.time || ''
  const dogLabel = booking.dogName || 'pieska'
  const body = `Dzień dobry! Przypominamy o wizycie (${dogLabel}) w naszym salonie dnia ${dateLabel} o godz. ${timeLabel}. Do zobaczenia!`
  return `sms:${phone}?body=${encodeURIComponent(body)}`
}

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

const BOOKING_SOURCES = ['Telefon', 'Instagram', 'Booksy', 'Facebook']

const SOURCE_BADGE_STYLES = {
  Telefon: 'bg-[#c2e8fb] text-[#2d374a]',
  Instagram: 'bg-[#f9c6d7] text-[#2d374a]',
  Booksy: 'bg-[#b0ddd3] text-[#2d374a]',
  Facebook: 'bg-[#c7d2fe] text-[#2d374a]',
  Online: 'bg-[#b0ddd3] text-[#2d374a]',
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
  available: 'border-emerald-500/20 bg-emerald-500/[0.07] hover:bg-emerald-500/[0.13]',
  partial: 'border-amber-400/25 bg-amber-400/[0.09] hover:bg-amber-400/[0.16]',
  full: 'border-[#ed254f]/20 bg-[#ed254f]/[0.07] hover:bg-[#ed254f]/[0.13]',
  closed: 'border-[#2d374a]/10 bg-[#2d374a]/[0.03] hover:bg-[#2d374a]/[0.06]',
}

const STATUS_LABEL_PL = {
  available: 'Dostępny (zielony)',
  partial: 'Częściowo zajęty (żółty)',
  full: 'Brak miejsc (czerwony)',
  closed: 'Zamknięte (szary)',
}

function formatDurationShort(totalMinutes) {
  const mins = Number(totalMinutes) || 0
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h}g`
  return `${h}g ${m} min`
}

const SERVICE_PILL_STYLES = {
  'grooming-s': {
    short: 'S',
    active: 'bg-[#b0ddd3]',
    idle: 'bg-[#e6f6f2]/75 hover:bg-[#e6f6f2]',
  },
  'grooming-m': {
    short: 'M',
    active: 'bg-[#c2e8fb]',
    idle: 'bg-[#e7f5fe]/75 hover:bg-[#e7f5fe]',
  },
  'grooming-l': {
    short: 'L',
    active: 'bg-[#f3e206]',
    idle: 'bg-[#fef9d7]/80 hover:bg-[#fef9d7]',
  },
  'grooming-xl': {
    short: 'XL',
    active: 'bg-[#e6c6db]',
    idle: 'bg-[#f8eaf3]/75 hover:bg-[#f8eaf3]',
  },
  'grooming-xxl': {
    short: 'XXL',
    active: 'bg-[#f8b88b]',
    idle: 'bg-[#ffefe2]/80 hover:bg-[#ffefe2]',
  },
  trimming: {
    short: 'Trym.',
    desktopShort: 'Trymowanie',
    active: 'bg-[#fcd34d]',
    idle: 'bg-[#fef3c7]/80 hover:bg-[#fef3c7]',
  },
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
  const [lightboxImage, setLightboxImage] = useState(null)
  const [bookingsLoaded, setBookingsLoaded] = useState(false)
  const [dogsLoaded, setDogsLoaded] = useState(false)
  const [adminError, setAdminError] = useState('')
  const visitPhotoGalleryInputRef = useRef(null)
  const visitPhotoCameraInputRef = useRef(null)
  const visitPhotoTargetRef = useRef(null)
  const [photoMenuBookingId, setPhotoMenuBookingId] = useState(null)
  const [uploadingVisitPhotoState, setUploadingVisitPhotoState] = useState(null)

  // Nawigacja zakładek panelu admina (synchronizowana z URL, aby odświeżenie zachowywało widok)
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab =
    rawTab === 'calendar'
      ? 'calendar'
      : rawTab === 'dogs'
      ? 'dogs'
      : rawTab === 'stats'
      ? 'stats'
      : 'today'
  const selectedDogKey =
    activeTab === 'dogs' ? searchParams.get('dog') || null : null

  function navigateAdminTab(tab, dogKey = null) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      // Usuń parametry specyficzne dla innych zakładek przy przełączaniu
      next.delete('view')
      next.delete('date')
      next.delete('month')
      next.delete('q')
      next.delete('breed')
      next.delete('preset')
      next.delete('from')
      next.delete('to')
      next.delete('size')

      if (tab === 'dogs') {
        next.set('tab', 'dogs')
        if (dogKey) {
          next.set('dog', dogKey)
        } else {
          next.delete('dog')
        }
      } else if (tab === 'stats') {
        next.set('tab', 'stats')
        next.delete('dog')
      } else if (tab === 'calendar') {
        next.set('tab', 'calendar')
        next.delete('dog')
        next.set('view', calendarView)
        next.set('date', selectedDate)
        next.set('month', formatMonthStr(viewYear, viewMonth))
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

  // Kalendarz miesiąca, tygodnia, dnia i wybrany dzień (odtwarzane z URL / pamięci)
  const [calendarView, setCalendarView] = useState(() => {
    const paramView = searchParams.get('view')
    if (paramView === 'month' || paramView === 'week' || paramView === 'day') {
      return paramView
    }
    const stored = readStoredCalendarState()
    if (stored?.view === 'month' || stored?.view === 'week' || stored?.view === 'day') {
      return stored.view
    }
    try {
      const saved = window.localStorage.getItem(CALENDAR_VIEW_STORAGE_KEY)
      if (saved === 'month' || saved === 'week' || saved === 'day') {
        return saved
      }
    } catch {
      // ignore storage errors
    }
    return 'month'
  })
  const [selectedDate, setSelectedDate] = useState(() => {
    const paramDate = searchParams.get('date')
    if (isValidDateStr(paramDate)) return paramDate
    const stored = readStoredCalendarState()
    if (isValidDateStr(stored?.date)) return stored.date
    return todayStr
  })
  const [viewYear, setViewYear] = useState(() => {
    const paramMonth = parseMonthStr(searchParams.get('month'))
    if (paramMonth) return paramMonth.year
    const paramDate = searchParams.get('date')
    if (isValidDateStr(paramDate)) return Number(paramDate.split('-')[0])
    const stored = readStoredCalendarState()
    const storedMonth = parseMonthStr(stored?.month)
    if (storedMonth) return storedMonth.year
    return todayYear
  })
  const [viewMonth, setViewMonth] = useState(() => {
    const paramMonth = parseMonthStr(searchParams.get('month'))
    if (paramMonth) return paramMonth.monthIndex
    const paramDate = searchParams.get('date')
    if (isValidDateStr(paramDate)) return Number(paramDate.split('-')[1]) - 1
    const stored = readStoredCalendarState()
    const storedMonth = parseMonthStr(stored?.month)
    if (storedMonth) return storedMonth.monthIndex
    return todayMonth - 1
  })

  useEffect(() => {
    const monthStr = formatMonthStr(viewYear, viewMonth)
    try {
      window.localStorage.setItem(
        CALENDAR_STATE_STORAGE_KEY,
        JSON.stringify({ view: calendarView, date: selectedDate, month: monthStr })
      )
    } catch {
      // ignore storage errors
    }
    if (activeTab !== 'calendar') return
    if (
      searchParams.get('view') === calendarView &&
      searchParams.get('date') === selectedDate &&
      searchParams.get('month') === monthStr
    ) {
      return
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('view', calendarView)
        next.set('date', selectedDate)
        next.set('month', monthStr)
        return next
      },
      { replace: true }
    )
  }, [activeTab, calendarView, selectedDate, viewYear, viewMonth, searchParams, setSearchParams])

  const handleChangeCalendarView = (nextView) => {
    setCalendarView(nextView)
    try {
      window.localStorage.setItem(CALENDAR_VIEW_STORAGE_KEY, nextView)
    } catch {
      // ignore storage errors
    }
    const [sy, sm] = selectedDate.split('-').map(Number)
    if (sy && sm) {
      setViewYear(sy)
      setViewMonth(sm - 1)
    }
  }

  // Ustawienia dostępności wybranego dnia
  const [dayStartTime, setDayStartTime] = useState('09:00')
  const [dayEndTime, setDayEndTime] = useState('17:00')
  const [dayManualStatus, setDayManualStatus] = useState('closed')
  const [savingDay, setSavingDay] = useState(false)
  const [daySavedMsg, setDaySavedMsg] = useState('')
  const [showDaySettings, setShowDaySettings] = useState(false)
  const [showAvailabilityPanel, setShowAvailabilityPanel] = useState(false)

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
  const [formVisitNotes, setFormVisitNotes] = useState('')
  const [formActualDurationMinutes, setFormActualDurationMinutes] = useState('')
  const [expandedActualDurationBookingId, setExpandedActualDurationBookingId] =
    useState(null)
  const [showModalNotes, setShowModalNotes] = useState(false)
  const [formDogId, setFormDogId] = useState('')
  const [activeSuggestionField, setActiveSuggestionField] = useState(null)
  const [formError, setFormError] = useState('')
  const [savingBooking, setSavingBooking] = useState(false)

  const dayPanelRef = useRef(null)
  const dayStripRef = useRef(null)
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

  const weekDates = useMemo(() => getWeekDays(selectedDate), [selectedDate])
  const weekTitle = useMemo(() => formatWeekRangeTitle(weekDates), [weekDates])

  const [dayStripAnchor, setDayStripAnchor] = useState(() => selectedDate)
  const dayStripDates = useMemo(() => {
    const dates = []
    for (let offset = -30; offset <= 60; offset++) {
      dates.push(addDaysToDateStr(dayStripAnchor, offset))
    }
    return dates
  }, [dayStripAnchor])

  useEffect(() => {
    if (calendarView !== 'day') return
    if (dayStripDates.length > 0) {
      const first = dayStripDates[0]
      const last = dayStripDates[dayStripDates.length - 1]
      if (selectedDate < first || selectedDate > last) {
        setDayStripAnchor(selectedDate)
        return
      }
    }
    const container = dayStripRef.current
    if (!container) return
    const activeEl = container.querySelector(`[data-date="${selectedDate}"]`)
    if (activeEl) {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
    }
  }, [calendarView, selectedDate, dayStripDates])

  const weekTimeRange = useMemo(() => {
    let minMin = 8 * 60
    let maxMin = 18 * 60

    weekDates.forEach((dStr) => {
      const cfg = availableMap.get(dStr)
      if (cfg?.startTime) {
        minMin = Math.min(minMin, timeToMinutes(cfg.startTime))
      }
      if (cfg?.endTime) {
        maxMin = Math.max(maxMin, timeToMinutes(cfg.endTime))
      }
      const list = bookingsByDateMap.get(dStr) || []
      list.forEach((b) => {
        const r = getBookingMinutesRange(b)
        minMin = Math.min(minMin, r.startMin)
        maxMin = Math.max(maxMin, r.endMin)
      })
    })

    const startHour = Math.max(6, Math.floor(minMin / 60))
    const endHour = Math.min(22, Math.max(startHour + 1, Math.ceil(maxMin / 60)))
    const hours = []
    for (let h = startHour; h < endHour; h++) {
      hours.push(h)
    }
    return {
      startHour,
      endHour,
      startMin: startHour * 60,
      endMin: endHour * 60,
      hours,
    }
  }, [weekDates, availableMap, bookingsByDateMap])

  const selectedDayTotalMinutes = useMemo(() => {
    return selectedDayBookings.reduce(
      (sum, booking) => sum + getBookingMinutesRange(booking).durationMin,
      0
    )
  }, [selectedDayBookings])

  const selectedDayTotalPrice = useMemo(() => {
    return selectedDayBookings.reduce(
      (sum, booking) => sum + getBookingPrice(booking),
      0
    )
  }, [selectedDayBookings])

  const syncMonthToDateStr = (dateStr) => {
    const [y, m] = dateStr.split('-').map(Number)
    if (y && m) {
      setViewYear(y)
      setViewMonth(m - 1)
    }
  }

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

  const handlePrevRange = () => {
    if (calendarView === 'month') {
      handlePrevMonth()
    } else if (calendarView === 'week') {
      const nextDate = addDaysToDateStr(selectedDate, -7)
      setSelectedDate(nextDate)
      syncMonthToDateStr(nextDate)
    } else {
      const nextDate = addDaysToDateStr(selectedDate, -1)
      setSelectedDate(nextDate)
      syncMonthToDateStr(nextDate)
    }
  }

  const handleNextRange = () => {
    if (calendarView === 'month') {
      handleNextMonth()
    } else if (calendarView === 'week') {
      const nextDate = addDaysToDateStr(selectedDate, 7)
      setSelectedDate(nextDate)
      syncMonthToDateStr(nextDate)
    } else {
      const nextDate = addDaysToDateStr(selectedDate, 1)
      setSelectedDate(nextDate)
      syncMonthToDateStr(nextDate)
    }
  }

  const handleSelectDay = (dateStr) => {
    setSelectedDate(dateStr)
    syncMonthToDateStr(dateStr)
    setAdminError('')
  }

  const handleOpenDayView = (dateStr) => {
    setSelectedDate(dateStr)
    syncMonthToDateStr(dateStr)
    setAdminError('')
    handleChangeCalendarView('day')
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
  const openAddModal = (dateOverride = null, startTimeOverride = null) => {
    const targetDate = typeof dateOverride === 'string' ? dateOverride : selectedDate
    const defaultService = SERVICES[0]
    const defaultStart =
      typeof startTimeOverride === 'string' ? startTimeOverride : '10:00'
    const defaultEnd = minutesToTime(
      timeToMinutes(defaultStart) + defaultService.durationMinutes
    )
    setEditingBookingId(null)
    setFormServiceId(defaultService.id)
    setFormDate(targetDate)
    setFormStartTime(defaultStart)
    setFormEndTime(defaultEnd)
    setFormOwnerName('')
    setFormDogName('')
    setFormBreed('')
    setFormPhone('')
    setFormSource('Telefon')
    setFormNotes('')
    setFormVisitNotes('')
    setFormActualDurationMinutes('')
    setShowModalNotes(false)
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
    const matchedDog = findMatchingDog(dogs, booking)
    const display = resolveBookingDogDisplay(booking, matchedDog)
    setEditingBookingId(booking.id)
    setFormServiceId(matchedService.id)
    setFormDate(booking.date)
    setFormStartTime(start)
    setFormEndTime(end)
    setFormOwnerName(display.ownerName)
    setFormDogName(display.dogName)
    setFormBreed(display.breed)
    setFormPhone(display.phone)
    setFormSource(booking.source || 'Online')
    setFormNotes(booking.notes || '')
    setFormVisitNotes(booking.visitNotes || '')
    setFormActualDurationMinutes(
      Number(booking.actualDurationMinutes) > 0
        ? Math.round(Number(booking.actualDurationMinutes))
        : ''
    )
    setShowModalNotes(
      Boolean((booking.notes || '').trim() || (booking.visitNotes || '').trim())
    )
    setFormDogId(booking.dogId || matchedDog?.id || '')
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
      <div className="mt-1 bg-white border border-[#2d374a]/18 rounded-[12px] shadow-[0_5px_16px_rgba(45,55,74,0.16)] max-h-52 overflow-y-auto divide-y divide-[#2d374a]/15 z-30">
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
                <span className="px-1.5 py-0.5 rounded bg-[#b0ddd3] border border-[#2d374a]/35 text-[10px] font-extrabold text-[#2d374a]">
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
        lastVisitDate: booking.date || '',
      })
      await updateBookingVisitDetails(booking.id, { dogId: newDogId })
    } catch (err) {
      setAdminError(err.message || 'Nie udało się utworzyć karty psa.')
    } finally {
      setCreatingDogFromBookingId(null)
    }
  }

  useEffect(() => {
    if (!photoMenuBookingId) return
    const handleOutside = (e) => {
      if (!e.target.closest?.('[data-visit-photo-menu]')) {
        setPhotoMenuBookingId(null)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setPhotoMenuBookingId(null)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [photoMenuBookingId])

  const handleVisitPhotoFileChange = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    const targetBooking = visitPhotoTargetRef.current
    if (files.length === 0 || !targetBooking) return

    setAdminError('')
    const matchedDog = findMatchingDog(dogs, targetBooking)
    let targetDogId = matchedDog?.id || ''

    try {
      if (!targetDogId) {
        const { name, breed } = parseDogNameAndBreed(targetBooking.dogName)
        const cleanName = name || (targetBooking.dogName || '').trim()
        if (!cleanName) {
          setAdminError('Brak nazwy psa — nie można zapisać zdjęcia w galerii.')
          return
        }
        targetDogId = await createDog({
          name: cleanName,
          breed: targetBooking.breed || breed,
          sizeCategory: inferSizeFromServiceId(targetBooking.serviceId),
          ownerName: targetBooking.ownerName || '',
          phone: targetBooking.phone || '',
          generalNotes: '',
          lastVisitDate: targetBooking.date || '',
        })
        await updateBookingVisitDetails(targetBooking.id, { dogId: targetDogId })
      }

      const uploadedItems = []
      let firstError = ''
      for (let i = 0; i < files.length; i += 1) {
        setUploadingVisitPhotoState({
          bookingId: targetBooking.id,
          current: i + 1,
          total: files.length,
        })
        try {
          const secureUrl = await uploadVisitPhoto(files[i])
          uploadedItems.push({
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            url: secureUrl,
            addedAt: new Date().toISOString(),
            visitDate: targetBooking.date || '',
            bookingId: targetBooking.id || '',
          })
        } catch (err) {
          if (!firstError) {
            firstError = err?.message || 'Nie udało się wysłać części zdjęć.'
          }
        }
      }

      if (uploadedItems.length > 0) {
        await addDogGalleryPhotos(targetDogId, uploadedItems)
      }
      if (firstError) {
        setAdminError(firstError)
      }
    } catch (err) {
      setAdminError(err?.message || 'Nie udało się zapisać zdjęć z wizyty.')
    } finally {
      setUploadingVisitPhotoState(null)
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

      const parsed = parseDogNameAndBreed(formDogName)
      const cleanDogName = parsed.name || formDogName.trim()
      const cleanBreed = formBreed.trim() || parsed.breed

      if (existingDog) {
        await updateDog(existingDog.id, {
          name: cleanDogName,
          breed: cleanBreed,
          sizeCategory: existingDog.sizeCategory || inferSizeFromServiceId(service.id),
          ownerName: formOwnerName,
          phone: formPhone,
          generalNotes: existingDog.generalNotes || '',
        })
        await updateDogLastVisitDate(
          existingDog.id,
          existingDog.lastVisitDate,
          formDate
        )
        const otherBookingIds = bookings
          .filter(
            (b) =>
              b.id !== editingBookingId && doesBookingBelongToDog(b, existingDog)
          )
          .map((b) => b.id)
        if (otherBookingIds.length > 0) {
          await syncBookingsDogInfo(otherBookingIds, {
            dogId: existingDog.id,
            dogName: cleanDogName,
            breed: cleanBreed,
            ownerName: formOwnerName,
            phone: formPhone,
          })
        }
      } else {
        resolvedDogId = await createDog({
          name: cleanDogName,
          breed: cleanBreed,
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
        price: service.price,
        ownerName: formOwnerName,
        dogName: formDogName,
        breed: formBreed,
        phone: formPhone,
        source: formSource,
        notes: formNotes,
        dogId: resolvedDogId,
        visitNotes: formVisitNotes,
      }

      if (editingBookingId) {
        await updateAdminBooking(editingBookingId, {
          ...payload,
          actualDurationMinutes:
            formActualDurationMinutes === ''
              ? null
              : Number(formActualDurationMinutes),
        })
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

  const renderBookingCard = (booking) => {
    const isConfirming = confirmDeleteId === booking.id
    const isDeleting = deletingId === booking.id
    const source = booking.source || 'Online'
    const matchedDog = findMatchingDog(dogs, booking)
    const display = resolveBookingDogDisplay(booking, matchedDog)
    const calendarTags = getCalendarVisibleDogTags(matchedDog?.tags)
    const isCreatingDog = creatingDogFromBookingId === booking.id
    const bookingPrice = getBookingPrice(booking)
    const serviceLabel = getBookingServiceShortLabel(booking)
    const isPhotoMenuOpen = photoMenuBookingId === booking.id
    const isUploadingThisBooking = uploadingVisitPhotoState?.bookingId === booking.id
    const visitPhotos = (matchedDog?.gallery || []).filter((item) => {
      if (item.bookingId) return item.bookingId === booking.id
      return Boolean(booking.date && item.visitDate === booking.date)
    })

    return (
      <article
        key={booking.id}
        className="bg-[#f9f9f9] border border-[#2d374a]/18 shadow-[0_5px_16px_rgba(45,55,74,0.16)] rounded-[16px] p-4 space-y-3"
      >
        {/* Góra karty: godzina, cena, krótka etykieta usługi + miniaturka i ikona karty psa */}
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f3e206] border border-[#2d374a]/18 text-sm font-extrabold text-[#2d374a]">
                <Clock className="w-4 h-4" />
                <span>
                  {booking.startTime || booking.time}
                  {booking.endTime ? ` – ${booking.endTime}` : ''}
                </span>
              </span>

              {bookingPrice > 0 && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#d8f3dc] border border-[#2d374a]/18 text-sm font-extrabold text-[#2d374a] tabular-nums">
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

              <ActualDurationBadge
                plannedMinutes={getPlannedBookingMinutes(booking)}
                actualMinutes={booking.actualDurationMinutes}
              />
            </div>

            {/* Dane psa i kontakt */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#294156]">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold text-base">
                  <Dog className="w-4 h-4 text-[#2d374a] shrink-0" />
                  <span>
                    {display.dogName}
                    {display.breed ? ` (${display.breed})` : ''}
                  </span>
                </div>

                {calendarTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pl-6">
                    {calendarTags.map((tag) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight ${getDogTagPillStyle(tag)}`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {matchedDog?.generalNotes?.trim() && (
                  <div className="flex items-start gap-1.5 pl-6 text-xs sm:text-sm font-medium text-[#294156]">
                    <StickyNote className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2d374a]" />
                    <span className="whitespace-pre-line break-words">
                      {matchedDog.generalNotes.trim()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-bold text-base self-start">
                {display.ownerName && (
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#2d374a] shrink-0" />
                    <span>{display.ownerName}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#2d374a] shrink-0" />
                  <PhoneActionLink
                    phone={display.phone}
                    ownerName={display.ownerName}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 shrink-0">
            <DogThumbnail
              photoUrl={matchedDog?.photoUrl}
              photoCrop={matchedDog?.photoCrop}
              alt={display.dogName || matchedDog?.name}
              onZoom={setLightboxImage}
            />

            {matchedDog ? (
              <button
                type="button"
                onClick={() => {
                  navigateAdminTab('dogs', `dog:${matchedDog.id}`)
                }}
                title={`Karta psa: ${matchedDog.name}`}
                aria-label={`Karta psa: ${matchedDog.name}`}
                className="w-9 h-9 rounded-full bg-[#e6f6f2] hover:bg-[#b0ddd3] border border-[#2d374a]/18 hover:border-[#2d374a]/35 flex items-center justify-center text-[#2d374a] cursor-pointer transition-colors shrink-0"
              >
                <BookOpen className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isCreatingDog}
                onClick={() => handleCreateDogFromBooking(booking)}
                title={
                  isCreatingDog ? 'Tworzenie karty psa...' : 'Utwórz kartę psa'
                }
                aria-label={
                  isCreatingDog ? 'Tworzenie karty psa...' : 'Utwórz kartę psa'
                }
                className="w-9 h-9 rounded-full bg-[#fef9d7] hover:bg-[#f3e206] border border-[#2d374a]/18 hover:border-[#2d374a]/35 flex items-center justify-center text-[#2d374a] cursor-pointer transition-colors shrink-0 disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Notatka */}
        {booking.notes && (
          <div className="flex items-start gap-2 text-sm font-medium text-[#294156] bg-[#c2e8fb]/45 border border-[#2d374a]/20 rounded-[10px] px-3 py-2">
            <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
            <span>{booking.notes}</span>
          </div>
        )}

        {/* Notatka z wizyty (dzienniczek) */}
        {booking.visitNotes && (
          <div className="flex items-start gap-2 text-sm font-medium text-[#294156] bg-[#f3e206]/25 border border-[#2d374a]/20 rounded-[10px] px-3 py-2">
            <FileText className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
            <span>
              <strong className="font-bold">Notatka z wizyty:</strong>{' '}
              {booking.visitNotes}
            </span>
          </div>
        )}

        {/* Zdjęcia dodane z tej wizyty */}
        {visitPhotos.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {visitPhotos.map((item, idx) => (
              <button
                key={item.id || item.url || idx}
                type="button"
                onClick={() =>
                  setLightboxImage({
                    images: visitPhotos.map((vp, vIdx) => ({
                      src: vp.url,
                      alt: `${booking.dogName || matchedDog?.name || 'Pies'} — wizyta ${
                        booking.date
                          ? booking.date.split('-').reverse().join('.')
                          : vIdx + 1
                      }`,
                    })),
                    initialIndex: idx,
                  })
                }
                title="Powiększ zdjęcie z wizyty"
                aria-label={`Powiększ zdjęcie z wizyty ${idx + 1}`}
                className="w-11 h-11 rounded-[10px] overflow-hidden border border-[#2d374a]/20 shadow-[0_2px_6px_rgba(45,55,74,0.12)] hover:scale-105 transition-transform cursor-pointer p-0 bg-white shrink-0"
              >
                <img
                  src={getOptimizedDogPhotoUrl(
                    item.url,
                    'c_fill,w_120,h_120,q_auto,f_auto'
                  )}
                  alt={`Zdjęcie z wizyty ${idx + 1}`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        {/* Kompaktowa sekcja: Realny czas pielęgnacji (rozwijana z paska akcji) */}
        {expandedActualDurationBookingId === booking.id && (
          <ActualDurationControl
            mode="inline"
            idPrefix={`day-${booking.id}`}
            bookingDate={booking.date}
            startTime={booking.startTime || booking.time}
            plannedMinutes={getPlannedBookingMinutes(booking)}
            actualMinutes={booking.actualDurationMinutes}
            onSave={(val) =>
              updateBookingVisitDetails(booking.id, {
                actualDurationMinutes: val,
              })
            }
          />
        )}

        {/* Dół karty: drugorzędne źródło zapisu + kompaktowe akcje */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2d374a]/10">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#294156]/70">
            <span className="text-[#294156]/55 font-medium">Źródło:</span>
            <span className="px-2 py-0.5 rounded-full bg-[#2d374a]/5 border border-[#2d374a]/15 text-[#294156]">
              {source}
            </span>
          </span>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {isConfirming ? (
              <>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => handleDeleteBooking(booking.id)}
                  className="px-3 py-1.5 min-h-[36px] rounded-[8px] bg-[#ed254f] text-white border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] font-bold text-xs cursor-pointer"
                >
                  {isDeleting ? 'Usuwanie...' : 'Potwierdź'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-2.5 py-1.5 min-h-[36px] rounded-[8px] bg-white border border-[#2d374a]/15 hover:border-[#2d374a]/35 font-bold text-xs text-[#2d374a] cursor-pointer"
                >
                  Anuluj
                </button>
              </>
            ) : (
              <>
                <div data-visit-photo-menu className="relative inline-block">
                  <button
                    type="button"
                    disabled={Boolean(uploadingVisitPhotoState)}
                    onClick={() =>
                      setPhotoMenuBookingId((prev) =>
                        prev === booking.id ? null : booking.id
                      )
                    }
                    aria-expanded={isPhotoMenuOpen}
                    aria-label="Dodaj zdjęcie z wizyty do galerii psa"
                    title="Dodaj zdjęcie z wizyty do galerii psa"
                    className={`h-9 rounded-[10px] border flex items-center justify-center text-[#2d374a] cursor-pointer transition-colors disabled:opacity-60 ${
                      isUploadingThisBooking
                        ? 'px-2.5 gap-1.5 bg-[#c2e8fb] border-[#2d374a]/35 text-xs font-extrabold'
                        : isPhotoMenuOpen
                          ? 'w-9 bg-[#c2e8fb] border-[#2d374a]/35'
                          : 'w-9 bg-white hover:bg-[#c2e8fb] border-[#2d374a]/15 hover:border-[#2d374a]/35'
                    }`}
                  >
                    {isUploadingThisBooking ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>
                          Wysyłanie {uploadingVisitPhotoState.current}/
                          {uploadingVisitPhotoState.total}...
                        </span>
                      </>
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </button>

                  {isPhotoMenuOpen && !uploadingVisitPhotoState && (
                    <div
                      role="menu"
                      className="absolute right-0 bottom-full mb-2 z-30 min-w-[180px] bg-white border border-[#2d374a]/18 rounded-[14px] shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-1.5 flex flex-col gap-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          visitPhotoTargetRef.current = booking
                          setPhotoMenuBookingId(null)
                          visitPhotoGalleryInputRef.current?.click()
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#c2e8fb] text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                      >
                        <ImagePlus className="w-4 h-4 shrink-0" />
                        <span>Z galerii (wiele)</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          visitPhotoTargetRef.current = booking
                          setPhotoMenuBookingId(null)
                          visitPhotoCameraInputRef.current?.click()
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#f3e206] text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Zrób zdjęcie</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedActualDurationBookingId((prev) =>
                      prev === booking.id ? null : booking.id
                    )
                  }
                  aria-expanded={expandedActualDurationBookingId === booking.id}
                  title="Wpisz realny czas pielęgnacji"
                  className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-[10px] border text-xs font-extrabold cursor-pointer transition-colors ${
                    expandedActualDurationBookingId === booking.id
                      ? 'bg-[#c2e8fb] border-[#2d374a]/35 text-[#2d374a]'
                      : 'bg-white hover:bg-[#c2e8fb]/55 border-[#2d374a]/15 hover:border-[#2d374a]/35 text-[#2d374a]'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Realny czas</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(booking)}
                  title="Edytuj wizytę"
                  aria-label="Edytuj wizytę"
                  className="w-9 h-9 rounded-[10px] bg-white hover:bg-[#c2e8fb] border border-[#2d374a]/15 hover:border-[#2d374a]/35 flex items-center justify-center text-[#2d374a] cursor-pointer transition-colors"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(booking.id)}
                  title="Usuń wizytę"
                  aria-label="Usuń wizytę"
                  className="w-9 h-9 rounded-[10px] bg-white hover:bg-[#fee2e2] hover:text-[#b91c1c] border border-[#2d374a]/15 hover:border-[#ed254f] flex items-center justify-center text-[#2d374a]/75 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </article>
    )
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
          <div className="w-14 h-14 rounded-full bg-[#e6c6db] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] flex items-center justify-center mb-4">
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
              <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 rounded-[12px] px-4 py-2.5 text-sm font-bold flex items-center gap-2">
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
      {adminError && (
        <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 shadow-[0_5px_16px_rgba(45,55,74,0.16)] rounded-[16px] p-4 flex items-center justify-between gap-3 font-semibold">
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

      {activeTab === 'today' ? (
        <TodayTab
          bookings={bookings}
          dogs={dogs}
          onOpenDogCard={handleSelectDogKey}
          onZoomImage={setLightboxImage}
        />
      ) : activeTab === 'dogs' ? (
        <DogsTab
          dogs={dogs}
          bookings={bookings}
          selectedDogKey={selectedDogKey}
          onSelectDogKey={handleSelectDogKey}
        />
      ) : activeTab === 'stats' ? (
        <StatsTab
          dogs={dogs}
          bookings={bookings}
          onSelectDogKey={handleSelectDogKey}
        />
      ) : (
        <>
          {/* Jeden wspólny prostokąt: nawigacja widoków/dat + kalendarz */}
          <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
            {/* Pasek przełącznika widoków + nawigacja dat */}
            <div className="p-3.5 sm:p-5 pb-3.5 sm:pb-4 bg-[#c2e8fb]/60 border-b border-[#2d374a]/15 space-y-3">
              <div
                role="tablist"
                aria-label="Widok kalendarza"
                className="grid grid-cols-3 gap-1.5 bg-white/65 p-1 rounded-[13px] border border-[#2d374a]/10"
              >
                {CALENDAR_VIEWS.map((view) => {
                  const isActive = calendarView === view.id
                  return (
                    <button
                      key={view.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleChangeCalendarView(view.id)}
                      className={`min-h-[38px] sm:min-h-[40px] px-2 py-1.5 rounded-[10px] font-bold text-xs sm:text-sm cursor-pointer transition-all ${
                        isActive
                          ? 'bg-[#f3e206] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                          : 'border border-transparent text-[#294156] hover:bg-white/80'
                      }`}
                    >
                      {view.label}
                    </button>
                  )
                })}
              </div>

              {calendarView === 'day' ? (
                <div
                  ref={dayStripRef}
                  className="flex items-stretch gap-2 overflow-x-auto p-1.5 bg-white/75 rounded-[16px] border border-[#2d374a]/10 scroll-smooth"
                >
                  {dayStripDates.map((dateStr) => {
                    const isSelected = dateStr === selectedDate
                    const isToday = dateStr === todayStr
                    const dayConfig = availableMap.get(dateStr)
                    const dayBookings = bookingsByDateMap.get(dateStr) || []
                    const { dayNum, weekday, monthShort } =
                      formatShortDate(dateStr)
                    const { status } = getDayEffectiveStatus({
                      dateStr,
                      dayConfig,
                      dayBookings,
                      serviceDurationMinutes: 150,
                      todayStr,
                      ignorePast: true,
                    })

                    return (
                      <button
                        key={dateStr}
                        type="button"
                        data-date={dateStr}
                        onClick={() => handleSelectDay(dateStr)}
                        className={`relative min-w-[64px] sm:min-w-[70px] py-2 px-2 rounded-[14px] flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer transition-all select-none ${
                          isSelected
                            ? 'bg-[#c2e8fb] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] -translate-y-0.5'
                            : `border ${STATUS_BORDER_STYLES[status]} hover:border-[#2d374a]/18`
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-extrabold uppercase text-[#294156]">
                            {weekday}
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full ${STATUS_DOT_STYLES[status]}`}
                          />
                        </div>

                        <span className="font-title text-2xl sm:text-[26px] leading-none text-[#2d374a]">
                          {dayNum}
                        </span>

                        <span className="text-[11px] font-bold uppercase text-[#294156] leading-none">
                          {monthShort}
                        </span>

                        {dayBookings.length > 0 && (
                          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2d374a]/85 text-white text-[9px] font-bold flex items-center justify-center">
                            {dayBookings.length}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handlePrevRange}
                    aria-label={
                      calendarView === 'month'
                        ? 'Poprzedni miesiąc'
                        : 'Poprzedni tydzień'
                    }
                    className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full bg-[#e6c6db] hover:bg-[#dfbad2] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] flex items-center justify-center cursor-pointer transition-all active:translate-y-0.5"
                  >
                    <ChevronLeft className="w-5 h-5 text-[#2d374a]" />
                  </button>

                  <div className="text-center min-w-0 flex-1 px-1">
                    <h2 className="font-title text-lg sm:text-2xl text-[#2d374a] capitalize leading-tight">
                      {calendarView === 'month' ? monthTitle : weekTitle}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextRange}
                    aria-label={
                      calendarView === 'month'
                        ? 'Następny miesiąc'
                        : 'Następny tydzień'
                    }
                    className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full bg-[#e6c6db] hover:bg-[#dfbad2] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] flex items-center justify-center cursor-pointer transition-all active:translate-y-0.5"
                  >
                    <ChevronRight className="w-5 h-5 text-[#2d374a]" />
                  </button>
                </div>
              )}
            </div>

            {calendarView === 'month' && (
              <div className="p-3.5 sm:p-6 pt-3.5 sm:pt-5 space-y-4">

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

              const occupancyPct = getDayOccupancyPercent(dayConfig, dayBookings)
              const barWidthPct =
                status === 'partial'
                  ? occupancyPct > 0
                    ? Math.min(90, Math.max(22, occupancyPct))
                    : 50
                  : 100

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => handleSelectDay(cell.dateStr)}
                  className={`relative min-h-[54px] sm:min-h-[66px] rounded-[14px] flex flex-col items-center justify-between pt-2 pb-1.5 px-1.5 sm:pt-2.5 sm:pb-2 sm:px-2 cursor-pointer transition-all select-none ${
                    isSelected
                      ? 'bg-[#c2e8fb]/90 border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] -translate-y-0.5'
                      : `border ${STATUS_BORDER_STYLES[status]} hover:border-[#2d374a]/18`
                  }`}
                >
                  <div className="flex-1 flex flex-col items-center justify-center">
                    <span className="font-title text-base sm:text-xl leading-none text-[#2d374a]">
                      {cell.day}
                    </span>
                    {isToday && (
                      <span className="mt-0.5 text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wide text-[#294156]/75 leading-none">
                        Dziś
                      </span>
                    )}
                  </div>

                  {/* Pasek stanu zajętości w dolnej części kafelka */}
                  <div
                    title={
                      status === 'partial'
                        ? `${STATUS_LABEL_PL[status]} · Zajętość: ${occupancyPct}%`
                        : STATUS_LABEL_PL[status]
                    }
                    className="w-[82%] h-1.5 rounded-full bg-[#2d374a]/10 overflow-hidden shrink-0"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${STATUS_DOT_STYLES[status]}`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>

                  {/* Licznik wpisanych wizyt */}
                  {bookedCount > 0 && (
                    <span
                      title={`Wizyty: ${bookedCount}`}
                      className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#2d374a]/85 text-white text-[10px] font-bold flex items-center justify-center"
                    >
                      {bookedCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Minimalistyczny pasek dostępności dnia dla klientów (domyślnie zwinięty) */}
        <div className="bg-[#f9f9f9]/80 border border-[#2d374a]/12 rounded-[16px] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAvailabilityPanel((v) => !v)}
              aria-expanded={showAvailabilityPanel}
              className="flex items-center gap-2 text-xs font-bold text-[#2d374a] cursor-pointer hover:opacity-80 transition-opacity"
              title={
                showAvailabilityPanel
                  ? 'Zwiń ustawienia dostępności'
                  : 'Rozwiń ustawienia dostępności'
              }
            >
              <span
                className={`w-2.5 h-2.5 rounded-full border border-[#2d374a]/35 shrink-0 ${
                  STATUS_DOT_STYLES[selectedDayEffective.status]
                }`}
              />
              <span>
                {selectedDate.split('-').reverse().slice(0, 2).join('.')} ·{' '}
                <span className="underline decoration-[#2d374a]/30">
                  {STATUS_LABEL_PL[selectedDayEffective.status].split(' (')[0]}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#294156]/70 transition-transform duration-200 ${
                  showAvailabilityPanel ? 'rotate-180' : ''
                }`}
              />
              {daySavedMsg && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                  <Check className="w-3 h-3" />
                  <span>Zapisano</span>
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!showAvailabilityPanel) {
                  setShowAvailabilityPanel(true)
                  setShowDaySettings(true)
                } else {
                  setShowDaySettings((v) => !v)
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all cursor-pointer ${
                showAvailabilityPanel && showDaySettings
                  ? 'bg-[#c2e8fb] border-[#2d374a]/35 text-[#2d374a]'
                  : 'bg-white border-[#2d374a]/15 text-[#294156] hover:border-[#2d374a]/35'
              }`}
              title="Zmień godziny pracy tego dnia"
            >
              <Clock className="w-3 h-3" />
              <span>
                {dayStartTime}–{dayEndTime}
              </span>
            </button>
          </div>

          {showAvailabilityPanel && (
            <>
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
                      className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-[12px] border transition-all cursor-pointer select-none ${
                        active
                          ? 'bg-white border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                          : 'border-transparent hover:bg-white/70'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-transform ${
                          opt.dotClass
                        } ${
                          active
                            ? 'border-[#2d374a]/35 scale-105'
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
                    <TimePicker
                      id="day-start-time"
                      value={dayStartTime}
                      onChange={setDayStartTime}
                      compact
                    />
                  </div>
                  <div className="flex-1 min-w-[100px]">
                    <label
                      htmlFor="day-end-time"
                      className="block font-bold text-[11px] text-[#2d374a] mb-0.5"
                    >
                      Do:
                    </label>
                    <TimePicker
                      id="day-end-time"
                      value={dayEndTime}
                      onChange={setDayEndTime}
                      compact
                      align="right"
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
            </>
          )}
        </div>
      </div>
          )}

          {calendarView === 'week' && (
            <>
              <div className="px-3 sm:px-4 py-2 bg-[#f9f9f9] border-b border-[#2d374a]/15 flex items-center justify-center gap-2 text-xs font-semibold text-[#294156]">
                <button
                  type="button"
                  onClick={() => openAddModal(selectedDate)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f3e206] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] font-extrabold text-[#2d374a] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Dodaj wizytę</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[820px] lg:min-w-full">
                  {/* Nagłówek dni tygodnia (Pn–Nd) */}
                  <div className="flex border-b border-[#2d374a]/15 bg-[#f9f9f9]/70">
                    <div className="w-14 sm:w-16 shrink-0 sticky left-0 z-30 bg-[#f9f9f9] border-r border-[#2d374a]/15 flex items-center justify-center text-[11px] font-extrabold text-[#294156]/80 uppercase">
                      Godz.
                    </div>

                    <div className="flex-1 grid grid-cols-7 divide-x divide-[#2d374a]/10">
                      {weekDates.map((dayDateStr) => {
                        const dayConfig = availableMap.get(dayDateStr)
                        const dayBookings = bookingsByDateMap.get(dayDateStr) || []
                        const isToday = dayDateStr === todayStr
                        const isSelected = dayDateStr === selectedDate
                        const [, mStr, dStr] = dayDateStr.split('-')
                        const [y, m, d] = dayDateStr.split('-').map(Number)
                        const shortWeekday = new Date(y, m - 1, d).toLocaleDateString(
                          'pl-PL',
                          { weekday: 'short' }
                        )

                        const { status } = getDayEffectiveStatus({
                          dateStr: dayDateStr,
                          dayConfig,
                          dayBookings,
                          serviceDurationMinutes: 150,
                          todayStr,
                          ignorePast: true,
                        })

                        return (
                          <button
                            key={dayDateStr}
                            type="button"
                            onClick={() => handleOpenDayView(dayDateStr)}
                            className={`px-2 py-2.5 text-left cursor-pointer transition-colors flex flex-col gap-1 ${
                              isToday
                                ? 'bg-[#c2e8fb]/65'
                                : isSelected
                                ? 'bg-[#f3e206]/20'
                                : 'bg-transparent hover:bg-[#c2e8fb]/35'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold uppercase text-[#294156]">
                                {shortWeekday} {dStr}.{mStr}
                              </span>
                              <span
                                title={STATUS_LABEL_PL[status]}
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT_STYLES[status]}`}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-[#2d374a]">
                                {dayBookings.length > 0
                                  ? formatVisitsCount(dayBookings.length)
                                  : 'Brak wizyt'}
                              </span>
                              {isToday && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#2d374a] text-white text-[9px] font-extrabold uppercase">
                                  Dziś
                                </span>
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Siatka godzinowa */}
                  <div
                    className="flex relative"
                    style={{
                      height: `${
                        weekTimeRange.hours.length * WEEK_GRID_HOUR_HEIGHT
                      }px`,
                    }}
                  >
                    {/* Lewa oś godzin (sticky) */}
                    <div className="w-14 sm:w-16 shrink-0 sticky left-0 z-20 bg-white border-r border-[#2d374a]/15">
                      {weekTimeRange.hours.map((hour) => (
                        <div
                          key={hour}
                          className="border-b border-[#2d374a]/10 pr-2 pt-1 text-right text-xs font-extrabold text-[#294156]/80"
                          style={{ height: `${WEEK_GRID_HOUR_HEIGHT}px` }}
                        >
                          {String(hour).padStart(2, '0')}:00
                        </div>
                      ))}
                    </div>

                    {/* 7 kolumn dni */}
                    <div className="flex-1 grid grid-cols-7 divide-x divide-[#2d374a]/10 relative">
                      {weekDates.map((dayDateStr) => {
                        const dayConfig = availableMap.get(dayDateStr)
                        const dayBookings = bookingsByDateMap.get(dayDateStr) || []
                        const positionedBookings =
                          layoutDayBookingsForGrid(dayBookings)

                        const { status } = getDayEffectiveStatus({
                          dateStr: dayDateStr,
                          dayConfig,
                          dayBookings,
                          serviceDurationMinutes: 150,
                          todayStr,
                          ignorePast: true,
                        })

                        const isClosed = status === 'closed'
                        const workStartMin = timeToMinutes(
                          dayConfig?.startTime || '09:00'
                        )
                        const workEndMin = timeToMinutes(
                          dayConfig?.endTime || '17:00'
                        )
                        const totalRangeMin =
                          weekTimeRange.endMin - weekTimeRange.startMin

                        return (
                          <div
                            key={dayDateStr}
                            className={`relative ${
                              isClosed ? 'bg-gray-100/75' : 'bg-white'
                            }`}
                          >
                            {/* Zaciemnienie poza godzinami pracy */}
                            {!isClosed && workStartMin > weekTimeRange.startMin && (
                              <div
                                className="absolute inset-x-0 top-0 bg-gray-100/65 pointer-events-none"
                                style={{
                                  height: `${
                                    ((Math.min(workStartMin, weekTimeRange.endMin) -
                                      weekTimeRange.startMin) /
                                      totalRangeMin) *
                                    100
                                  }%`,
                                }}
                              />
                            )}
                            {!isClosed && workEndMin < weekTimeRange.endMin && (
                              <div
                                className="absolute inset-x-0 bottom-0 bg-gray-100/65 pointer-events-none"
                                style={{
                                  height: `${
                                    ((weekTimeRange.endMin -
                                      Math.max(workEndMin, weekTimeRange.startMin)) /
                                      totalRangeMin) *
                                    100
                                  }%`,
                                }}
                              />
                            )}

                            {/* Linie godzinowe + kliknięcie w pusty slot (co 30 min) */}
                            {weekTimeRange.hours.map((hour) => {
                              const hourStr = String(hour).padStart(2, '0')
                              const halfSlots = [`${hourStr}:00`, `${hourStr}:30`]
                              return (
                                <div
                                  key={hour}
                                  className="w-full border-b border-[#2d374a]/10 flex flex-col"
                                  style={{ height: `${WEEK_GRID_HOUR_HEIGHT}px` }}
                                >
                                  {halfSlots.map((slotTimeStr, halfIdx) => (
                                    <button
                                      key={slotTimeStr}
                                      type="button"
                                      onClick={() => openAddModal(dayDateStr, slotTimeStr)}
                                      title={`Dodaj wizytę ${dayDateStr} o ${slotTimeStr}`}
                                      aria-label={`Dodaj wizytę ${dayDateStr} o ${slotTimeStr}`}
                                      className={`w-full flex-1 block hover:bg-[#f3e206]/18 cursor-pointer relative transition-colors group ${
                                        halfIdx === 0
                                          ? 'border-b border-dashed border-[#2d374a]/[0.08]'
                                          : ''
                                      }`}
                                    >
                                      <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute left-1.5 top-0.5 text-[10px] font-extrabold text-[#2d374a]/70 pointer-events-none">
                                        {slotTimeStr}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )
                            })}

                            {/* Bloki wizyt */}
                            {positionedBookings.map(
                              ({ booking, range, colIndex, totalCols }) => {
                                const clampedStart = Math.max(
                                  range.startMin,
                                  weekTimeRange.startMin
                                )
                                const clampedEnd = Math.min(
                                  range.endMin,
                                  weekTimeRange.endMin
                                )
                                const topPx =
                                  ((clampedStart - weekTimeRange.startMin) / 60) *
                                  WEEK_GRID_HOUR_HEIGHT
                                const heightPx = Math.max(
                                  36,
                                  ((clampedEnd - clampedStart) / 60) *
                                    WEEK_GRID_HOUR_HEIGHT
                                )
                                const source = booking.source || 'Online'
                                const blockStyle =
                                  WEEK_BLOCK_STYLES[source] ||
                                  WEEK_BLOCK_STYLES.Telefon
                                const matchedDog = findMatchingDog(dogs, booking)
                                const display = resolveBookingDogDisplay(
                                  booking,
                                  matchedDog
                                )
                                const sizeShort = getBookingSizeShort(booking)
                                const dogMeta = [display.breed, sizeShort]
                                  .filter(Boolean)
                                  .join(' / ')
                                const calendarTags = getCalendarVisibleDogTags(
                                  matchedDog?.tags
                                )

                                return (
                                  <button
                                    key={booking.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      openEditModal(booking)
                                    }}
                                    style={{
                                      top: `${topPx + 1}px`,
                                      height: `${heightPx - 2}px`,
                                      left: `calc(${(colIndex / totalCols) * 100}% + 2px)`,
                                      width: `calc(${100 / totalCols}% - 4px)`,
                                    }}
                                    className={`absolute z-10 rounded-[12px] border text-left px-2 py-1.5 overflow-hidden cursor-pointer transition-all flex flex-col justify-start ${blockStyle}`}
                                  >
                                    <div className="text-[11px] font-extrabold text-[#2d374a] leading-tight truncate">
                                      {range.startStr} – {range.endStr}
                                    </div>
                                    <div className="text-xs font-extrabold text-[#2d374a] leading-snug truncate mt-0.5">
                                      {display.dogName}
                                    </div>
                                    {calendarTags.length > 0 && (
                                      <div className="flex flex-wrap gap-0.5 mt-0.5">
                                        {calendarTags.map((tag) => (
                                          <span
                                            key={tag}
                                            className={`inline-flex items-center px-1.5 py-[1px] rounded-full text-[9px] font-bold leading-tight truncate max-w-full ${getDogTagPillStyle(tag)}`}
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {dogMeta && (
                                      <div className="text-[11px] font-semibold text-[#294156] leading-tight truncate">
                                        {dogMeta}
                                      </div>
                                    )}
                                    {display.ownerName && heightPx >= 72 && (
                                      <div className="text-[11px] font-semibold text-[#294156]/90 leading-tight truncate mt-0.5">
                                        {display.ownerName}
                                      </div>
                                    )}
                                  </button>
                                )
                              }
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {calendarView === 'day' && (
            <div className="p-4 sm:p-6 space-y-5">
              {/* Góra widoku Dzień: data, suma cen, status, godziny pracy i + Dodaj wizytę */}
              <div className="space-y-4 pb-4 border-b border-[#2d374a]/15">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-0.5">
                      <h2 className="font-title text-xl sm:text-2xl text-[#2d374a] leading-tight">
                        {formatSimpleDate(selectedDate)}
                      </h2>
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#b0ddd3]/70 border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
                        title="Suma cen umówionych wizyt tego dnia"
                      >
                        Suma: {formatPrice(selectedDayTotalPrice)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAvailabilityPanel((v) => !v)}
                        aria-expanded={showAvailabilityPanel}
                        title={
                          showAvailabilityPanel
                            ? 'Zwiń ustawienia dostępności'
                            : 'Rozwiń ustawienia dostępności'
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold transition-all cursor-pointer ${
                          showAvailabilityPanel
                            ? 'bg-[#c2e8fb] border-[#2d374a]/35 text-[#2d374a]'
                            : 'bg-[#f9f9f9]/80 border-[#2d374a]/20 text-[#2d374a] hover:border-[#2d374a]/35'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            STATUS_DOT_STYLES[selectedDayEffective.status]
                          }`}
                        />
                        <span>
                          {STATUS_LABEL_PL[selectedDayEffective.status]}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#294156]/70 transition-transform duration-200 ${
                            showAvailabilityPanel ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!showAvailabilityPanel) {
                            setShowAvailabilityPanel(true)
                            setShowDaySettings(true)
                          } else {
                            setShowDaySettings((v) => !v)
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-bold transition-all cursor-pointer ${
                          showAvailabilityPanel && showDaySettings
                            ? 'bg-[#c2e8fb] border-[#2d374a]/35 text-[#2d374a]'
                            : 'bg-white border-[#2d374a]/20 text-[#294156] hover:border-[#2d374a]/35'
                        }`}
                        title="Zmień godziny pracy tego dnia"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {dayStartTime} – {dayEndTime}
                        </span>
                      </button>

                      {daySavedMsg && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <Check className="w-3 h-3" />
                          <span>Zapisano</span>
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-extrabold text-[#2d374a]">
                      Liczba wizyt: {selectedDayBookings.length}
                      {selectedDayBookings.length > 0 && (
                        <> • Łącznie ok. {formatDurationCompact(selectedDayTotalMinutes)}</>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAddModal(selectedDate)}
                    aria-label="Dodaj wizytę"
                    title="Dodaj wizytę"
                    className="w-11 h-11 shrink-0 rounded-full bg-[#f3e206] hover:bg-[#ffe838] text-[#2d374a] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] flex items-center justify-center cursor-pointer transition-all active:translate-y-0.5"
                  >
                    <Plus className="w-6 h-6 stroke-[2.75]" />
                  </button>
                </div>

                {/* Szybki wybór statusu dnia + rozwijane godziny pracy (domyślnie zwinięty) */}
                {showAvailabilityPanel && (
                  <div className="bg-[#f9f9f9]/80 border border-[#2d374a]/12 rounded-[16px] p-3 space-y-2.5">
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
                            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-[12px] border transition-all cursor-pointer select-none ${
                              active
                                ? 'bg-white border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                                : 'border-transparent hover:bg-white/70'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-transform ${
                                opt.dotClass
                              } ${
                                active
                                  ? 'border-[#2d374a]/35 scale-105'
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

                    {showDaySettings && (
                      <div className="pt-2 border-t border-[#2d374a]/15 flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-[100px]">
                          <label
                            htmlFor="day-view-start-time"
                            className="block font-bold text-[11px] text-[#2d374a] mb-0.5"
                          >
                            Od:
                          </label>
                          <TimePicker
                            id="day-view-start-time"
                            value={dayStartTime}
                            onChange={setDayStartTime}
                            compact
                          />
                        </div>
                        <div className="flex-1 min-w-[100px]">
                          <label
                            htmlFor="day-view-end-time"
                            className="block font-bold text-[11px] text-[#2d374a] mb-0.5"
                          >
                            Do:
                          </label>
                          <TimePicker
                            id="day-view-end-time"
                            value={dayEndTime}
                            onChange={setDayEndTime}
                            compact
                            align="right"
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
                )}
              </div>

              {/* Chronologiczna lista wizyt z lukami czasowymi */}
              {selectedDayBookings.length === 0 ? (
                <div className="bg-[#c2e8fb]/30 border border-[#2d374a]/20 rounded-[16px] p-5 text-center space-y-3">
                  <p className="font-semibold text-[#294156]">
                    Brak wpisanych wizyt na ten dzień.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddModal(selectedDate)}
                    className="btn-secondary !py-2 !px-4 !text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Dodaj pierwszą wizytę</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedDayBookings.map((booking, index) => {
                    const range = getBookingMinutesRange(booking)

                    let gapElement = null
                    if (index > 0) {
                      const prevRange = getBookingMinutesRange(
                        selectedDayBookings[index - 1]
                      )
                      const gapMinutes = range.startMin - prevRange.endMin
                      if (gapMinutes > 0) {
                        const gapStartStr = minutesToTime(prevRange.endMin)
                        const gapEndStr = minutesToTime(range.startMin)
                        gapElement = (
                          <div
                            key={`gap-${booking.id}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] border border-dashed border-[#2d374a]/20 bg-[#b0ddd3]/15 text-xs font-bold text-[#294156]"
                          >
                            <span className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#2d374a]" />
                              <span>
                                Wolne: {formatDurationCompact(gapMinutes)} ({gapStartStr}–
                                {gapEndStr})
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => openAddModal(selectedDate, gapStartStr)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#2d374a]/35 text-[11px] font-extrabold text-[#2d374a] hover:bg-[#f3e206] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Dopisz</span>
                            </button>
                          </div>
                        )
                      }
                    }

                    return (
                      <div key={booking.id} className="space-y-3">
                        {gapElement}
                        {renderBookingCard(booking)}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
          </section>

          {/* Sekcja 2: Szczegółowy widok wybranego dnia */}
          {calendarView === 'month' && (
      <section
        ref={dayPanelRef}
        className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden"
      >
        {/* Nagłówek dnia + przycisk Dodaj wizytę */}
        <div className="flex items-start justify-between gap-3 p-4 sm:px-6 sm:py-5 bg-[#e6c6db]/55 border-b border-[#2d374a]/15">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 pt-1">
            <h2 className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-tight">
              {formatSimpleDate(selectedDate)}
            </h2>
            <span
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#b0ddd3]/90 border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
              title="Suma cen umówionych wizyt tego dnia"
            >
              Suma: {formatPrice(selectedDayTotalPrice)}
            </span>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            aria-label="Dodaj wizytę"
            title="Dodaj wizytę"
            className="w-11 h-11 shrink-0 rounded-full bg-[#f3e206] hover:bg-[#ffe838] text-[#2d374a] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] flex items-center justify-center cursor-pointer transition-all active:translate-y-0.5"
          >
            <Plus className="w-6 h-6 stroke-[2.75]" />
          </button>
        </div>

        {/* Chronologiczna lista wizyt wybranego dnia */}
        <div className="p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-title text-xl text-[#2d374a] flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              <span>Wizyty tego dnia ({selectedDayBookings.length})</span>
            </h3>
          </div>

          {selectedDayBookings.length === 0 ? (
            <div className="bg-[#c2e8fb]/45 border border-[#2d374a]/18 rounded-[16px] p-5 text-center space-y-3">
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
              {selectedDayBookings.map(renderBookingCard)}
            </div>
          )}
        </div>
      </section>
          )}
        </>
      )}

      {/* Stała dolna nawigacja na telefonach (mobile-first) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#2d374a]/15 px-2 py-2 shadow-[0_-4px_0_rgba(45,55,74,0.12)]">
        <div className="max-w-lg mx-auto grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => navigateAdminTab('today')}
            className={`min-h-[46px] px-1.5 rounded-[12px] border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'today'
                ? 'bg-[#e6c6db] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/15 text-[#294156]'
            }`}
          >
            <Sun className="w-4 h-4 shrink-0" />
            <span className="truncate">Dziś</span>
          </button>

          <button
            type="button"
            onClick={() => navigateAdminTab('calendar')}
            className={`min-h-[46px] px-1.5 rounded-[12px] border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-[#c2e8fb] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/15 text-[#294156]'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span className="truncate">Kalendarz</span>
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
            className={`min-h-[46px] px-1.5 rounded-[12px] border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'dogs'
                ? 'bg-[#f3e206] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/15 text-[#294156]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">Karty psów</span>
          </button>

          <button
            type="button"
            onClick={() => navigateAdminTab('stats')}
            className={`min-h-[46px] px-1.5 rounded-[12px] border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-[#b0ddd3] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                : 'bg-[#f9f9f9] border-[#2d374a]/15 text-[#294156]'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="truncate">Statystyki</span>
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
          <form
            onSubmit={handleSaveBooking}
            className="bg-white w-full sm:max-w-xl rounded-t-[24px] sm:rounded-[24px] border border-[#2d374a]/18 shadow-[0_-4px_14px_rgba(45,55,74,0.14)] sm:shadow-[0_8px_24px_rgba(45,55,74,0.18)] max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Nagłówek modala */}
            <div className="px-5 py-3.5 border-b border-[#2d374a]/10 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="booking-modal-title"
                className="font-title text-xl sm:text-2xl text-[#2d374a] m-0"
              >
                {editingBookingId ? 'Edytuj wizytę' : 'Nowa wizyta'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Zamknij"
                className="w-9 h-9 rounded-full bg-[#f9f9f9] border border-[#2d374a]/15 hover:border-[#2d374a]/35 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4 text-[#2d374a]" />
              </button>
            </div>

            {/* Treść formularza */}
            <div className="overflow-y-auto px-5 py-4 space-y-4">
              {/* Sekcja 1: Usługa i termin */}
              <section>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#294156]/60 mb-2">
                  Usługa i termin
                </div>

                <div className="grid grid-cols-6 gap-1.5 mb-3">
                  {SERVICES.map((srv) => {
                    const active = formServiceId === srv.id
                    const style = SERVICE_PILL_STYLES[srv.id] || {
                      short: getServiceShortLabel(srv),
                      active: 'bg-[#c2e8fb]',
                      idle: 'bg-[#f9f9f9] hover:bg-[#e6c6db]/25',
                    }
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        title={`${srv.name} (${srv.price} zł+)`}
                        aria-label={`${srv.name} (${srv.durationMinutes} min, ${srv.price} zł+)`}
                        onClick={() => handleFormServiceChange(srv.id)}
                        className={`min-h-[54px] px-1 py-1.5 rounded-[10px] text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-0.5 ${
                          active
                            ? `${style.active} border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)]`
                            : `${style.idle} border border-[#2d374a]/20 hover:border-[#2d374a]/50`
                        }`}
                      >
                        <span className="font-extrabold text-xs sm:text-sm text-[#2d374a] leading-none">
                          {style.desktopShort ? (
                            <>
                              <span className="sm:hidden">{style.short}</span>
                              <span className="hidden sm:inline text-[11px]">
                                {style.desktopShort}
                              </span>
                            </>
                          ) : (
                            style.short
                          )}
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-semibold text-[#294156]/80 leading-none tracking-tight sm:tracking-normal whitespace-nowrap">
                          {formatDurationShort(srv.durationMinutes)}
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-extrabold text-[#2d374a] leading-none whitespace-nowrap">
                          {srv.price} zł
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 sm:gap-2">
                  <div>
                    <label
                      htmlFor="booking-date"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      Data
                    </label>
                    <DatePicker
                      id="booking-date"
                      value={formDate}
                      onChange={setFormDate}
                      compact
                      className="!min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !px-2 sm:!px-3 !text-xs sm:!text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="booking-start"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      <span className="sm:hidden">Od</span>
                      <span className="hidden sm:inline">Od godziny</span>
                    </label>
                    <TimePicker
                      id="booking-start"
                      value={formStartTime}
                      onChange={handleFormStartTimeChange}
                      compact
                      className="!min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !px-2 sm:!px-3 !text-xs sm:!text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="booking-end"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      <span className="sm:hidden">Do</span>
                      <span className="hidden sm:inline">Do godziny</span>
                    </label>
                    <TimePicker
                      id="booking-end"
                      value={formEndTime}
                      onChange={setFormEndTime}
                      align="right"
                      compact
                      className="!min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !px-2 sm:!px-3 !text-xs sm:!text-sm"
                    />
                  </div>
                </div>

                {/* Ostrzeżenie o kolizji (pozwala zapisać) */}
                {overlappingBookings.length > 0 && (
                  <div className="mt-2.5 bg-[#f3e206]/35 border border-[#2d374a]/15 rounded-[10px] px-3 py-2 flex items-start gap-2 text-xs font-semibold text-[#2d374a]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#ed254f]" />
                    <div className="min-w-0">
                      <span className="font-bold">Nachodzi na inną wizytę: </span>
                      {overlappingBookings.map((b, idx) => (
                        <span key={b.id}>
                          {idx > 0 ? ', ' : ''}
                          {b.startTime || b.time}–{b.endTime} ({b.dogName})
                        </span>
                      ))}
                      <span className="text-[#294156]/80"> — możesz zapisać mimo to.</span>
                    </div>
                  </div>
                )}

                {editingBookingId && (
                  <div className="mt-2.5">
                    <ActualDurationControl
                      mode="form"
                      idPrefix="modal-actual-duration"
                      bookingDate={formDate}
                      startTime={formStartTime}
                      plannedMinutes={Math.max(
                        1,
                        timeToMinutes(formEndTime) - timeToMinutes(formStartTime) ||
                          150
                      )}
                      value={formActualDurationMinutes}
                      onChange={setFormActualDurationMinutes}
                    />
                  </div>
                )}
              </section>

              {/* Sekcja 2: Pies i klient */}
              <section className="pt-3 border-t border-[#2d374a]/10">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#294156]/60 mb-2">
                  Pies i klient
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <label
                      htmlFor="booking-dog"
                      className="block font-bold text-xs text-[#294156] mb-1"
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
                      className="input-brutal !min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !text-sm !px-3 !py-1.5 !shadow-none focus:!shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
                    />
                    {renderDogSuggestions('dog', 'Podpowiedzi z kart psów')}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-breed"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      Rasa psa
                    </label>
                    <BreedAutocomplete
                      id="booking-breed"
                      value={formBreed}
                      onChange={setFormBreed}
                      placeholder="np. Pudel Miniaturowy"
                      className="!min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !text-sm !px-3 !py-1.5 !shadow-none focus:!shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
                    />
                  </div>

                  <div className="relative">
                    <label
                      htmlFor="booking-phone"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      Numer telefonu *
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
                      className="input-brutal !min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !text-sm !px-3 !py-1.5 !shadow-none focus:!shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
                    />
                    {renderDogSuggestions('phone', 'Pasujące karty psów')}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-owner"
                      className="block font-bold text-xs text-[#294156] mb-1"
                    >
                      Właściciel{' '}
                      <span className="font-normal text-[11px] text-[#294156]/65">
                        (opcjonalnie)
                      </span>
                    </label>
                    <input
                      id="booking-owner"
                      type="text"
                      placeholder="np. Anna Kowalska"
                      value={formOwnerName}
                      onChange={(e) => setFormOwnerName(e.target.value)}
                      className="input-brutal !min-h-[40px] !border !border-[#2d374a]/15 focus:!border-[#2d374a]/35 !bg-[#f9f9f9] focus:!bg-white !rounded-[10px] !text-sm !px-3 !py-1.5 !shadow-none focus:!shadow-[0_3px_8px_rgba(45,55,74,0.15)]"
                    />
                  </div>
                </div>

                {/* Automatyczne sprawdzanie karty psa */}
                {formDogName.trim().length >= 2 && formPhone.trim().length >= 5 && (
                  <div className="mt-2.5">
                    {matchedModalDog ? (
                      <div className="bg-[#b0ddd3]/45 border border-emerald-700/25 rounded-[10px] px-3 py-1.5 text-xs font-bold text-[#2d374a] flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                        <span>
                          Połączono z kartą psa: {matchedModalDog.name}
                          {matchedModalDog.breed ? ` (${matchedModalDog.breed})` : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-[#f3e206]/25 border border-[#2d374a]/20 rounded-[10px] px-3 py-1.5 text-xs font-semibold text-[#2d374a] flex items-center gap-2">
                        <Dog className="w-3.5 h-3.5 shrink-0 text-[#2d374a]" />
                        <span>
                          Nowa karta psa zostanie utworzona automatycznie po zapisie
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Sekcja 3: Źródło i notatki */}
              <section className="pt-3 border-t border-[#2d374a]/10 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#294156]/60 shrink-0">
                    Źródło zapisu
                  </span>
                  <div className="flex-1 bg-[#f9f9f9] p-1 rounded-[10px] border border-[#2d374a]/15 grid grid-cols-4 gap-1">
                    {BOOKING_SOURCES.map((src) => {
                      const active = formSource === src
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setFormSource(src)}
                          className={`min-h-[34px] px-1.5 py-1 rounded-[7px] font-bold text-xs cursor-pointer transition-all truncate ${
                            active
                              ? `${SOURCE_BADGE_STYLES[src]} border border-[#2d374a]/35 shadow-[0_2px_5px_rgba(45,55,74,0.14)]`
                              : 'text-[#294156]/70 hover:text-[#2d374a] hover:bg-white/70'
                          }`}
                        >
                          {src}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {!showModalNotes ? (
                  <button
                    type="button"
                    onClick={() => setShowModalNotes(true)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] border border-dashed border-[#2d374a]/15 bg-[#f9f9f9]/60 hover:bg-[#f9f9f9] hover:border-[#2d374a]/45 text-xs font-bold text-[#294156]/75 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <StickyNote className="w-3.5 h-3.5 opacity-70" />
                      <span>Dodaj notatkę wewnętrzną lub z wizyty</span>
                    </span>
                    <Plus className="w-3.5 h-3.5 opacity-70" />
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#294156]/60">
                        Notatki
                      </span>
                      {!(formNotes || '').trim() && !(formVisitNotes || '').trim() && (
                        <button
                          type="button"
                          onClick={() => setShowModalNotes(false)}
                          className="text-[11px] font-bold text-[#294156]/60 hover:text-[#2d374a] cursor-pointer"
                        >
                          Ukryj
                        </button>
                      )}
                    </div>

                    <div className="bg-[#f9f9f9]/80 border border-[#2d374a]/20 rounded-[12px] p-2.5 space-y-1.5">
                      <label
                        htmlFor="booking-notes"
                        className="block text-xs font-extrabold text-[#294156]"
                      >
                        Notatka wewnętrzna
                      </label>
                      <textarea
                        id="booking-notes"
                        rows={2}
                        placeholder="np. strzyżenie na krótko, wrażliwe łapy"
                        value={formNotes}
                        onChange={(e) => setFormNotes(e.target.value)}
                        className="w-full rounded-[8px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-2.5 py-1.5 text-sm bg-white text-[#2d374a] resize-y min-h-[60px]"
                      />
                    </div>

                    <VisitCharacteristicsForm
                      idPrefix="modal-visit"
                      visitNotes={formVisitNotes}
                      onNotesChange={setFormVisitNotes}
                      showSaveButton={false}
                    />
                  </div>
                )}
              </section>

              {formError && (
                <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 rounded-[10px] px-3.5 py-2 text-xs sm:text-sm font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            {/* Stopka z przyciskami */}
            <div className="px-5 py-3 border-t border-[#2d374a]/10 bg-[#f9f9f9]/70 grid grid-cols-2 sm:flex sm:justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-secondary w-full sm:w-auto !min-h-[42px] !py-2 !px-4 sm:!px-6 !text-sm sm:!text-base whitespace-nowrap"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingBooking}
                className="btn w-full sm:w-auto !min-h-[42px] !py-2 !px-4 sm:!px-7 !text-sm sm:!text-base whitespace-nowrap"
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
      )}

      <input
        ref={visitPhotoGalleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleVisitPhotoFileChange}
        className="hidden"
      />
      <input
        ref={visitPhotoCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleVisitPhotoFileChange}
        className="hidden"
      />

      {lightboxImage && (
        <ImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          images={lightboxImage.images}
          initialIndex={lightboxImage.initialIndex}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  )
}
