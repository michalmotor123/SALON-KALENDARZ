import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { getFullCloudinaryPhotoUrl } from '../services/cloudinaryService'

const MIN_SCALE = 1
const MAX_SCALE = 4
const ZOOM_STEP = 0.5

function clampScale(value) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value))
}

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX
  const dy = touches[0].clientY - touches[1].clientY
  return Math.hypot(dx, dy)
}

export default function ImageLightbox({
  src,
  alt = 'Podgląd zdjęcia',
  images,
  initialIndex = 0,
  onClose,
}) {
  const normalizedImages =
    Array.isArray(images) && images.length > 0
      ? images
      : src
        ? [{ src, alt }]
        : []
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, normalizedImages.length - 1))
  )
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const dragStartRef = useRef(null)
  const pinchStartRef = useRef(null)
  const didDragRef = useRef(false)

  const hasMultiple = normalizedImages.length > 1
  const currentItem = normalizedImages[currentIndex] || normalizedImages[0]
  const activeAlt = currentItem?.alt || alt
  const fullUrl = getFullCloudinaryPhotoUrl(currentItem?.src || '')

  const resetZoom = useCallback(() => {
    setScale(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const goToPrev = useCallback(() => {
    if (!hasMultiple) return
    resetZoom()
    setCurrentIndex((prev) => (prev - 1 + normalizedImages.length) % normalizedImages.length)
  }, [hasMultiple, normalizedImages.length, resetZoom])

  const goToNext = useCallback(() => {
    if (!hasMultiple) return
    resetZoom()
    setCurrentIndex((prev) => (prev + 1) % normalizedImages.length)
  }, [hasMultiple, normalizedImages.length, resetZoom])

  const zoomIn = useCallback(() => {
    setScale((prev) => clampScale(Number((prev + ZOOM_STEP).toFixed(2))))
  }, [])

  const zoomOut = useCallback(() => {
    setScale((prev) => {
      const next = clampScale(Number((prev - ZOOM_STEP).toFixed(2)))
      if (next <= 1) {
        setPan({ x: 0, y: 0 })
      }
      return next
    })
  }, [])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        goToPrev()
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        goToNext()
      } else if (e.key === '+' || e.key === '=') {
        zoomIn()
      } else if (e.key === '-') {
        zoomOut()
      } else if (e.key === '0') {
        resetZoom()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, zoomIn, zoomOut, resetZoom, hasMultiple, goToPrev, goToNext])

  const handleWheel = (e) => {
    e.preventDefault()
    if (e.deltaY < 0) {
      zoomIn()
    } else {
      zoomOut()
    }
  }

  const handleMouseDown = (e) => {
    if (scale <= 1) return
    e.preventDefault()
    setIsDragging(true)
    didDragRef.current = false
    dragStartRef.current = {
      x: e.clientX - pan.x,
      y: e.clientY - pan.y,
    }
  }

  const handleMouseMove = (e) => {
    if (!isDragging || !dragStartRef.current) return
    didDragRef.current = true
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
    dragStartRef.current = null
  }

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        distance: getTouchDistance(e.touches),
        scale,
      }
      dragStartRef.current = null
      setIsDragging(false)
    } else if (e.touches.length === 1 && scale > 1) {
      const touch = e.touches[0]
      dragStartRef.current = {
        x: touch.clientX - pan.x,
        y: touch.clientY - pan.y,
      }
      didDragRef.current = false
      setIsDragging(true)
    }
  }

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const newDist = getTouchDistance(e.touches)
      const ratio = newDist / (pinchStartRef.current.distance || 1)
      const nextScale = clampScale(pinchStartRef.current.scale * ratio)
      setScale(nextScale)
      if (nextScale <= 1) {
        setPan({ x: 0, y: 0 })
      }
    } else if (e.touches.length === 1 && dragStartRef.current && scale > 1) {
      const touch = e.touches[0]
      didDragRef.current = true
      setPan({
        x: touch.clientX - dragStartRef.current.x,
        y: touch.clientY - dragStartRef.current.y,
      })
    }
  }

  const handleTouchEnd = (e) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null
    }
    if (e.touches.length === 0) {
      dragStartRef.current = null
      setIsDragging(false)
    }
  }

  const handleBackdropClick = (e) => {
    if (didDragRef.current) {
      didDragRef.current = false
      return
    }
    if (e.target === e.currentTarget) {
      onClose?.()
    }
  }

  const handleDoubleClick = (e) => {
    e.stopPropagation()
    if (scale > 1) {
      resetZoom()
    } else {
      setScale(2)
    }
  }

  if (!fullUrl) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeAlt}
      className="fixed inset-0 z-[100] bg-[#1a2230]/90 backdrop-blur-sm flex flex-col select-none"
    >
      {/* Górny pasek narzędzi */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-[#1a2230]/80 border-b border-white/15 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-white font-bold text-sm sm:text-base truncate">
            {activeAlt}
          </span>
          {hasMultiple && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-white/90 text-xs font-extrabold shrink-0 tabular-nums">
              {currentIndex + 1} / {normalizedImages.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={zoomOut}
            disabled={scale <= MIN_SCALE}
            aria-label="Pomniejsz"
            title="Pomniejsz (-)"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 cursor-pointer disabled:opacity-40"
          >
            <ZoomOut className="w-5 h-5" />
          </button>

          <span className="text-xs sm:text-sm font-extrabold text-white min-w-[46px] text-center">
            {Math.round(scale * 100)}%
          </span>

          <button
            type="button"
            onClick={zoomIn}
            disabled={scale >= MAX_SCALE}
            aria-label="Powiększ"
            title="Powiększ (+)"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 cursor-pointer disabled:opacity-40"
          >
            <ZoomIn className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={resetZoom}
            aria-label="Resetuj powiększenie 1:1"
            title="Resetuj (1:1)"
            className="inline-flex items-center gap-1 px-3 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>1:1</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij podgląd"
            title="Zamknij (Esc)"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#ed254f] hover:bg-[#d61d44] text-white border border-white/40 cursor-pointer ml-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Obszar podglądu zdjęcia */}
      <div
        onClick={handleBackdropClick}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: 'none' }}
        className={`relative flex-1 flex items-center justify-center overflow-hidden p-4 ${
          scale > 1
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : 'cursor-zoom-in'
        }`}
      >
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goToPrev()
              }}
              aria-label="Poprzednie zdjęcie"
              title="Poprzednie zdjęcie (←)"
              className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#1a2230]/70 hover:bg-[#1a2230]/95 text-white border border-white/25 shadow-lg cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goToNext()
              }}
              aria-label="Następne zdjęcie"
              title="Następne zdjęcie (→)"
              className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#1a2230]/70 hover:bg-[#1a2230]/95 text-white border border-white/25 shadow-lg cursor-pointer transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        <img
          src={fullUrl}
          alt={activeAlt}
          draggable={false}
          onDoubleClick={handleDoubleClick}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transition: isDragging || pinchStartRef.current ? 'none' : 'transform 120ms ease-out',
          }}
          className="max-w-full max-h-full object-contain rounded-[12px] shadow-2xl pointer-events-auto"
        />
      </div>
    </div>
  )
}
