import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crop,
  Dog,
  Edit3,
  Filter,
  ImagePlus,
  Images,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  DOG_SIZES,
  addDogGalleryPhotos,
  createDog,
  deleteDog,
  doesBookingBelongToDog,
  inferSizeFromServiceId,
  normalizePhone,
  parseDogNameAndBreed,
  removeDogGalleryPhoto,
  updateDog,
  updateDogGeneralNotes,
  updateDogGroomingRecipe,
  updateDogPhotoCrop,
  updateDogPhotoUrl,
  updateDogTags,
} from '../services/dogService'
import {
  ALL_PREDEFINED_TAGS,
  DOG_TAG_GROUPS,
  EMPTY_GROOMING_RECIPE,
  getDogTagPillStyle,
  hasAnyGroomingRecipeValue,
  normalizeGroomingRecipe,
} from '../constants/dogTags'
import {
  getOptimizedDogPhotoUrl,
  uploadDogPhoto,
  uploadVisitPhoto,
} from '../services/cloudinaryService'
import {
  removeBookingPhoto,
  syncBookingsDogInfo,
  updateBookingVisitDetails,
} from '../services/bookingService'
import { formatShortDate, getTodayDateStr, timeToMinutes } from '../utils/slots'
import { formatPrice, getBookingPrice } from '../constants/services'
import { VisitCharacteristicsForm } from './VisitCharacteristics'
import ActualDurationControl, {
  ActualDurationBadge,
  formatActualDurationHm,
  getPlannedBookingMinutes,
} from './ActualDurationControl'
import BreedAutocomplete from './BreedAutocomplete'
import ImageLightbox from './ImageLightbox'
import PhotoCropModal from './PhotoCropModal'
import PhoneActionLink from './PhoneActionLink'
import { normalizeBreedText } from '../data/dogBreeds'

function getEffectiveBookingPrice(booking) {
  const actual = Number(booking?.actualPrice)
  if (Number.isFinite(actual) && actual > 0) {
    return actual
  }
  return getBookingPrice(booking)
}

function getSuggestedPriceForDogBooking(booking, dogBookings = []) {
  const bookingTime = booking?.startTime || booking?.time || ''
  const earlierWithActual = dogBookings.find((b) => {
    if (b.id === booking.id) return false
    if (!(Number(b.actualPrice) > 0)) return false
    if (b.date !== booking.date) return b.date < booking.date
    const bTime = b.startTime || b.time || ''
    return bTime < bookingTime
  })
  if (earlierWithActual) {
    return Number(earlierWithActual.actualPrice)
  }
  return getBookingPrice(booking)
}

function formatVisitCount(count) {
  if (count === 1) return '1 wizyta'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} wizyty`
  }
  return `${count} wizyt`
}

const DOG_SIZE_STYLES = {
  S: {
    badge: 'bg-[#b0ddd3]',
  },
  M: {
    badge: 'bg-[#c2e8fb]',
  },
  L: {
    badge: 'bg-[#f3e206]',
  },
  XL: {
    badge: 'bg-[#e6c6db]',
  },
  XXL: {
    badge: 'bg-[#f8b88b]',
  },
}

const DEFAULT_DOG_SIZE_STYLE = {
  badge: 'bg-[#f3e206]',
}

function getDogSizeStyle(sizeCategory) {
  return (
    DOG_SIZE_STYLES[(sizeCategory || '').toUpperCase()] ||
    DEFAULT_DOG_SIZE_STYLE
  )
}

export default function DogsTab({
  dogs,
  bookings,
  selectedDogKey,
  onSelectDogKey,
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '')
  const [selectedBreed, setSelectedBreed] = useState(() => searchParams.get('breed') || '')
  const [selectedTag, setSelectedTag] = useState(() => searchParams.get('tag') || '')
  const [selectedSize, setSelectedSize] = useState(() => {
    const raw = (searchParams.get('size') || '').toUpperCase()
    return DOG_SIZES.includes(raw) ? raw : ''
  })

  useEffect(() => {
    const currentQ = searchParams.get('q') || ''
    const currentBreed = searchParams.get('breed') || ''
    const currentTag = searchParams.get('tag') || ''
    const currentSize = (searchParams.get('size') || '').toUpperCase()
    if (
      currentQ === searchQuery &&
      currentBreed === selectedBreed &&
      currentTag === selectedTag &&
      currentSize === selectedSize
    ) {
      return
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (searchQuery) {
          next.set('q', searchQuery)
        } else {
          next.delete('q')
        }
        if (selectedBreed) {
          next.set('breed', selectedBreed)
        } else {
          next.delete('breed')
        }
        if (selectedTag) {
          next.set('tag', selectedTag)
        } else {
          next.delete('tag')
        }
        if (selectedSize) {
          next.set('size', selectedSize)
        } else {
          next.delete('size')
        }
        return next
      },
      { replace: true }
    )
  }, [searchQuery, selectedBreed, selectedTag, selectedSize, searchParams, setSearchParams])

  // Modal tworzenia / edycji karty psa
  const [dogModalOpen, setDogModalOpen] = useState(false)
  const [editingDogId, setEditingDogId] = useState(null)
  const [formName, setFormName] = useState('')
  const [formBreed, setFormBreed] = useState('')
  const [formSize, setFormSize] = useState('M')
  const [formOwnerName, setFormOwnerName] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formGeneralNotes, setFormGeneralNotes] = useState('')
  const [dogFormError, setDogFormError] = useState('')
  const [savingDog, setSavingDog] = useState(false)
  const [linkingBookingsForVirtual, setLinkingBookingsForVirtual] = useState([])

  // Edycja ogólnych notatek w widoku szczegółowym
  const [generalNotesDraft, setGeneralNotesDraft] = useState('')
  const [editingGeneralNotes, setEditingGeneralNotes] = useState(false)
  const [savingGeneralNotes, setSavingGeneralNotes] = useState(false)
  const [generalNotesSavedMsg, setGeneralNotesSavedMsg] = useState('')

  // Karta techniczna: tagi + receptura strzyżenia
  const [tagsModalOpen, setTagsModalOpen] = useState(false)
  const [customTagInput, setCustomTagInput] = useState('')
  const [savingTags, setSavingTags] = useState(false)
  const [editingGroomingRecipe, setEditingGroomingRecipe] = useState(false)
  const [groomingRecipeDraft, setGroomingRecipeDraft] = useState(EMPTY_GROOMING_RECIPE)
  const [savingGroomingRecipe, setSavingGroomingRecipe] = useState(false)

  // Lokalny stan notatek z wizyt i zapisów na żywo
  const [visitNotesDrafts, setVisitNotesDrafts] = useState({})
  const [expandedVisitsById, setExpandedVisitsById] = useState({})
  const [savingNoteByBooking, setSavingNoteByBooking] = useState({})
  const [savedNoteMsgByBooking, setSavedNoteMsgByBooking] = useState({})
  const [creatingQuickKey, setCreatingQuickKey] = useState(null)
  const [confirmDeleteDogId, setConfirmDeleteDogId] = useState(null)
  const [deletingDogId, setDeletingDogId] = useState(null)
  const [tabError, setTabError] = useState('')

  // Zdjęcie profilowe psa (Cloudinary)
  const photoGalleryInputRef = useRef(null)
  const photoCameraInputRef = useRef(null)
  const photoMenuRef = useRef(null)
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [deletingPhoto, setDeletingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [lightboxImage, setLightboxImage] = useState(null)
  const [cropModalData, setCropModalData] = useState(null)

  const galleryInputRef = useRef(null)
  const galleryCameraInputRef = useRef(null)
  const galleryMenuRef = useRef(null)
  const [galleryMenuOpen, setGalleryMenuOpen] = useState(false)
  const [uploadingGalleryProgress, setUploadingGalleryProgress] = useState(null)
  const [deletingGalleryId, setDeletingGalleryId] = useState('')
  const [settingMainGalleryId, setSettingMainGalleryId] = useState('')
  const [galleryError, setGalleryError] = useState('')

  // Buduj połączoną listę kart: zapisane w `dogs` + wykryte z `bookings` bez karty
  const combinedDogEntries = useMemo(() => {
    const entries = dogs.map((dog) => {
      const matchedBookings = bookings
        .filter((b) => doesBookingBelongToDog(b, dog))
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date)
          const aTime = a.startTime || a.time || ''
          const bTime = b.startTime || b.time || ''
          return bTime.localeCompare(aTime)
        })

      return {
        key: `dog:${dog.id}`,
        isSaved: true,
        dog,
        name: dog.name || '',
        breed: dog.breed || '',
        sizeCategory: dog.sizeCategory || '',
        ownerName: dog.ownerName || '',
        phone: dog.phone || '',
        generalNotes: dog.generalNotes || '',
        tags: Array.isArray(dog.tags) ? dog.tags : [],
        groomingRecipe: normalizeGroomingRecipe(dog.groomingRecipe),
        photoUrl: dog.photoUrl || '',
        photoCrop: dog.photoCrop || null,
        gallery: Array.isArray(dog.gallery) ? dog.gallery : [],
        bookings: matchedBookings,
        lastVisitDate: matchedBookings[0]?.date || null,
        visitCount: matchedBookings.length,
        totalPrice: matchedBookings.reduce(
          (sum, b) => sum + getEffectiveBookingPrice(b),
          0
        ),
      }
    })

    // Znajdź wizyty, które nie pasują do żadnej zapisanej karty psa
    const unmatchedByKey = new Map()
    bookings.forEach((b) => {
      const matchesSaved = dogs.some((d) => doesBookingBelongToDog(b, d))
      if (matchesSaved) return

      const { name, breed: parsedBreed } = parseDogNameAndBreed(b.dogName)
      const breed = (b.breed || '').trim() || parsedBreed
      const normPhone = normalizePhone(b.phone)
      const virtualKey = `virtual:${normPhone}::${name.toLowerCase()}`

      if (!unmatchedByKey.has(virtualKey)) {
        unmatchedByKey.set(virtualKey, {
          key: virtualKey,
          isSaved: false,
          dog: null,
          name: name || b.dogName || 'Pies',
          breed,
          sizeCategory: inferSizeFromServiceId(b.serviceId),
          ownerName: b.ownerName || '',
          phone: b.phone || '',
          generalNotes: '',
          tags: [],
          groomingRecipe: EMPTY_GROOMING_RECIPE,
          photoUrl: '',
          photoCrop: null,
          gallery: [],
          bookings: [],
        })
      }
      const group = unmatchedByKey.get(virtualKey)
      if (!group.breed && breed) group.breed = breed
      if (!group.ownerName && b.ownerName) group.ownerName = b.ownerName
      group.bookings.push(b)
    })

    const virtualEntries = Array.from(unmatchedByKey.values()).map((entry) => {
      entry.bookings.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date)
        const aTime = a.startTime || a.time || ''
        const bTime = b.startTime || b.time || ''
        return bTime.localeCompare(aTime)
      })
      return {
        ...entry,
        lastVisitDate: entry.bookings[0]?.date || null,
        visitCount: entry.bookings.length,
        totalPrice: entry.bookings.reduce(
          (sum, b) => sum + getEffectiveBookingPrice(b),
          0
        ),
      }
    })

    return [...entries, ...virtualEntries].sort((a, b) => {
      const nameCmp = (a.name || '')
        .trim()
        .localeCompare((b.name || '').trim(), 'pl', {
          sensitivity: 'base',
        })
      if (nameCmp !== 0) return nameCmp
      if (a.isSaved !== b.isSaved) return a.isSaved ? -1 : 1
      return 0
    })
  }, [dogs, bookings])

  const selectedEntry = useMemo(
    () => combinedDogEntries.find((e) => e.key === selectedDogKey) || null,
    [combinedDogEntries, selectedDogKey]
  )

  useEffect(() => {
    setExpandedVisitsById({})
    setConfirmDeleteDogId(null)
    setPhotoError('')
    setPhotoMenuOpen(false)
    setGalleryError('')
    setGalleryMenuOpen(false)
    setEditingGeneralNotes(false)
    setTagsModalOpen(false)
    setCustomTagInput('')
    setEditingGroomingRecipe(false)
    if (selectedEntry?.key) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
  }, [selectedEntry?.key])

  useEffect(() => {
    if (!photoMenuOpen && !galleryMenuOpen) return
    const handlePointerDown = (e) => {
      if (photoMenuOpen && photoMenuRef.current && !photoMenuRef.current.contains(e.target)) {
        setPhotoMenuOpen(false)
      }
      if (galleryMenuOpen && galleryMenuRef.current && !galleryMenuRef.current.contains(e.target)) {
        setGalleryMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPhotoMenuOpen(false)
        setGalleryMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [photoMenuOpen, galleryMenuOpen])

  useEffect(() => {
    if (selectedEntry) {
      setGeneralNotesDraft(selectedEntry.generalNotes || '')
      setGeneralNotesSavedMsg('')
      setGroomingRecipeDraft(normalizeGroomingRecipe(selectedEntry.groomingRecipe))
      const drafts = {}
      selectedEntry.bookings.forEach((b) => {
        drafts[b.id] = b.visitNotes || b.visitNote || ''
      })
      setVisitNotesDrafts(drafts)
    }
  }, [selectedEntry?.key, selectedEntry?.generalNotes, selectedEntry?.groomingRecipe])

  // Rasy występujące faktycznie w kartach psów (z liczbą psów)
  const availableBreeds = useMemo(() => {
    const map = new Map()
    combinedDogEntries.forEach((entry) => {
      const rawBreed = (entry.breed || '').trim()
      if (!rawBreed) return
      const norm = normalizeBreedText(rawBreed)
      if (!norm) return
      if (!map.has(norm)) {
        map.set(norm, { norm, label: rawBreed, count: 0 })
      }
      map.get(norm).count += 1
    })
    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.label.localeCompare(b.label, 'pl', { sensitivity: 'base' })
    })
  }, [combinedDogEntries])

  // Tagi występujące faktycznie na kartach psów (z liczbą psów)
  const availableTags = useMemo(() => {
    const map = new Map()
    combinedDogEntries.forEach((entry) => {
      ;(entry.tags || []).forEach((tag) => {
        const clean = typeof tag === 'string' ? tag.trim() : ''
        if (!clean) return
        const key = clean.toLowerCase()
        if (!map.has(key)) {
          map.set(key, { key, label: clean, count: 0 })
        }
        map.get(key).count += 1
      })
    })
    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.label.localeCompare(b.label, 'pl', { sensitivity: 'base' })
    })
  }, [combinedDogEntries])

  // Liczba psów dla każdego rozmiaru
  const sizeCounts = useMemo(() => {
    const counts = {}
    DOG_SIZES.forEach((sz) => {
      counts[sz] = 0
    })
    combinedDogEntries.forEach((entry) => {
      const sz = (entry.sizeCategory || '').toUpperCase()
      if (counts[sz] !== undefined) {
        counts[sz] += 1
      }
    })
    return counts
  }, [combinedDogEntries])

  // Filtrowanie wyszukiwarką tekstową + filtrem rozmiaru + filtrem rasy + filtrem tagu
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const qNorm = normalizeBreedText(searchQuery)
    const qDigits = normalizePhone(q)

    return combinedDogEntries.filter((entry) => {
      if (selectedSize && (entry.sizeCategory || '').toUpperCase() !== selectedSize) {
        return false
      }
      if (selectedBreed && normalizeBreedText(entry.breed) !== selectedBreed) {
        return false
      }
      if (
        selectedTag &&
        !(entry.tags || []).some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false
      }
      if (!q) return true

      const nameMatch = normalizeBreedText(entry.name).includes(qNorm)
      const breedMatch = normalizeBreedText(entry.breed).includes(qNorm)
      const ownerMatch = normalizeBreedText(entry.ownerName).includes(qNorm)
      const phoneMatch =
        entry.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && normalizePhone(entry.phone).includes(qDigits))
      return nameMatch || breedMatch || ownerMatch || phoneMatch
    })
  }, [combinedDogEntries, searchQuery, selectedSize, selectedBreed, selectedTag])

  const openNewDogModal = (prefill = null) => {
    setEditingDogId(null)
    setFormName(prefill?.name || '')
    setFormBreed(prefill?.breed || '')
    setFormSize(prefill?.sizeCategory || 'M')
    setFormOwnerName(prefill?.ownerName || '')
    setFormPhone(prefill?.phone || '')
    setFormGeneralNotes(prefill?.generalNotes || '')
    setLinkingBookingsForVirtual(prefill?.bookings || [])
    setDogFormError('')
    setDogModalOpen(true)
  }

  const openEditDogModal = (entry) => {
    if (!entry.isSaved) {
      openNewDogModal(entry)
      return
    }
    setEditingDogId(entry.dog.id)
    setFormName(entry.name)
    setFormBreed(entry.breed)
    setFormSize(entry.sizeCategory || 'M')
    setFormOwnerName(entry.ownerName)
    setFormPhone(entry.phone)
    setFormGeneralNotes(entry.generalNotes)
    setLinkingBookingsForVirtual([])
    setDogFormError('')
    setDogModalOpen(true)
  }

  const handleSaveDogModal = async (e) => {
    e.preventDefault()
    setDogFormError('')

    if (formName.trim().length < 2) {
      setDogFormError('Wpisz imię psa (min. 2 znaki).')
      return
    }
    if (formPhone.trim().length < 5) {
      setDogFormError('Wpisz numer telefonu właściciela.')
      return
    }

    setSavingDog(true)
    try {
      if (editingDogId) {
        const previousDog = dogs.find((d) => d.id === editingDogId) || {
          id: editingDogId,
          name: formName,
          phone: formPhone,
        }
        await updateDog(editingDogId, {
          name: formName,
          breed: formBreed,
          sizeCategory: formSize,
          ownerName: formOwnerName,
          phone: formPhone,
          generalNotes: formGeneralNotes,
        })
        const matchingBookingIds = bookings
          .filter((b) => doesBookingBelongToDog(b, previousDog))
          .map((b) => b.id)
        if (matchingBookingIds.length > 0) {
          await syncBookingsDogInfo(matchingBookingIds, {
            dogId: editingDogId,
            dogName: formName,
            breed: formBreed,
            ownerName: formOwnerName,
            phone: formPhone,
          })
        }
      } else {
        const newId = await createDog({
          name: formName,
          breed: formBreed,
          sizeCategory: formSize,
          ownerName: formOwnerName,
          phone: formPhone,
          generalNotes: formGeneralNotes,
        })
        if (linkingBookingsForVirtual.length > 0) {
          await Promise.all(
            linkingBookingsForVirtual.map((b) =>
              updateBookingVisitDetails(b.id, { dogId: newId })
            )
          )
        }
        onSelectDogKey(`dog:${newId}`)
      }
      setDogModalOpen(false)
    } catch (err) {
      setDogFormError(err.message || 'Nie udało się zapisać karty psa.')
    } finally {
      setSavingDog(false)
    }
  }

  const handleQuickCreateCard = async (entry, e) => {
    if (e) e.stopPropagation()
    setTabError('')
    setCreatingQuickKey(entry.key)
    try {
      const newId = await createDog({
        name: entry.name,
        breed: entry.breed,
        sizeCategory: entry.sizeCategory || 'M',
        ownerName: entry.ownerName,
        phone: entry.phone,
        generalNotes: '',
      })
      if (entry.bookings?.length > 0) {
        await Promise.all(
          entry.bookings.map((b) =>
            updateBookingVisitDetails(b.id, { dogId: newId })
          )
        )
      }
      if (selectedDogKey === entry.key) {
        onSelectDogKey(`dog:${newId}`)
      }
    } catch (err) {
      setTabError(err.message || 'Nie udało się utworzyć karty psa.')
    } finally {
      setCreatingQuickKey(null)
    }
  }

  const handleSaveGeneralNotes = async () => {
    if (!selectedEntry?.isSaved) return
    setTabError('')
    setSavingGeneralNotes(true)
    setGeneralNotesSavedMsg('')
    try {
      await updateDogGeneralNotes(selectedEntry.dog.id, generalNotesDraft)
      setEditingGeneralNotes(false)
      setGeneralNotesSavedMsg('Zapisano notatki')
      setTimeout(() => setGeneralNotesSavedMsg(''), 2500)
    } catch (err) {
      setTabError(err.message || 'Nie udało się zapisać notatek o psie.')
    } finally {
      setSavingGeneralNotes(false)
    }
  }

  const handleToggleDogTag = async (tag) => {
    if (!selectedEntry?.isSaved || savingTags) return
    const clean = (tag || '').trim()
    if (!clean) return
    setTabError('')
    setSavingTags(true)
    try {
      const currentTags = selectedEntry.tags || []
      const exists = currentTags.some((t) => t.toLowerCase() === clean.toLowerCase())
      const nextTags = exists
        ? currentTags.filter((t) => t.toLowerCase() !== clean.toLowerCase())
        : [...currentTags, clean]
      await updateDogTags(selectedEntry.dog.id, nextTags)
    } catch (err) {
      setTabError(err.message || 'Nie udało się zaktualizować tagów.')
    } finally {
      setSavingTags(false)
    }
  }

  const handleAddCustomTag = async (e) => {
    e.preventDefault()
    if (!selectedEntry?.isSaved || savingTags) return
    const clean = customTagInput.trim()
    if (!clean) return
    setTabError('')
    setSavingTags(true)
    try {
      const currentTags = selectedEntry.tags || []
      const exists = currentTags.some((t) => t.toLowerCase() === clean.toLowerCase())
      if (!exists) {
        await updateDogTags(selectedEntry.dog.id, [...currentTags, clean])
      }
      setCustomTagInput('')
    } catch (err) {
      setTabError(err.message || 'Nie udało się dodać własnego tagu.')
    } finally {
      setSavingTags(false)
    }
  }

  const handleSaveGroomingRecipe = async (e) => {
    if (e) e.preventDefault()
    if (!selectedEntry?.isSaved) return
    setTabError('')
    setSavingGroomingRecipe(true)
    try {
      await updateDogGroomingRecipe(selectedEntry.dog.id, groomingRecipeDraft)
      setEditingGroomingRecipe(false)
    } catch (err) {
      setTabError(err.message || 'Nie udało się zapisać receptury strzyżenia.')
    } finally {
      setSavingGroomingRecipe(false)
    }
  }

  const handleDeleteDog = async (dogId, e) => {
    if (e) e.stopPropagation()
    if (!dogId) return
    setTabError('')
    setDeletingDogId(dogId)
    try {
      await deleteDog(dogId)
      setConfirmDeleteDogId(null)
      if (selectedDogKey === `dog:${dogId}`) {
        onSelectDogKey(null)
      }
    } catch (err) {
      setTabError(err.message || 'Nie udało się usunąć karty psa.')
    } finally {
      setDeletingDogId(null)
    }
  }

  const handleSaveVisitNote = async (booking) => {
    setTabError('')
    setSavingNoteByBooking((prev) => ({ ...prev, [booking.id]: true }))
    try {
      const noteValue =
        visitNotesDrafts[booking.id] !== undefined
          ? visitNotesDrafts[booking.id]
          : booking.visitNotes || ''
      await updateBookingVisitDetails(booking.id, { visitNotes: noteValue })
      setSavedNoteMsgByBooking((prev) => ({ ...prev, [booking.id]: 'Zapisano!' }))
      setTimeout(() => {
        setSavedNoteMsgByBooking((prev) => ({ ...prev, [booking.id]: '' }))
      }, 2500)
    } catch (err) {
      setTabError(err.message || 'Nie udało się zapisać notatki z wizyty.')
    } finally {
      setSavingNoteByBooking((prev) => ({ ...prev, [booking.id]: false }))
    }
  }

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !selectedEntry?.isSaved) return

    setPhotoError('')
    setUploadingPhoto(true)
    try {
      const secureUrl = await uploadDogPhoto(file)
      await updateDogPhotoUrl(selectedEntry.dog.id, secureUrl)
      await addDogGalleryPhotos(selectedEntry.dog.id, [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: secureUrl,
          addedAt: new Date().toISOString(),
        },
      ])
      setCropModalData({
        dogId: selectedEntry.dog.id,
        src: secureUrl,
        alt: selectedEntry.name,
        initialCrop: null,
      })
    } catch (err) {
      setPhotoError(err.message || 'Nie udało się wysłać zdjęcia.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleDeletePhoto = async () => {
    if (!selectedEntry?.isSaved || !selectedEntry.photoUrl) return
    setPhotoError('')
    setDeletingPhoto(true)
    try {
      await updateDogPhotoUrl(selectedEntry.dog.id, '')
    } catch (err) {
      setPhotoError(err.message || 'Nie udało się usunąć zdjęcia.')
    } finally {
      setDeletingPhoto(false)
    }
  }

  const handleGalleryFileChange = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0 || !selectedEntry?.isSaved) return

    setGalleryError('')
    const uploadedItems = []
    let firstError = ''

    try {
      for (let i = 0; i < files.length; i += 1) {
        setUploadingGalleryProgress({ current: i + 1, total: files.length })
        try {
          const secureUrl = await uploadVisitPhoto(files[i])
          uploadedItems.push({
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            url: secureUrl,
            addedAt: new Date().toISOString(),
          })
        } catch (err) {
          if (!firstError) {
            firstError = err?.message || 'Nie udało się wysłać części zdjęć.'
          }
        }
      }

      if (uploadedItems.length > 0) {
        await addDogGalleryPhotos(selectedEntry.dog.id, uploadedItems)
      }
      if (firstError) {
        setGalleryError(firstError)
      }
    } catch (err) {
      setGalleryError(err?.message || 'Nie udało się zapisać zdjęć w galerii.')
    } finally {
      setUploadingGalleryProgress(null)
    }
  }

  const handleDeleteGalleryPhoto = async (item) => {
    if (!item) return
    if (!item.isBookingPhoto && !selectedEntry?.isSaved) return
    setGalleryError('')
    setDeletingGalleryId(item.id || item.url)
    try {
      if (item.isBookingPhoto) {
        await removeBookingPhoto(item.bookingId, item.photoKind, item.url)
        if (selectedEntry?.isSaved && selectedEntry.photoUrl === item.url) {
          await updateDogPhotoUrl(selectedEntry.dog.id, '')
        }
      } else if (item.isVirtualMain) {
        await updateDogPhotoUrl(selectedEntry.dog.id, '')
      } else {
        await removeDogGalleryPhoto(selectedEntry.dog.id, item)
        if (selectedEntry.photoUrl === item.url) {
          await updateDogPhotoUrl(selectedEntry.dog.id, '')
        }
      }
    } catch (err) {
      setGalleryError(err?.message || 'Nie udało się usunąć zdjęcia z galerii.')
    } finally {
      setDeletingGalleryId('')
    }
  }

  const handleSetAsMainPhoto = async (item) => {
    if (!selectedEntry?.isSaved || !item?.url) return
    setGalleryError('')
    setSettingMainGalleryId(item.id || item.url)
    try {
      await updateDogPhotoUrl(selectedEntry.dog.id, item.url)
      setCropModalData({
        dogId: selectedEntry.dog.id,
        src: item.url,
        alt: selectedEntry.name,
        initialCrop: null,
      })
    } catch (err) {
      setGalleryError(err?.message || 'Nie udało się ustawić zdjęcia głównego.')
    } finally {
      setSettingMainGalleryId('')
    }
  }

  // WIDOK SZCZEGÓŁOWY KARTY PSA
  if (selectedEntry) {
    const todayStr = getTodayDateStr()
    const now = new Date()
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const isBookingCompleted = (b) => {
      if (b.status === 'completed') return true
      if (b.date < todayStr) return true
      if (b.date > todayStr) return false
      const refTime = b.endTime || b.startTime || b.time || ''
      return Boolean(refTime && timeToMinutes(refTime) <= nowMinutes)
    }

    const completedVisits = []
    const upcomingVisits = []
    let totalPrice = 0

    selectedEntry.bookings.forEach((b) => {
      totalPrice += getEffectiveBookingPrice(b)
      if (isBookingCompleted(b)) {
        completedVisits.push(b)
      } else {
        upcomingVisits.push(b)
      }
    })

    upcomingVisits.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date)
      const aTime = a.startTime || a.time || ''
      const bTime = b.startTime || b.time || ''
      return aTime.localeCompare(bTime)
    })

    const visitSummary = {
      total: selectedEntry.bookings.length,
      completed: completedVisits.length,
      upcoming: upcomingVisits.length,
      totalPrice,
    }

    const durationBookings = selectedEntry.bookings.filter((b) => {
      const val = Number(b.actualDurationMinutes)
      return Number.isFinite(val) && val > 0
    })

    const avgDurationStats = (() => {
      if (durationBookings.length === 0) {
        return {
          count: 0,
          avgActualMinutes: null,
          avgPlannedMinutes: null,
          diffMinutes: 0,
        }
      }
      const totalActual = durationBookings.reduce(
        (sum, b) => sum + Number(b.actualDurationMinutes),
        0
      )
      const totalPlanned = durationBookings.reduce(
        (sum, b) => sum + getPlannedBookingMinutes(b),
        0
      )
      const avgActualMinutes = Math.round(totalActual / durationBookings.length)
      const avgPlannedMinutes = Math.round(totalPlanned / durationBookings.length)
      return {
        count: durationBookings.length,
        avgActualMinutes,
        avgPlannedMinutes,
        diffMinutes: avgActualMinutes - avgPlannedMinutes,
      }
    })()

    const visitGroups = [
      {
        key: 'upcoming',
        title: 'Zaplanowane',
        dotClass: 'bg-[#e5cf00]',
        emptyText: 'Brak zaplanowanych wizyt.',
        items: upcomingVisits,
      },
      {
        key: 'completed',
        title: 'Odbyte',
        dotClass: 'bg-[#6ec4b2]',
        emptyText: 'Brak odbytych wizyt.',
        items: completedVisits,
      },
    ]

    const toggleVisitExpanded = (bookingId) => {
      setExpandedVisitsById((prev) => ({
        ...prev,
        [bookingId]: !prev[bookingId],
      }))
    }

    const anyVisitExpanded = selectedEntry.bookings.some(
      (b) => Boolean(expandedVisitsById[b.id])
    )

    const toggleAllVisits = () => {
      if (anyVisitExpanded) {
        setExpandedVisitsById({})
      } else {
        const all = {}
        selectedEntry.bookings.forEach((b) => {
          all[b.id] = true
        })
        setExpandedVisitsById(all)
      }
    }

    return (
      <div className="space-y-5">
        {tabError && (
          <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 shadow-[0_5px_16px_rgba(45,55,74,0.16)] rounded-[16px] p-4 flex items-center justify-between gap-3 font-semibold">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{tabError}</span>
            </div>
            <button type="button" onClick={() => setTabError('')} className="p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Przycisk powrotu */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectDogKey(null)}
            className="btn-secondary !py-2 !px-4 !text-sm !min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Wróć do listy psów</span>
          </button>

          {selectedEntry.isSaved ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditDogModal(selectedEntry)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] font-bold text-sm text-[#2d374a] cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edytuj dane psa</span>
              </button>
              <DeleteDogIconButton
                dogId={selectedEntry.dog.id}
                isConfirming={confirmDeleteDogId === selectedEntry.dog.id}
                isDeleting={deletingDogId === selectedEntry.dog.id}
                onRequestDelete={() => setConfirmDeleteDogId(selectedEntry.dog.id)}
                onConfirmDelete={() => handleDeleteDog(selectedEntry.dog.id)}
                onCancelDelete={() => setConfirmDeleteDogId(null)}
              />
            </div>
          ) : (
            <button
              type="button"
              disabled={creatingQuickKey === selectedEntry.key}
              onClick={(e) => handleQuickCreateCard(selectedEntry, e)}
              className="btn !py-2 !px-4 !text-sm !min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>
                {creatingQuickKey === selectedEntry.key
                  ? 'Tworzenie...'
                  : 'Zapisz jako kartę psa'}
              </span>
            </button>
          )}
        </div>

        {/* Karta psa */}
        <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
          {/* Górna sekcja: dane psa + miniaturka zdjęcia w prawym górnym rogu */}
          <div className="flex items-start justify-between gap-4 p-5 sm:px-6 sm:py-5 bg-[#c2e8fb]/55 border-b border-[#2d374a]/15">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none">
                    {selectedEntry.name}
                  </h2>
                  {selectedEntry.sizeCategory && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full ${getDogSizeStyle(selectedEntry.sizeCategory).badge} border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a]`}
                    >
                      {selectedEntry.sizeCategory}
                    </span>
                  )}
                  {!selectedEntry.isSaved && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#e6c6db] border border-[#2d374a]/35 text-xs font-bold text-[#2d374a]">
                      Brak karty
                    </span>
                  )}
                </div>

                <p className="text-sm sm:text-base font-bold text-[#294156] m-0">
                  {selectedEntry.breed ? (
                    selectedEntry.breed
                  ) : (
                    <span className="opacity-55 font-semibold">Brak rasy</span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-sm sm:text-base font-bold text-[#294156]">
                <div className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[#2d374a] shrink-0" />
                  <span>
                    {selectedEntry.ownerName || (
                      <span className="opacity-55 font-semibold">Brak imienia właściciela</span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-[#2d374a] shrink-0" />
                  {selectedEntry.phone ? (
                    <PhoneActionLink
                      phone={selectedEntry.phone}
                      ownerName={selectedEntry.ownerName}
                    />
                  ) : (
                    <span className="opacity-55 font-semibold">Brak telefonu</span>
                  )}
                </div>
              </div>
            </div>

            {/* Miniaturka zdjęcia w prawym górnym rogu */}
            <div className="shrink-0">
              {selectedEntry.isSaved && (
                <>
                  <input
                    ref={photoGalleryInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                  <input
                    ref={photoCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                </>
              )}

              {selectedEntry.photoUrl ? (
                <div className="relative inline-block shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxImage({
                        src: selectedEntry.photoUrl,
                        alt: selectedEntry.name,
                      })
                    }
                    aria-label={`Powiększ zdjęcie: ${selectedEntry.name}`}
                    title="Kliknij, aby powiększyć"
                    className="p-0 border-0 bg-transparent rounded-full cursor-pointer group block"
                  >
                    <img
                      src={getOptimizedDogPhotoUrl(
                        selectedEntry.photoUrl,
                        undefined,
                        selectedEntry.photoCrop
                      )}
                      alt={selectedEntry.name}
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] group-hover:scale-[1.03] transition-transform object-cover bg-[#f9f9f9]"
                    />
                  </button>

                  {selectedEntry.isSaved && (
                    <>
                      <button
                        type="button"
                        disabled={uploadingPhoto || deletingPhoto}
                        onClick={() =>
                          setCropModalData({
                            dogId: selectedEntry.dog.id,
                            src: selectedEntry.photoUrl,
                            alt: selectedEntry.name,
                            initialCrop: selectedEntry.photoCrop,
                          })
                        }
                        aria-label="Kadruj miniaturkę"
                        title="Kadruj miniaturkę"
                        className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-[#c2e8fb] hover:bg-[#f3e206] border border-[#2d374a]/18 shadow-[0_2px_6px_rgba(45,55,74,0.14)] flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Crop className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={uploadingPhoto || deletingPhoto}
                        onClick={handleDeletePhoto}
                        aria-label={deletingPhoto ? 'Usuwanie zdjęcia...' : 'Usuń zdjęcie'}
                        title={deletingPhoto ? 'Usuwanie...' : 'Usuń zdjęcie'}
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#e6c6db] hover:bg-[#ed254f] hover:text-white border border-[#2d374a]/18 shadow-[0_2px_6px_rgba(45,55,74,0.14)] flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {deletingPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              ) : selectedEntry.isSaved ? (
                <div ref={photoMenuRef} className="relative inline-block shrink-0">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => setPhotoMenuOpen((prev) => !prev)}
                    aria-label="Dodaj zdjęcie"
                    aria-expanded={photoMenuOpen}
                    title="Dodaj zdjęcie"
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-dashed border-[#2d374a]/20 hover:border-[#2d374a]/35 bg-[#f9f9f9] hover:bg-[#c2e8fb]/30 flex flex-col items-center justify-center gap-0.5 text-[#2d374a]/70 hover:text-[#2d374a] transition-colors cursor-pointer disabled:opacity-70"
                  >
                    {uploadingPhoto ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin text-[#2d374a]" />
                        <span className="text-[10px] font-extrabold leading-tight">
                          Wysyłanie...
                        </span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-5 h-5 stroke-[2.5]" />
                        <span className="text-[10px] font-extrabold leading-tight text-center px-1">
                          Dodaj zdjęcie
                        </span>
                      </>
                    )}
                  </button>

                  {photoMenuOpen && !uploadingPhoto && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-2 z-30 min-w-[175px] bg-white border border-[#2d374a]/18 rounded-[16px] shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-1.5 flex flex-col gap-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPhotoMenuOpen(false)
                          photoGalleryInputRef.current?.click()
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#c2e8fb] text-xs sm:text-sm font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                      >
                        <ImagePlus className="w-4 h-4 shrink-0" />
                        <span>Z galerii</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPhotoMenuOpen(false)
                          photoCameraInputRef.current?.click()
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#f3e206] text-xs sm:text-sm font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Zrób zdjęcie</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  title="Zapisz kartę psa, aby dodać zdjęcie"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-dashed border-[#2d374a]/15 bg-[#f9f9f9] flex items-center justify-center text-[#2d374a]/35 shrink-0"
                >
                  <Dog className="w-8 h-8" />
                </div>
              )}
            </div>
          </div>

          {photoError && (
            <div className="mx-5 sm:mx-6 mt-4 bg-[#ed254f] text-white border border-[#2d374a]/18 rounded-[12px] px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{photoError}</span>
              </div>
              <button
                type="button"
                onClick={() => setPhotoError('')}
                className="p-0.5 cursor-pointer"
                aria-label="Zamknij komunikat błędu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-4">
          {/* Karta techniczna: aktywne tagi + receptura strzyżenia */}
          {selectedEntry.isSaved && (
            <div className="space-y-3">
              {/* Pigułki aktywnych tagów + dyskretny przycisk + Tagi / ołówek */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(selectedEntry.tags || []).map((tag) => (
                  <span
                    key={tag}
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getDogTagPillStyle(tag)}`}
                  >
                    {tag}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setTagsModalOpen(true)}
                  title={
                    selectedEntry.tags?.length > 0
                      ? 'Edytuj tagi psa'
                      : 'Dodaj tagi psa'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold text-[#294156]/75 hover:text-[#2d374a] bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#2d374a]/15 transition-colors cursor-pointer"
                >
                  {selectedEntry.tags?.length > 0 ? (
                    <>
                      <Edit3 className="w-3 h-3" />
                      <span>Tagi</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>Tagi</span>
                    </>
                  )}
                </button>
              </div>

              {/* Kompaktowy boks „Receptura strzyżenia” (siatka 2x2) */}
              {!hasAnyGroomingRecipeValue(selectedEntry.groomingRecipe) &&
              !editingGroomingRecipe ? (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setGroomingRecipeDraft(
                        normalizeGroomingRecipe(selectedEntry.groomingRecipe)
                      )
                      setEditingGroomingRecipe(true)
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#294156]/70 hover:text-[#2d374a] transition-colors cursor-pointer py-0.5"
                  >
                    <Scissors className="w-3.5 h-3.5 opacity-65" />
                    <span>+ Dodaj recepturę strzyżenia</span>
                  </button>
                </div>
              ) : editingGroomingRecipe ? (
                <form
                  onSubmit={handleSaveGroomingRecipe}
                  className="bg-[#f9f9f9]/80 border border-[#2d374a]/15 rounded-[14px] p-3 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]">
                    <Scissors className="w-3.5 h-3.5 opacity-75" />
                    <span>Receptura strzyżenia</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="recipe-body"
                        className="block text-[11px] font-bold text-[#294156]/75 mb-0.5"
                      >
                        Ciało
                      </label>
                      <input
                        id="recipe-body"
                        type="text"
                        placeholder="np. ostrze 9 mm"
                        value={groomingRecipeDraft.body}
                        onChange={(e) =>
                          setGroomingRecipeDraft((prev) => ({
                            ...prev,
                            body: e.target.value,
                          }))
                        }
                        className="w-full rounded-[8px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-2.5 py-1.5 text-xs bg-white text-[#2d374a]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="recipe-head"
                        className="block text-[11px] font-bold text-[#294156]/75 mb-0.5"
                      >
                        Głowa
                      </label>
                      <input
                        id="recipe-head"
                        type="text"
                        placeholder="np. nożyczki"
                        value={groomingRecipeDraft.head}
                        onChange={(e) =>
                          setGroomingRecipeDraft((prev) => ({
                            ...prev,
                            head: e.target.value,
                          }))
                        }
                        className="w-full rounded-[8px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-2.5 py-1.5 text-xs bg-white text-[#2d374a]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="recipe-paws"
                        className="block text-[11px] font-bold text-[#294156]/75 mb-0.5"
                      >
                        Łapy
                      </label>
                      <input
                        id="recipe-paws"
                        type="text"
                        placeholder="np. na okrągło"
                        value={groomingRecipeDraft.paws}
                        onChange={(e) =>
                          setGroomingRecipeDraft((prev) => ({
                            ...prev,
                            paws: e.target.value,
                          }))
                        }
                        className="w-full rounded-[8px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-2.5 py-1.5 text-xs bg-white text-[#2d374a]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="recipe-ears"
                        className="block text-[11px] font-bold text-[#294156]/75 mb-0.5"
                      >
                        Uszy
                      </label>
                      <input
                        id="recipe-ears"
                        type="text"
                        placeholder="np. długie"
                        value={groomingRecipeDraft.ears}
                        onChange={(e) =>
                          setGroomingRecipeDraft((prev) => ({
                            ...prev,
                            ears: e.target.value,
                          }))
                        }
                        className="w-full rounded-[8px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-2.5 py-1.5 text-xs bg-white text-[#2d374a]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingGroomingRecipe}
                      onClick={() => {
                        setGroomingRecipeDraft(
                          normalizeGroomingRecipe(selectedEntry.groomingRecipe)
                        )
                        setEditingGroomingRecipe(false)
                      }}
                      className="px-3 py-1 rounded-full text-xs font-bold text-[#294156] hover:bg-[#2d374a]/10 transition-colors cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="submit"
                      disabled={savingGroomingRecipe}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingGroomingRecipe ? 'Zapisywanie...' : 'Zapisz'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-[14px] border border-[#2d374a]/12 bg-[#f9f9f9]/70 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]">
                      <Scissors className="w-3.5 h-3.5 opacity-70" />
                      <span>Receptura strzyżenia</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGroomingRecipeDraft(
                          normalizeGroomingRecipe(selectedEntry.groomingRecipe)
                        )
                        setEditingGroomingRecipe(true)
                      }}
                      title="Edytuj recepturę strzyżenia"
                      aria-label="Edytuj recepturę strzyżenia"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold text-[#294156]/65 hover:text-[#2d374a] hover:bg-[#c2e8fb]/40 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span className="hidden sm:inline">Edytuj</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    <div className="min-w-0">
                      <span className="text-[#294156]/60 font-semibold">Ciało: </span>
                      <span className="font-bold text-[#2d374a] break-words">
                        {selectedEntry.groomingRecipe?.body || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[#294156]/60 font-semibold">Głowa: </span>
                      <span className="font-bold text-[#2d374a] break-words">
                        {selectedEntry.groomingRecipe?.head || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[#294156]/60 font-semibold">Łapy: </span>
                      <span className="font-bold text-[#2d374a] break-words">
                        {selectedEntry.groomingRecipe?.paws || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[#294156]/60 font-semibold">Uszy: </span>
                      <span className="font-bold text-[#2d374a] break-words">
                        {selectedEntry.groomingRecipe?.ears || '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Ogólne notatki o psie — spójny kontener na każdej karcie */}
          {!selectedEntry.isSaved ? (
            <div className="rounded-[14px] border border-dashed border-[#2d374a]/20 bg-[#f9f9f9]/60 px-3.5 py-2.5 text-xs font-medium text-[#294156]/70 flex items-center gap-2">
              <StickyNote className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <span>
                Kliknij „Zapisz jako kartę psa”, aby odblokować stałe notatki i zdjęcie.
              </span>
            </div>
          ) : editingGeneralNotes ? (
            <div className="bg-[#f9f9f9]/80 border border-[#2d374a]/15 rounded-[14px] p-3 space-y-2">
              <label
                htmlFor="dog-general-notes"
                className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]"
              >
                <StickyNote className="w-3.5 h-3.5 opacity-75" />
                <span>Ogólne notatki o psie</span>
              </label>
              <textarea
                id="dog-general-notes"
                rows={3}
                autoFocus
                placeholder="Preferencje cięcia, wrażliwe miejsca, używane ostrza, charakter, alergie..."
                value={generalNotesDraft}
                onChange={(e) => setGeneralNotesDraft(e.target.value)}
                className="w-full rounded-[10px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-3 py-2 text-sm bg-white text-[#2d374a] resize-y min-h-[72px]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingGeneralNotes}
                  onClick={() => {
                    setGeneralNotesDraft(selectedEntry.generalNotes || '')
                    setEditingGeneralNotes(false)
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-[#294156] hover:bg-[#2d374a]/10 transition-colors cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={savingGeneralNotes}
                  onClick={handleSaveGeneralNotes}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingGeneralNotes ? 'Zapisywanie...' : 'Zapisz'}</span>
                </button>
              </div>
            </div>
          ) : (selectedEntry.generalNotes || '').trim() ? (
            <div className="rounded-[14px] border border-[#2d374a]/15 bg-[#f9f9f9]/70 px-3.5 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm text-[#2d374a] whitespace-pre-wrap break-words m-0 leading-relaxed min-w-0">
                  {selectedEntry.generalNotes}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGeneralNotesDraft(selectedEntry.generalNotes || '')
                    setEditingGeneralNotes(true)
                  }}
                  title="Edytuj notatki o psie"
                  aria-label="Edytuj notatki o psie"
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-[#294156]/65 hover:text-[#2d374a] hover:bg-[#c2e8fb]/40 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edytuj</span>
                </button>
              </div>
              {generalNotesSavedMsg && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 mt-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>{generalNotesSavedMsg}</span>
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setGeneralNotesDraft('')
                setEditingGeneralNotes(true)
              }}
              className="w-full text-left flex items-center gap-2 px-3.5 py-2.5 rounded-[14px] border border-dashed border-[#2d374a]/20 bg-[#f9f9f9]/60 hover:bg-[#f9f9f9] hover:border-[#2d374a]/20 text-xs sm:text-sm font-medium text-[#294156]/70 transition-colors cursor-pointer"
            >
              <StickyNote className="w-4 h-4 shrink-0 opacity-60" />
              <span>Dodaj notatki o psie (ostrza, charakter, alergie...)</span>
            </button>
          )}

          {/* Dyskretne statystyki wizyt */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-3 border-t border-[#2d374a]/10 text-xs font-semibold text-[#294156]/75">
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7cc4e8] shrink-0" aria-hidden="true" />
              <span>Wszystkie wizyty:</span>
              <span className="font-extrabold text-[#2d374a]">{visitSummary.total}</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#6ec4b2] shrink-0" aria-hidden="true" />
              <span>Odbyte:</span>
              <span className="font-extrabold text-[#2d374a]">{visitSummary.completed}</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#e5cf00] shrink-0" aria-hidden="true" />
              <span>Zaplanowane:</span>
              <span className="font-extrabold text-[#2d374a]">{visitSummary.upcoming}</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span>Suma cen:</span>
              <span className="font-extrabold text-[#2d374a]">{formatPrice(visitSummary.totalPrice)}</span>
            </div>
            <div
              className="inline-flex items-center gap-1.5"
              title={
                avgDurationStats.count > 0
                  ? avgDurationStats.diffMinutes < 0
                    ? `Średnio krócej niż plan (${formatActualDurationHm(avgDurationStats.avgPlannedMinutes)})`
                    : avgDurationStats.diffMinutes > 0
                      ? `Średnio dłużej niż plan (${formatActualDurationHm(avgDurationStats.avgPlannedMinutes)})`
                      : `Zgodnie z planem (${formatActualDurationHm(avgDurationStats.avgPlannedMinutes)})`
                  : 'Brak wizyt z uzupełnionym realnym czasem trwania'
              }
            >
              <Clock
                className={`w-3.5 h-3.5 shrink-0 ${
                  avgDurationStats.count === 0
                    ? 'text-[#294156]/45'
                    : avgDurationStats.diffMinutes < 0
                      ? 'text-emerald-600'
                      : avgDurationStats.diffMinutes > 0
                        ? 'text-rose-600'
                        : 'text-[#294156]/75'
                }`}
                aria-hidden="true"
              />
              <span>Śr. czas:</span>
              {avgDurationStats.count > 0 ? (
                <>
                  <span
                    className={`font-extrabold ${
                      avgDurationStats.diffMinutes < 0
                        ? 'text-emerald-700'
                        : avgDurationStats.diffMinutes > 0
                          ? 'text-rose-700'
                          : 'text-[#2d374a]'
                    }`}
                  >
                    {formatActualDurationHm(avgDurationStats.avgActualMinutes)}
                  </span>
                  <span className="text-[11px] font-semibold text-[#294156]/60">
                    ({avgDurationStats.count === 1 ? 'z 1 wizyty' : `z ${avgDurationStats.count} wizyt`})
                  </span>
                </>
              ) : (
                <span className="font-semibold text-[#294156]/55">brak danych</span>
              )}
            </div>
          </div>
          </div>
        </section>

        {/* Galeria zdjęć psa */}
        {(() => {
          const bookingGalleryPhotos = (selectedEntry.bookings || []).flatMap(
            (booking) => {
              const visitDate = booking.date || ''
              const visitTime = booking.startTime || booking.time || ''
              const addedAt = visitDate
                ? `${visitDate}T${visitTime || '00:00'}`
                : ''
              const beforeItems = (
                Array.isArray(booking.photosBefore) ? booking.photosBefore : []
              )
                .filter(Boolean)
                .map((url, idx) => ({
                  id: `booking-${booking.id}-before-${idx}`,
                  url,
                  visitDate,
                  visitTime,
                  bookingId: booking.id,
                  photoKind: 'before',
                  isBookingPhoto: true,
                  addedAt,
                }))
              const afterItems = (
                Array.isArray(booking.photosAfter) ? booking.photosAfter : []
              )
                .filter(Boolean)
                .map((url, idx) => ({
                  id: `booking-${booking.id}-after-${idx}`,
                  url,
                  visitDate,
                  visitTime,
                  bookingId: booking.id,
                  photoKind: 'after',
                  isBookingPhoto: true,
                  addedAt,
                }))
              return [...afterItems, ...beforeItems]
            }
          )

          const sortedGallery = [
            ...(selectedEntry.gallery || []),
            ...bookingGalleryPhotos,
          ].sort((a, b) => {
            const dateA = a.visitDate || (a.addedAt ? a.addedAt.slice(0, 10) : '')
            const dateB = b.visitDate || (b.addedAt ? b.addedAt.slice(0, 10) : '')
            if (dateB !== dateA) return dateB.localeCompare(dateA)
            return (b.addedAt || '').localeCompare(a.addedAt || '')
          })
          const hasMainInGallery =
            selectedEntry.photoUrl &&
            sortedGallery.some((item) => item.url === selectedEntry.photoUrl)
          const galleryItems =
            selectedEntry.photoUrl && !hasMainInGallery
              ? [
                  {
                    id: 'main-photo',
                    url: selectedEntry.photoUrl,
                    isVirtualMain: true,
                    addedAt: '',
                  },
                  ...sortedGallery,
                ]
              : sortedGallery
          const isUploadingGallery = Boolean(uploadingGalleryProgress)
          const formatGalleryItemDate = (item) => {
            const rawDate =
              item?.visitDate || (item?.addedAt ? item.addedAt.slice(0, 10) : '')
            return rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? rawDate.split('-').reverse().join('.')
              : ''
          }
          const lightboxImages = galleryItems.map((item, idx) => {
            const dateLabel = formatGalleryItemDate(item)
            const kindLabel =
              item.photoKind === 'before'
                ? 'Przed'
                : item.photoKind === 'after'
                  ? 'Po'
                  : ''
            const kindSuffix = kindLabel ? ` (${kindLabel})` : ''
            return {
              src: item.url,
              alt: dateLabel
                ? `${selectedEntry.name} — ${
                    item.visitDate ? `wizyta ${dateLabel}` : dateLabel
                  }${kindSuffix}`
                : `${selectedEntry.name} — zdjęcie ${idx + 1}${kindSuffix}`,
            }
          })

          return (
            <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-6 sm:py-5 bg-[#e6c6db]/55 border-b border-[#2d374a]/15">
                <h3 className="font-title text-xl sm:text-2xl text-[#2d374a] flex items-center gap-2 m-0">
                  <Images className="w-5 h-5" />
                  <span>Galeria ({galleryItems.length})</span>
                </h3>

                {selectedEntry.isSaved && (
                  <div ref={galleryMenuRef} className="relative inline-block">
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleGalleryFileChange}
                      className="hidden"
                    />
                    <input
                      ref={galleryCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleGalleryFileChange}
                      className="hidden"
                    />

                    <button
                      type="button"
                      disabled={isUploadingGallery}
                      onClick={() => setGalleryMenuOpen((prev) => !prev)}
                      aria-expanded={galleryMenuOpen}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-full bg-white/90 hover:bg-[#c2e8fb] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-65"
                    >
                      {isUploadingGallery ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>
                            Wysyłanie {uploadingGalleryProgress.current}/{uploadingGalleryProgress.total}...
                          </span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                          <span>Dodaj zdjęcia</span>
                        </>
                      )}
                    </button>

                    {galleryMenuOpen && !isUploadingGallery && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 z-30 min-w-[185px] bg-white border border-[#2d374a]/18 rounded-[16px] shadow-[0_4px_12px_rgba(45,55,74,0.16)] p-1.5 flex flex-col gap-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setGalleryMenuOpen(false)
                            galleryInputRef.current?.click()
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#c2e8fb] text-xs sm:text-sm font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                        >
                          <ImagePlus className="w-4 h-4 shrink-0" />
                          <span>Z galerii (wiele)</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setGalleryMenuOpen(false)
                            galleryCameraInputRef.current?.click()
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] hover:bg-[#f3e206] text-xs sm:text-sm font-extrabold text-[#2d374a] cursor-pointer transition-colors text-left"
                        >
                          <Camera className="w-4 h-4 shrink-0" />
                          <span>Zrób zdjęcie</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6 space-y-3">
                {galleryError && (
                  <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 rounded-[12px] px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{galleryError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGalleryError('')}
                      className="p-0.5 cursor-pointer"
                      aria-label="Zamknij komunikat błędu galerii"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {galleryItems.length === 0 ? (
                  !selectedEntry.isSaved ? (
                    <div className="rounded-[14px] border border-dashed border-[#2d374a]/20 bg-[#f9f9f9]/60 px-3.5 py-3 text-xs sm:text-sm font-medium text-[#294156]/70 flex items-center gap-2">
                      <Images className="w-4 h-4 shrink-0 opacity-60" />
                      <span>
                        Kliknij „Zapisz jako kartę psa”, aby odblokować galerię zdjęć psa.
                      </span>
                    </div>
                  ) : (
                    <div className="bg-[#f9f9f9] border border-dashed border-[#2d374a]/20 rounded-[16px] p-5 text-center space-y-2.5">
                      <p className="text-sm font-semibold text-[#294156]/80 m-0">
                        Ten pies nie ma jeszcze zdjęć w galerii.
                      </p>
                      <button
                        type="button"
                        disabled={isUploadingGallery}
                        onClick={() => galleryInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#e6c6db]/60 hover:bg-[#e6c6db] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <ImagePlus className="w-4 h-4 shrink-0" />
                        <span>Dodaj pierwsze zdjęcie</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {galleryItems.map((item, idx) => {
                      const itemKey = item.id || item.url || idx
                      const isMainPhoto = selectedEntry.photoUrl === item.url
                      const isDeleting = deletingGalleryId === (item.id || item.url)
                      const isSettingMain = settingMainGalleryId === (item.id || item.url)
                      const formattedDate = formatGalleryItemDate(item)

                      return (
                        <div
                          key={itemKey}
                          className="relative group rounded-[16px] overflow-hidden border border-[#2d374a]/18 bg-[#f9f9f9] aspect-square shadow-[0_3px_10px_rgba(45,55,74,0.12)]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                images: lightboxImages,
                                initialIndex: idx,
                              })
                            }
                            aria-label={`Powiększ zdjęcie ${idx + 1}: ${selectedEntry.name}`}
                            className="w-full h-full p-0 border-0 bg-transparent block cursor-pointer"
                          >
                            <img
                              src={getOptimizedDogPhotoUrl(
                                item.url,
                                'c_fill,w_480,h_480,q_auto,f_auto'
                              )}
                              alt={`${selectedEntry.name} — zdjęcie ${idx + 1}`}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
                            />
                          </button>

                          {(isMainPhoto || item.photoKind) && (
                            <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1 pointer-events-none">
                              {isMainPhoto && (
                                <span className="px-2 py-0.5 rounded-full bg-[#f3e206] border border-[#2d374a]/25 text-[10px] font-extrabold text-[#2d374a] shadow-sm">
                                  Główne
                                </span>
                              )}
                              {item.photoKind === 'before' && (
                                <span className="px-2 py-0.5 rounded-full bg-[#f3e206]/95 border border-[#2d374a]/25 text-[10px] font-extrabold text-[#2d374a] shadow-sm">
                                  Przed
                                </span>
                              )}
                              {item.photoKind === 'after' && (
                                <span className="px-2 py-0.5 rounded-full bg-[#b0ddd3]/95 border border-[#2d374a]/25 text-[10px] font-extrabold text-[#2d374a] shadow-sm">
                                  Po
                                </span>
                              )}
                            </div>
                          )}

                          {formattedDate && (
                            <span
                              title={
                                item.visitDate
                                  ? `Zdjęcie z wizyty ${formattedDate}`
                                  : `Dodano ${formattedDate}`
                              }
                              className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/90 border border-[#2d374a]/20 text-[10px] font-extrabold text-[#2d374a] shadow-sm pointer-events-none"
                            >
                              {formattedDate}
                            </span>
                          )}

                          <div className="absolute top-2 right-2 flex items-center gap-1">
                            {selectedEntry.isSaved && !isMainPhoto && (
                              <button
                                type="button"
                                disabled={isSettingMain || isDeleting}
                                onClick={() => handleSetAsMainPhoto(item)}
                                title="Ustaw jako zdjęcie główne"
                                aria-label="Ustaw jako zdjęcie główne"
                                className="w-8 h-8 rounded-full bg-white/90 hover:bg-[#f3e206] border border-[#2d374a]/20 shadow-sm flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                              >
                                {isSettingMain ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Star className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            {(selectedEntry.isSaved || item.isBookingPhoto) && (
                              <button
                                type="button"
                                disabled={isDeleting || isSettingMain}
                                onClick={() => handleDeleteGalleryPhoto(item)}
                                title="Usuń zdjęcie z galerii"
                                aria-label="Usuń zdjęcie z galerii"
                                className="w-8 h-8 rounded-full bg-white/90 hover:bg-[#ed254f] hover:text-white border border-[#2d374a]/20 shadow-sm flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
                              >
                                {isDeleting ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )
        })()}

        {/* Chronologiczna historia wizyt (od najnowszej do najstarszej) */}
        <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-6 sm:py-5 bg-[#b0ddd3]/55 border-b border-[#2d374a]/15">
            <h3 className="font-title text-xl sm:text-2xl text-[#2d374a] flex items-center gap-2 m-0">
              <Scissors className="w-5 h-5" />
              <span>Historia wizyt ({selectedEntry.bookings.length})</span>
            </h3>

            {selectedEntry.bookings.length > 1 && (
              <button
                type="button"
                onClick={toggleAllVisits}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/85 hover:bg-[#c2e8fb]/60 border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] cursor-pointer"
              >
                {anyVisitExpanded ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Zwiń wszystkie</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Rozwiń wszystkie</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-5">

          {selectedEntry.bookings.length === 0 ? (
            <div className="bg-[#c2e8fb]/40 border border-[#2d374a]/18 rounded-[16px] p-5 text-center font-semibold text-[#294156]">
              Ten pies nie ma jeszcze przypisanych wizyt w kalendarzu.
            </div>
          ) : (
            visitGroups.map((group) => (
              <div key={group.key} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h4 className="m-0 flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#2d374a]">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${group.dotClass}`}
                      aria-hidden="true"
                    />
                    <span>{group.title}</span>
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-[#c2e8fb]/55 border border-[#2d374a]/15 text-xs font-extrabold text-[#2d374a]">
                      {group.items.length}
                    </span>
                  </h4>
                </div>

                {group.items.length === 0 ? (
                  <div className="bg-[#f9f9f9]/80 border border-dashed border-[#2d374a]/18 rounded-[14px] px-4 py-3 text-xs sm:text-sm font-semibold text-[#294156]/70">
                    {group.emptyText}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {group.items.map((booking) => {
                const savedVisitNote = booking.visitNotes || booking.visitNote || ''
                const draftNote =
                  visitNotesDrafts[booking.id] !== undefined
                    ? visitNotesDrafts[booking.id]
                    : savedVisitNote
                const isExpanded = Boolean(expandedVisitsById[booking.id])
                const hasNote = Boolean(
                  savedVisitNote.trim() || (booking.notes || '').trim()
                )
                const shortDate = formatShortDate(booking.date)
                const year = booking.date ? booking.date.slice(0, 4) : ''
                const suggestedPrice = getSuggestedPriceForDogBooking(
                  booking,
                  selectedEntry.bookings
                )
                const actualPriceNum = Number(booking.actualPrice)
                const hasActualPrice =
                  Number.isFinite(actualPriceNum) && actualPriceNum > 0
                const priceDiff =
                  hasActualPrice && suggestedPrice > 0
                    ? Math.round(actualPriceNum - suggestedPrice)
                    : 0
                const isMarkedCompleted = booking.status === 'completed'
                const visitPhotos = (selectedEntry.gallery || []).filter((item) => {
                  if (item.bookingId) return item.bookingId === booking.id
                  return Boolean(booking.date && item.visitDate === booking.date)
                })
                const beforeUrls = Array.isArray(booking.photosBefore)
                  ? booking.photosBefore.filter(Boolean)
                  : []
                const afterUrls = Array.isArray(booking.photosAfter)
                  ? booking.photosAfter.filter(Boolean)
                  : []
                const totalVisitPhotosCount =
                  beforeUrls.length + afterUrls.length + visitPhotos.length
                const formattedVisitDate =
                  booking.date && /^\d{4}-\d{2}-\d{2}$/.test(booking.date)
                    ? booking.date.split('-').reverse().join('.')
                    : ''
                const visitLightboxImages = [
                  ...beforeUrls.map((url, idx) => ({
                    src: url,
                    alt: formattedVisitDate
                      ? `${selectedEntry.name} — wizyta ${formattedVisitDate} (Przed ${idx + 1})`
                      : `${selectedEntry.name} — Przed (${idx + 1})`,
                  })),
                  ...afterUrls.map((url, idx) => ({
                    src: url,
                    alt: formattedVisitDate
                      ? `${selectedEntry.name} — wizyta ${formattedVisitDate} (Po ${idx + 1})`
                      : `${selectedEntry.name} — Po (${idx + 1})`,
                  })),
                  ...visitPhotos.map((vp, vIdx) => ({
                    src: vp.url,
                    alt: formattedVisitDate
                      ? `${selectedEntry.name} — wizyta ${formattedVisitDate}`
                      : `${selectedEntry.name} — zdjęcie ${vIdx + 1}`,
                  })),
                ]

                return (
                  <article
                    key={booking.id}
                    className="bg-[#f9f9f9] border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] rounded-[16px] overflow-hidden"
                  >
                    {/* Klikalny kompaktowy nagłówek wizyty */}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleVisitExpanded(booking.id)}
                      className="w-full text-left px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#c2e8fb]/25 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Duża, czytelna data po lewej stronie */}
                        <div className="bg-[#c2e8fb] border border-[#2d374a]/18 rounded-[12px] px-2.5 py-1.5 min-w-[74px] sm:min-w-[82px] text-center shrink-0">
                          <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide text-[#294156] leading-none">
                            {shortDate.weekday}
                          </div>
                          <div className="font-title text-2xl sm:text-3xl text-[#2d374a] leading-none my-0.5">
                            {shortDate.dayNum}
                          </div>
                          <div className="text-[11px] font-extrabold uppercase text-[#2d374a] leading-none">
                            {shortDate.monthShort} {year}
                          </div>
                        </div>

                        {/* Szczegóły wizyty (godzina, status notatki) */}
                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f3e206] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a]">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {booking.startTime || booking.time}
                              {booking.endTime ? ` – ${booking.endTime}` : ''}
                            </span>
                          </span>

                          {isMarkedCompleted && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-500/45 text-xs font-extrabold text-emerald-900">
                              <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                              <span>Odbyta</span>
                            </span>
                          )}

                          {suggestedPrice > 0 && (
                            <span
                              title="Cena sugerowana"
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#d8f3dc] border border-[#2d374a]/35 text-xs font-extrabold text-[#2d374a] tabular-nums"
                            >
                              {hasActualPrice
                                ? `Sugerowana: ${formatPrice(suggestedPrice)}`
                                : formatPrice(suggestedPrice)}
                            </span>
                          )}

                          {(hasActualPrice || booking.paymentMethod) && (
                            <span
                              title={
                                hasActualPrice && suggestedPrice > 0
                                  ? `Sugerowana: ${formatPrice(suggestedPrice)} · Realnie: ${formatPrice(actualPriceNum)}`
                                  : undefined
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-emerald-500/45 text-xs font-extrabold text-[#2d374a] tabular-nums"
                            >
                              <Banknote className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                              {hasActualPrice && (
                                <span>Realnie: {formatPrice(actualPriceNum)}</span>
                              )}
                              {priceDiff !== 0 && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full border text-[11px] font-extrabold ${
                                    priceDiff > 0
                                      ? 'bg-emerald-100 border-emerald-500/40 text-emerald-800'
                                      : 'bg-rose-100 border-rose-500/40 text-rose-700'
                                  }`}
                                >
                                  {priceDiff > 0 ? `+${priceDiff}` : priceDiff} zł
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

                          <ActualDurationBadge
                            plannedMinutes={getPlannedBookingMinutes(booking)}
                            actualMinutes={booking.actualDurationMinutes}
                          />

                          {hasNote && (
                            <span
                              title="Wizyta zawiera notatkę"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e6c6db]/70 border border-[#2d374a]/35 text-xs font-extrabold text-[#2d374a]"
                            >
                              <StickyNote className="w-3.5 h-3.5 shrink-0" />
                              <span>Notatka</span>
                            </span>
                          )}

                          {totalVisitPhotosCount > 0 && (
                            <span
                              title="Wizyta zawiera zdjęcia"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#c2e8fb]/65 border border-[#2d374a]/35 text-xs font-extrabold text-[#2d374a]"
                            >
                              <Camera className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {totalVisitPhotosCount === 1
                                  ? 'Zdjęcie'
                                  : `Zdjęcia (${totalVisitPhotosCount})`}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white border border-[#2d374a]/18 text-[#2d374a] shrink-0">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {/* Rozwijana zawartość wizyty */}
                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-3 border-t border-[#2d374a]/15 space-y-3 bg-white/60">
                        {/* Notatka z rezerwacji (klienta / z kalendarza) */}
                        {booking.notes && (
                          <div className="flex items-start gap-2 text-sm font-medium text-[#294156] bg-[#c2e8fb]/40 border border-[#2d374a]/20 rounded-[10px] px-3 py-2">
                            <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                            <span>
                              <strong className="font-bold">Uwagi z rezerwacji:</strong>{' '}
                              {booking.notes}
                            </span>
                          </div>
                        )}

                        {/* Zdjęcia z tej wizyty */}
                        {totalVisitPhotosCount > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]">
                              <Camera className="w-3.5 h-3.5 shrink-0 text-[#2d374a]" />
                              <span>Zdjęcia z wizyty ({totalVisitPhotosCount})</span>
                            </div>

                            {(beforeUrls.length > 0 || afterUrls.length > 0) && (
                              <div className="flex flex-wrap items-start gap-4">
                                {beforeUrls.length > 0 && (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f3e206]/45 border border-[#2d374a]/20 text-[11px] font-extrabold text-[#2d374a]">
                                      Przed
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {beforeUrls.map((url, idx) => (
                                        <button
                                          key={`before-${url}-${idx}`}
                                          type="button"
                                          onClick={() =>
                                            setLightboxImage({
                                              images: visitLightboxImages,
                                              initialIndex: idx,
                                            })
                                          }
                                          title="Powiększ zdjęcie (Przed)"
                                          aria-label={`Powiększ zdjęcie Przed ${idx + 1}`}
                                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-[12px] overflow-hidden border border-[#2d374a]/20 shadow-[0_3px_8px_rgba(45,55,74,0.14)] hover:scale-105 transition-transform cursor-pointer p-0 bg-white shrink-0"
                                        >
                                          <img
                                            src={getOptimizedDogPhotoUrl(
                                              url,
                                              'c_fill,w_200,h_200,q_auto,f_auto'
                                            )}
                                            alt={`${selectedEntry.name} — Przed ${idx + 1}`}
                                            loading="lazy"
                                            className="w-full h-full object-cover"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {afterUrls.length > 0 && (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#b0ddd3]/65 border border-[#2d374a]/20 text-[11px] font-extrabold text-[#2d374a]">
                                      Po
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {afterUrls.map((url, idx) => (
                                        <button
                                          key={`after-${url}-${idx}`}
                                          type="button"
                                          onClick={() =>
                                            setLightboxImage({
                                              images: visitLightboxImages,
                                              initialIndex: beforeUrls.length + idx,
                                            })
                                          }
                                          title="Powiększ zdjęcie (Po)"
                                          aria-label={`Powiększ zdjęcie Po ${idx + 1}`}
                                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-[12px] overflow-hidden border border-[#2d374a]/20 shadow-[0_3px_8px_rgba(45,55,74,0.14)] hover:scale-105 transition-transform cursor-pointer p-0 bg-white shrink-0"
                                        >
                                          <img
                                            src={getOptimizedDogPhotoUrl(
                                              url,
                                              'c_fill,w_200,h_200,q_auto,f_auto'
                                            )}
                                            alt={`${selectedEntry.name} — Po ${idx + 1}`}
                                            loading="lazy"
                                            className="w-full h-full object-cover"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {visitPhotos.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2">
                                {visitPhotos.map((item, idx) => (
                                  <button
                                    key={item.id || item.url || idx}
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage({
                                        images: visitLightboxImages,
                                        initialIndex:
                                          beforeUrls.length + afterUrls.length + idx,
                                      })
                                    }
                                    title="Powiększ zdjęcie z wizyty"
                                    aria-label={`Powiększ zdjęcie z wizyty ${idx + 1}`}
                                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-[12px] overflow-hidden border border-[#2d374a]/20 shadow-[0_3px_8px_rgba(45,55,74,0.14)] hover:scale-105 transition-transform cursor-pointer p-0 bg-white shrink-0"
                                  >
                                    <img
                                      src={getOptimizedDogPhotoUrl(
                                        item.url,
                                        'c_fill,w_200,h_200,q_auto,f_auto'
                                      )}
                                      alt={`${selectedEntry.name} — zdjęcie z wizyty ${idx + 1}`}
                                      loading="lazy"
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Realny czas pielęgnacji (zapis na żywo do Firestore) */}
                        <ActualDurationControl
                          mode="inline"
                          idPrefix={`history-actual-${booking.id}`}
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

                        {/* Notatka z wizyty (zapis na żywo do Firestore) */}
                        <VisitCharacteristicsForm
                          idPrefix={`history-${booking.id}`}
                          visitNotes={draftNote}
                          savingNotes={Boolean(savingNoteByBooking[booking.id])}
                          savedNotesMsg={savedNoteMsgByBooking[booking.id] || ''}
                          onNotesChange={(val) =>
                            setVisitNotesDrafts((prev) => ({ ...prev, [booking.id]: val }))
                          }
                          onSaveNotes={() => handleSaveVisitNote(booking)}
                          showSaveButton
                        />
                      </div>
                    )}
                  </article>
                    )
                  })}
                  </div>
                )}
              </div>
            ))
          )}
          </div>
        </section>

        {dogModalOpen && (
          <DogFormModal
            editingDogId={editingDogId}
            formName={formName}
            setFormName={setFormName}
            formBreed={formBreed}
            setFormBreed={setFormBreed}
            formSize={formSize}
            setFormSize={setFormSize}
            formOwnerName={formOwnerName}
            setFormOwnerName={setFormOwnerName}
            formPhone={formPhone}
            setFormPhone={setFormPhone}
            formGeneralNotes={formGeneralNotes}
            setFormGeneralNotes={setFormGeneralNotes}
            dogFormError={dogFormError}
            savingDog={savingDog}
            onClose={() => setDogModalOpen(false)}
            onSubmit={handleSaveDogModal}
          />
        )}

        {tagsModalOpen && selectedEntry.isSaved && (
          <DogTagsModal
            dogName={selectedEntry.name}
            activeTags={selectedEntry.tags || []}
            customTagInput={customTagInput}
            setCustomTagInput={setCustomTagInput}
            savingTags={savingTags}
            onToggleTag={handleToggleDogTag}
            onAddCustomTag={handleAddCustomTag}
            onClose={() => {
              setTagsModalOpen(false)
              setCustomTagInput('')
            }}
          />
        )}

        {lightboxImage && (
          <ImageLightbox
            src={lightboxImage.src}
            alt={lightboxImage.alt}
            images={lightboxImage.images}
            initialIndex={lightboxImage.initialIndex}
            onClose={() => setLightboxImage(null)}
          />
        )}

        {cropModalData && (
          <PhotoCropModal
            src={cropModalData.src}
            alt={cropModalData.alt}
            initialCrop={cropModalData.initialCrop}
            onSave={async (crop) => {
              try {
                await updateDogPhotoCrop(cropModalData.dogId, crop)
                setCropModalData(null)
              } catch (err) {
                setPhotoError(err?.message || 'Nie udało się zapisać kadru miniaturki.')
                setCropModalData(null)
              }
            }}
            onClose={() => setCropModalData(null)}
          />
        )}
      </div>
    )
  }

  // WIDOK LISTY PSÓW
  return (
    <div className="space-y-4">
      {tabError && (
        <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 shadow-[0_5px_16px_rgba(45,55,74,0.16)] rounded-[16px] p-4 flex items-center justify-between gap-3 font-semibold">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{tabError}</span>
          </div>
          <button type="button" onClick={() => setTabError('')} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pasek wyszukiwania i przycisk + Nowa karta psa */}
      <section className="bg-white rounded-[24px] hard-shadow-lg overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-4 sm:px-6 sm:py-5 bg-[#f3e206]/35 border-b border-[#2d374a]/15">
          <div>
            <h2 className="font-title text-2xl text-[#2d374a] leading-none">
              Karty psów ({combinedDogEntries.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() => openNewDogModal(null)}
            aria-label="Nowa karta psa"
            title="Nowa karta psa"
            className="btn !w-11 !h-11 !min-h-[44px] !p-0 !rounded-full shrink-0"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#294156] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Szukaj po imieniu psa, rasie, właścicielu lub telefonie..."
              className="input-brutal !pl-11 !min-h-[46px]"
            />
          </div>

          {availableBreeds.length > 0 && (
            <div className="relative sm:min-w-[210px]">
              <Filter className="w-4 h-4 text-[#2d374a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Filtruj po rasie"
                value={selectedBreed}
                onChange={(e) => setSelectedBreed(e.target.value)}
                className="input-brutal !pl-10 !min-h-[46px] cursor-pointer bg-white font-bold"
              >
                <option value="">
                  Wszystkie rasy ({combinedDogEntries.length})
                </option>
                {availableBreeds.map((b) => (
                  <option key={b.norm} value={b.norm}>
                    {b.label} ({b.count})
                  </option>
                ))}
              </select>
            </div>
          )}

          {availableTags.length > 0 && (
            <div className="relative sm:min-w-[190px]">
              <Tag className="w-4 h-4 text-[#2d374a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Filtruj po tagu"
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
                className="input-brutal !pl-10 !min-h-[46px] cursor-pointer bg-white font-bold"
              >
                <option value="">Filtruj po tagu</option>
                {availableTags.map((t) => (
                  <option key={t.key} value={t.label}>
                    {t.label} ({t.count})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Subtelny filtr rozmiaru psa */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtruj po rozmiarze psa">
          <span className="text-xs font-bold text-[#294156]/75 mr-1">Rozmiar:</span>
          <button
            type="button"
            onClick={() => setSelectedSize('')}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
              !selectedSize
                ? 'bg-[#2d374a] text-white border border-[#2d374a]/35'
                : 'bg-[#f8fafc] hover:bg-[#eef2f6] text-[#294156] border border-[#2d374a]/20'
            }`}
          >
            Wszystkie
          </button>
          {DOG_SIZES.map((sz) => {
            const isActive = selectedSize === sz
            const count = sizeCounts[sz] || 0
            const badgeBg = getDogSizeStyle(sz).badge
            return (
              <button
                key={sz}
                type="button"
                onClick={() => setSelectedSize(isActive ? '' : sz)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? `${badgeBg} text-[#2d374a] border border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]`
                    : `bg-white hover:bg-[#f8fafc] text-[#294156] border border-[#2d374a]/20 ${count === 0 ? 'opacity-45' : ''}`
                }`}
              >
                <span>{sz}</span>
                {count > 0 && (
                  <span className={`text-[11px] ${isActive ? 'text-[#2d374a]/80' : 'text-[#294156]/55'}`}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {(selectedBreed || selectedTag || selectedSize || searchQuery) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#294156]">
            <span>
              Wyświetlono: {filteredEntries.length} z {combinedDogEntries.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setSelectedBreed('')
                setSelectedTag('')
                setSelectedSize('')
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e6c6db]/60 hover:bg-[#e6c6db] border border-[#2d374a]/35 text-[#2d374a] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Wyczyść filtry</span>
            </button>
          </div>
        )}
        </div>
      </section>

      {/* Lista kart */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white rounded-[22px] hard-shadow-md p-6 text-center space-y-3">
          <Dog className="w-10 h-10 text-[#2d374a] mx-auto opacity-60" />
          <p className="font-bold text-[#294156] m-0">
            {searchQuery || selectedBreed || selectedTag || selectedSize
              ? 'Nie znaleziono psa pasującego do wybranych filtrów.'
              : 'Brak kart psów. Dodaj pierwszą kartę ręcznie lub z wizyty.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredEntries.map((entry) => {
            const latestBookingWithNote = entry.bookings?.find(
              (b) => (b.visitNotes || '').trim() || (b.notes || '').trim()
            )
            const latestVisitNote = latestBookingWithNote
              ? (latestBookingWithNote.visitNotes || '').trim() ||
                (latestBookingWithNote.notes || '').trim()
              : ''

            const sizeStyle = getDogSizeStyle(entry.sizeCategory)

            return (
              <div
                key={entry.key}
                role="button"
                tabIndex={0}
                onClick={() => onSelectDogKey(entry.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectDogKey(entry.key)
                  }
                }}
                className="bg-[#f9f9f9] hover:bg-[#f2f4f7] border border-[#2d374a]/18 shadow-[0_5px_16px_rgba(45,55,74,0.16)] rounded-[16px] p-4 transition-colors cursor-pointer space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <span className="font-title text-xl text-[#2d374a] leading-tight">
                        {entry.name}
                      </span>
                      {entry.breed && (
                        <span className="text-sm font-bold text-[#294156]">
                          ({entry.breed})
                        </span>
                      )}
                      {entry.sizeCategory && (
                        <span
                          className={`px-2 py-0.5 rounded-full ${sizeStyle.badge} border border-[#2d374a]/35 text-[11px] font-extrabold text-[#2d374a]`}
                        >
                          {entry.sizeCategory}
                        </span>
                      )}
                      {!entry.isSaved && (
                        <span className="px-2 py-0.5 rounded-full bg-[#e6c6db] border border-[#2d374a]/35 text-[11px] font-bold text-[#2d374a]">
                          Z wizyt
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full bg-[#b0ddd3] border border-[#2d374a]/35 text-xs font-extrabold text-[#2d374a]">
                        {formatVisitCount(entry.visitCount)}
                      </span>
                      {entry.totalPrice > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#d8f3dc] border border-[#2d374a]/35 text-xs font-extrabold text-[#2d374a] tabular-nums">
                          {formatPrice(entry.totalPrice)}
                        </span>
                      )}
                      {entry.isSaved && (
                        <DeleteDogIconButton
                          dogId={entry.dog.id}
                          compact
                          isConfirming={confirmDeleteDogId === entry.dog.id}
                          isDeleting={deletingDogId === entry.dog.id}
                          onRequestDelete={() => setConfirmDeleteDogId(entry.dog.id)}
                          onConfirmDelete={(e) => handleDeleteDog(entry.dog.id, e)}
                          onCancelDelete={() => setConfirmDeleteDogId(null)}
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-bold text-[#294156]">
                      {entry.ownerName && (
                        <span className="inline-flex items-center gap-1.5">
                          <User className="w-4 h-4 text-[#2d374a] shrink-0" />
                          <span>{entry.ownerName}</span>
                        </span>
                      )}

                      {entry.phone && (
                        <PhoneActionLink
                          phone={entry.phone}
                          ownerName={entry.ownerName}
                          className="inline-flex items-center gap-1.5 underline text-[#2d374a] hover:opacity-80 min-h-[32px] cursor-pointer"
                        >
                          <Phone className="w-4 h-4 shrink-0" />
                          <span>{entry.phone}</span>
                        </PhoneActionLink>
                      )}

                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
                        <Calendar className="w-4 h-4 text-[#2d374a] shrink-0" />
                        <span>
                          Ostatnia wizyta:{' '}
                          {entry.lastVisitDate ? entry.lastVisitDate : 'brak'}
                        </span>
                      </span>

                      {(() => {
                        const urls = new Set(
                          (entry.gallery || []).map((g) => g.url).filter(Boolean)
                        )
                        if (entry.photoUrl) urls.add(entry.photoUrl)
                        if (urls.size === 0) return null
                        return (
                          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#294156]">
                            <Images className="w-4 h-4 text-[#2d374a] shrink-0" />
                            <span>{urls.size}</span>
                          </span>
                        )
                      })()}
                    </div>
                  </div>

                  {entry.photoUrl && (
                    <img
                      src={getOptimizedDogPhotoUrl(
                        entry.photoUrl,
                        undefined,
                        entry.photoCrop
                      )}
                      alt={entry.name}
                      loading="lazy"
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] object-cover bg-white shrink-0"
                    />
                  )}
                </div>

                {(entry.generalNotes || latestVisitNote) && (
                  <div className="space-y-1.5 pt-0.5">
                    {entry.generalNotes && (
                      <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-[#2d374a] bg-[#f3e206]/25 border border-[#2d374a]/20 rounded-[10px] px-3 py-2">
                        <StickyNote className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                        <span className="whitespace-pre-line line-clamp-3 break-words">
                          {entry.generalNotes}
                        </span>
                      </div>
                    )}

                    {latestVisitNote && (
                      <div className="flex items-start gap-2 text-xs sm:text-sm font-medium text-[#294156] bg-[#c2e8fb]/35 border border-[#2d374a]/18 rounded-[10px] px-3 py-2">
                        <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#2d374a]" />
                        <span className="whitespace-pre-line line-clamp-2 break-words">
                          <span className="font-bold text-[#2d374a]">
                            Z wizyty ({latestBookingWithNote.date}):
                          </span>{' '}
                          {latestVisitNote}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {!entry.isSaved && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={creatingQuickKey === entry.key}
                      onClick={(e) => handleQuickCreateCard(entry, e)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-[10px] bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-xs font-extrabold text-[#2d374a] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {creatingQuickKey === entry.key
                          ? 'Tworzenie...'
                          : 'Utwórz kartę psa'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {dogModalOpen && (
        <DogFormModal
          editingDogId={editingDogId}
          formName={formName}
          setFormName={setFormName}
          formBreed={formBreed}
          setFormBreed={setFormBreed}
          formSize={formSize}
          setFormSize={setFormSize}
          formOwnerName={formOwnerName}
          setFormOwnerName={setFormOwnerName}
          formPhone={formPhone}
          setFormPhone={setFormPhone}
          formGeneralNotes={formGeneralNotes}
          setFormGeneralNotes={setFormGeneralNotes}
          dogFormError={dogFormError}
          savingDog={savingDog}
          onClose={() => setDogModalOpen(false)}
          onSubmit={handleSaveDogModal}
        />
      )}
    </div>
  )
}

function DeleteDogIconButton({
  compact = false,
  isConfirming,
  isDeleting,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  if (isConfirming) {
    return (
      <div
        className="inline-flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isDeleting}
          onClick={(e) => {
            e.stopPropagation()
            onConfirmDelete(e)
          }}
          className={`inline-flex items-center gap-1 rounded-full bg-[#ed254f] text-white border-[#2d374a]/35 font-extrabold cursor-pointer disabled:opacity-60 ${
            compact
              ? 'px-2.5 py-0.5 border text-[11px]'
              : 'px-3 py-1 border text-xs shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
          }`}
        >
          <span>{isDeleting ? 'Usuwanie...' : 'Usuń'}</span>
        </button>
        <button
          type="button"
          disabled={isDeleting}
          aria-label="Anuluj usuwanie"
          title="Anuluj"
          onClick={(e) => {
            e.stopPropagation()
            onCancelDelete()
          }}
          className={`inline-flex items-center justify-center rounded-full bg-white hover:bg-[#f9f9f9] border-[#2d374a]/35 text-[#2d374a] cursor-pointer ${
            compact ? 'w-6 h-6 border' : 'w-7 h-7 border'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      aria-label="Usuń kartę psa"
      title="Usuń kartę psa"
      onClick={(e) => {
        e.stopPropagation()
        onRequestDelete()
      }}
      className={`inline-flex items-center justify-center rounded-full bg-[#e6c6db]/80 hover:bg-[#ed254f] hover:text-white border-[#2d374a]/35 text-[#2d374a] cursor-pointer transition-colors ${
        compact ? 'w-7 h-7 border' : 'w-8 h-8 border shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
      }`}
    >
      <Trash2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    </button>
  )
}

function DogFormModal({
  editingDogId,
  formName,
  setFormName,
  formBreed,
  setFormBreed,
  formSize,
  setFormSize,
  formOwnerName,
  setFormOwnerName,
  formPhone,
  setFormPhone,
  formGeneralNotes,
  setFormGeneralNotes,
  dogFormError,
  savingDog,
  onClose,
  onSubmit,
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#2d374a]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dog-modal-title"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#2d374a]/18 shadow-[0_-4px_14px_rgba(45,55,74,0.14)] sm:shadow-[0_8px_24px_rgba(45,55,74,0.18)] max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="dog-modal-title" className="font-title text-2xl text-[#2d374a]">
            {editingDogId ? 'Edytuj dane psa' : 'Nowa karta psa'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="w-10 h-10 rounded-full bg-[#f9f9f9] border border-[#2d374a]/18 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5 text-[#2d374a]" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="dog-form-name"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Imię psa *
              </label>
              <input
                id="dog-form-name"
                type="text"
                required
                placeholder="np. Fafik"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="input-brutal !min-h-[44px]"
              />
            </div>

            <div>
              <label
                htmlFor="dog-form-breed"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Rasa
              </label>
              <BreedAutocomplete
                id="dog-form-breed"
                value={formBreed}
                onChange={setFormBreed}
                placeholder="np. Pudel Miniaturowy"
                className="!min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-sm text-[#2d374a] mb-2">
              Kategoria rozmiaru (S–XXL)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {DOG_SIZES.map((sz) => {
                const active = formSize === sz
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFormSize(sz)}
                    className={`min-h-[44px] rounded-[10px] border border-[#2d374a]/18 font-extrabold text-sm cursor-pointer transition-all ${
                      active
                        ? 'bg-[#f3e206] shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                        : 'bg-[#f9f9f9] hover:bg-[#c2e8fb]/40'
                    }`}
                  >
                    {sz}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="dog-form-owner"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Imię i nazwisko właściciela
              </label>
              <input
                id="dog-form-owner"
                type="text"
                placeholder="np. Anna Kowalska"
                value={formOwnerName}
                onChange={(e) => setFormOwnerName(e.target.value)}
                className="input-brutal !min-h-[44px]"
              />
            </div>

            <div>
              <label
                htmlFor="dog-form-phone"
                className="block font-bold text-sm text-[#2d374a] mb-1"
              >
                Telefon *
              </label>
              <input
                id="dog-form-phone"
                type="tel"
                inputMode="tel"
                required
                placeholder="np. 500 600 700"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                className="input-brutal !min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="dog-form-notes"
              className="block font-bold text-sm text-[#2d374a] mb-1"
            >
              Ogólna notatka o psie (charakter / alergie / ostrza)
            </label>
            <textarea
              id="dog-form-notes"
              rows={3}
              placeholder="np. Wrażliwy na suszarkę, ostrze 5mm na grzbiecie, alergia na kurczaka..."
              value={formGeneralNotes}
              onChange={(e) => setFormGeneralNotes(e.target.value)}
              className="input-brutal !min-h-[84px] py-2 resize-y"
            />
          </div>

          {dogFormError && (
            <div className="bg-[#ed254f] text-white border border-[#2d374a]/18 rounded-[12px] px-4 py-2.5 text-sm font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dogFormError}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary w-full sm:w-auto !min-h-[44px]"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={savingDog}
              className="btn w-full sm:w-auto !min-h-[44px]"
            >
              {savingDog
                ? 'Zapisywanie...'
                : editingDogId
                ? 'Zapisz zmiany'
                : 'Utwórz kartę psa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function DogTagsModal({
  dogName,
  activeTags,
  customTagInput,
  setCustomTagInput,
  savingTags,
  onToggleTag,
  onAddCustomTag,
  onClose,
}) {
  const predefinedSet = new Set(ALL_PREDEFINED_TAGS.map((t) => t.toLowerCase()))
  const customActiveTags = (activeTags || []).filter(
    (t) => !predefinedSet.has(String(t).trim().toLowerCase())
  )

  const isTagActive = (tag) =>
    (activeTags || []).some((t) => t.toLowerCase() === tag.toLowerCase())

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2d374a]/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dog-tags-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] border border-[#2d374a]/18 shadow-[0_-4px_14px_rgba(45,55,74,0.14)] sm:shadow-[0_8px_24px_rgba(45,55,74,0.18)] max-h-[85vh] overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="dog-tags-modal-title"
              className="font-title text-xl text-[#2d374a] leading-tight"
            >
              Tagi: {dogName}
            </h2>
            <p className="text-xs text-[#294156]/70 m-0 mt-0.5">
              Kliknij, aby włączyć lub wyłączyć tag
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="w-9 h-9 rounded-full bg-[#f9f9f9] border border-[#2d374a]/18 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-[#2d374a]" />
          </button>
        </div>

        <div className="space-y-3.5">
          {DOG_TAG_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1.5">
              <div className="text-xs font-bold text-[#294156]/80">{group.label}</div>
              <div className="flex flex-wrap gap-1.5">
                {group.tags.map((tag) => {
                  const active = isTagActive(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      disabled={savingTags}
                      onClick={() => onToggleTag(tag)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                        active
                          ? `${getDogTagPillStyle(tag)} ring-1 ring-[#2d374a]/35`
                          : 'bg-[#f8fafc] hover:bg-[#eef2f6] text-[#294156]/75 border border-[#2d374a]/12'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{tag}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          {customActiveTags.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#294156]/80">Własne tagi</div>
              <div className="flex flex-wrap gap-1.5">
                {customActiveTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={savingTags}
                    onClick={() => onToggleTag(tag)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${getDogTagPillStyle(tag)} ring-1 ring-[#2d374a]/35`}
                  >
                    <Check className="w-3 h-3 shrink-0" />
                    <span>{tag}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={onAddCustomTag} className="pt-1 flex items-center gap-2">
            <input
              type="text"
              placeholder="Wpisz własny tag..."
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
              className="flex-1 rounded-full border border-[#2d374a]/20 focus:border-[#2d374a]/40 focus:outline-none px-3.5 py-1.5 text-xs bg-white text-[#2d374a]"
            />
            <button
              type="submit"
              disabled={savingTags || !customTagInput.trim()}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 text-xs font-bold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Dodaj</span>
            </button>
          </form>
        </div>

        <div className="pt-1 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-[#2d374a] text-white text-xs font-bold cursor-pointer hover:opacity-90 transition-opacity"
          >
            Gotowe
          </button>
        </div>
      </div>
    </div>
  )
}
