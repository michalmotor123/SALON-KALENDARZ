import { useRef, useState } from 'react'
import { Camera, ImagePlus, Loader2, X } from 'lucide-react'
import {
  getOptimizedDogPhotoUrl,
  uploadBookingPhoto,
} from '../services/cloudinaryService'
import { addBookingPhoto, removeBookingPhoto } from '../services/bookingService'

const PHOTO_SLOTS = [
  {
    kind: 'before',
    label: 'Przed',
    badgeClass: 'bg-[#f3e206]/45 border-[#2d374a]/20 text-[#2d374a]',
  },
  {
    kind: 'after',
    label: 'Po',
    badgeClass: 'bg-[#b0ddd3]/65 border-[#2d374a]/20 text-[#2d374a]',
  },
]

/**
 * Compact "Zdjęcia z wizyty" section with two side-by-side slots: Przed and Po.
 * Uploads directly to Cloudinary (max 1200px, quality 0.8) and persists URLs
 * in Firestore bookings (`photosBefore` / `photosAfter`).
 */
export default function VisitPhotosSection({
  booking,
  dogName = '',
  onZoomImage,
}) {
  const [uploadingKind, setUploadingKind] = useState('')
  const [deletingKey, setDeletingKey] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const cameraBeforeRef = useRef(null)
  const galleryBeforeRef = useRef(null)
  const cameraAfterRef = useRef(null)
  const galleryAfterRef = useRef(null)

  const inputRefs = {
    before: { camera: cameraBeforeRef, gallery: galleryBeforeRef },
    after: { camera: cameraAfterRef, gallery: galleryAfterRef },
  }

  const photosBefore = Array.isArray(booking?.photosBefore)
    ? booking.photosBefore.filter(Boolean)
    : []
  const photosAfter = Array.isArray(booking?.photosAfter)
    ? booking.photosAfter.filter(Boolean)
    : []

  const photosByKind = {
    before: photosBefore,
    after: photosAfter,
  }

  const displayDog = dogName || booking?.dogName || 'piesek'
  const allLightboxImages = [
    ...photosBefore.map((url, idx) => ({
      src: url,
      alt: `${displayDog} — Przed (${idx + 1})`,
    })),
    ...photosAfter.map((url, idx) => ({
      src: url,
      alt: `${displayDog} — Po (${idx + 1})`,
    })),
  ]

  const handleFilesSelected = async (kind, e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0 || !booking?.id) return

    setErrorMsg('')
    setUploadingKind(kind)
    try {
      for (const file of files) {
        const secureUrl = await uploadBookingPhoto(file)
        await addBookingPhoto(booking.id, kind, secureUrl)
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Nie udało się wysłać zdjęcia.')
    } finally {
      setUploadingKind('')
    }
  }

  const handleDeletePhoto = async (e, kind, url) => {
    e.stopPropagation()
    if (!booking?.id || !url) return

    const key = `${kind}:${url}`
    setErrorMsg('')
    setDeletingKey(key)
    try {
      await removeBookingPhoto(booking.id, kind, url)
    } catch (err) {
      setErrorMsg(err?.message || 'Nie udało się usunąć zdjęcia.')
    } finally {
      setDeletingKey('')
    }
  }

  const handleOpenLightbox = (e, kind, idxInKind) => {
    e.stopPropagation()
    if (!onZoomImage || allLightboxImages.length === 0) return
    const initialIndex =
      kind === 'before' ? idxInKind : photosBefore.length + idxInKind
    onZoomImage({
      images: allLightboxImages,
      initialIndex,
    })
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="bg-white/90 border border-[#2d374a]/15 rounded-[12px] p-2.5 sm:p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#294156]">
          <Camera className="w-3.5 h-3.5 text-[#2d374a] shrink-0" />
          <span>Zdjęcia z wizyty</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {PHOTO_SLOTS.map(({ kind, label, badgeClass }) => {
          const urls = photosByKind[kind]
          const isUploading = uploadingKind === kind
          const isBusy = Boolean(uploadingKind)
          const refs = inputRefs[kind]

          return (
            <div
              key={kind}
              className="rounded-[10px] border border-[#2d374a]/15 bg-[#f9f9f9]/85 p-2 space-y-2 min-w-0"
            >
              <input
                ref={refs.camera}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFilesSelected(kind, e)}
                className="hidden"
              />
              <input
                ref={refs.gallery}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleFilesSelected(kind, e)}
                className="hidden"
              />

              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${badgeClass}`}
                >
                  {label}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => {
                      e.stopPropagation()
                      refs.camera.current?.click()
                    }}
                    title={`Zrób zdjęcie (${label})`}
                    aria-label={`Zrób zdjęcie (${label})`}
                    className="w-7 h-7 rounded-[8px] bg-white hover:bg-[#f3e206] border border-[#2d374a]/20 flex items-center justify-center text-[#2d374a] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => {
                      e.stopPropagation()
                      refs.gallery.current?.click()
                    }}
                    title={`Dodaj z galerii (${label})`}
                    aria-label={`Dodaj z galerii (${label})`}
                    className="w-7 h-7 rounded-[8px] bg-white hover:bg-[#c2e8fb] border border-[#2d374a]/20 flex items-center justify-center text-[#2d374a] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {isUploading && (
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#294156] py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#2d374a]" />
                  <span>Wysyłanie...</span>
                </div>
              )}

              {urls.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {urls.map((url, idx) => {
                    const isDeleting = deletingKey === `${kind}:${url}`
                    return (
                      <div
                        key={`${kind}-${url}-${idx}`}
                        className="relative w-14 h-14 rounded-[9px] overflow-hidden border border-[#2d374a]/20 bg-white shadow-[0_2px_6px_rgba(45,55,74,0.12)] shrink-0 group"
                      >
                        <button
                          type="button"
                          onClick={(e) => handleOpenLightbox(e, kind, idx)}
                          title={`Powiększ zdjęcie (${label})`}
                          aria-label={`Powiększ zdjęcie ${label} ${idx + 1}`}
                          className="w-full h-full p-0 border-0 bg-transparent block cursor-pointer"
                        >
                          <img
                            src={getOptimizedDogPhotoUrl(
                              url,
                              'c_fill,w_160,h_160,q_auto,f_auto'
                            )}
                            alt={`${displayDog} — ${label} ${idx + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>

                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={(e) => handleDeletePhoto(e, kind, url)}
                          title={`Usuń zdjęcie (${label})`}
                          aria-label={`Usuń zdjęcie (${label})`}
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-white/95 hover:bg-[#ed254f] text-[#2d374a] hover:text-white border border-[#2d374a]/25 shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3 h-3 stroke-[2.5]" />
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ) : (
                !isUploading && (
                  <p className="text-[11px] font-medium text-[#294156]/55 m-0">
                    Brak zdjęć
                  </p>
                )
              )}
            </div>
          )
        })}
      </div>

      {errorMsg && (
        <p className="text-xs font-bold text-[#ed254f] m-0">{errorMsg}</p>
      )}
    </div>
  )
}
