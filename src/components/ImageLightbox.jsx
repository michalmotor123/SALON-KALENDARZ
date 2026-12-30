import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { getFullCloudinaryPhotoUrl } from '../services/cloudinaryService'

const MIN_SCALE = 1
const MAX_SCALE = 4
const SWIPE_THRESHOLD_PX = 50
const FLICK_THRESHOLD_PX = 25
const FLICK_MAX_MS = 250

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
  const [swipeOffset, setSwipeOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isSwiping, setIsSwiping] = useState(false)

  const containerRef = useRef(null)
  const dragStartRef = useRef(null)
  const swipeStartRef = useRef(null)
  const swipeOffsetRef = useRef(0)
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
    setSwipeOffset(0)
    swipeOffsetRef.current = 0
    setCurrentIndex((prev) => (prev - 1 + normalizedImages.length) % normalizedImages.length)
  }, [hasMultiple, normalizedImages.length, resetZoom])

  const goToNext = useCallback(() => {
    if (!hasMultiple) return
    resetZoom()
    setSwipeOffset(0)
    swipeOffsetRef.current = 0
    setCurrentIndex((prev) => (prev + 1) % normalizedImages.length)
  }, [hasMultiple, normalizedImages.length, resetZoom])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        goToPrev()
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        goToNext()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, hasMultiple, goToPrev, goToNext])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const handleWheel = (e) => {
      e.preventDefault()
      const factor = Math.min(1.35, Math.max(0.7, Math.exp(-e.deltaY * 0.002)))
      setScale((prev) => {
        const next = clampScale(Number((prev * factor).toFixed(3)))
        if (next <= 1) {
          setPan({ x: 0, y: 0 })
        }
        return next
      })
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [])

  const finishSwipe = () => {
    const dx = swipeOffsetRef.current
    const elapsed = swipeStartRef.current ? Date.now() - swipeStartRef.current.time : Infinity
    const isFlick = Math.abs(dx) > FLICK_THRESHOLD_PX && elapsed < FLICK_MAX_MS

    if (hasMultiple && (Math.abs(dx) > SWIPE_THRESHOLD_PX || isFlick)) {
      if (dx < 0) {
        goToNext()
      } else {
        goToPrev()
      }
    } else {
      setSwipeOffset(0)
      swipeOffsetRef.current = 0
    }

    swipeStartRef.current = null
    setIsSwiping(false)
  }

  const handleMouseDown = (e) => {
    if (e.button !== 0) return
    didDragRef.current = false

    if (scale > 1) {
      e.preventDefault()
      setIsDragging(true)
      dragStartRef.current = {
        x: e.clientX - pan.x,
        y: e.clientY - pan.y,
      }
    } else if (hasMultiple) {
      e.preventDefault()
      setIsSwiping(true)
      swipeStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() }
      swipeOffsetRef.current = 0
    }
  }

  const handleMouseMove = (e) => {
    if (isDragging && dragStartRef.current) {
      didDragRef.current = true
      setPan({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      })
    } else if (isSwiping && swipeStartRef.current) {
      const dx = e.clientX - swipeStartRef.current.x
      if (Math.abs(dx) > 5) {
        didDragRef.current = true
      }
      swipeOffsetRef.current = dx
      setSwipeOffset(dx)
    }
  }

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false)
      dragStartRef.current = null
    }
    if (isSwiping) {
      finishSwipe()
    }
  }

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        distance: getTouchDistance(e.touches),
        scale,
      }
      dragStartRef.current = null
      swipeStartRef.current = null
      swipeOffsetRef.current = 0
      setSwipeOffset(0)
      setIsDragging(false)
      setIsSwiping(false)
    } else if (e.touches.length === 1) {
      const touch = e.touches[0]
      didDragRef.current = false
      if (scale > 1) {
        dragStartRef.current = {
          x: touch.clientX - pan.x,
          y: touch.clientY - pan.y,
        }
        setIsDragging(true)
      } else if (hasMultiple) {
        swipeStartRef.current = {
          x: touch.clientX,
          y: touch.clientY,
          time: Date.now(),
        }
        swipeOffsetRef.current = 0
        setIsSwiping(true)
      }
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
    } else if (e.touches.length === 1 && swipeStartRef.current && scale <= 1) {
      const touch = e.touches[0]
      const dx = touch.clientX - swipeStartRef.current.x
      const dy = touch.clientY - swipeStartRef.current.y
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        didDragRef.current = true
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        swipeOffsetRef.current = dx
        setSwipeOffset(dx)
      }
    }
  }

  const handleTouchEnd = (e) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null
    }
    if (e.touches.length === 0) {
      dragStartRef.current = null
      setIsDragging(false)
      if (swipeStartRef.current) {
        finishSwipe()
      }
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

  const translateX = scale > 1 ? pan.x : swipeOffset
  const translateY = scale > 1 ? pan.y : 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeAlt}
      className="fixed inset-0 z-[100] bg-[#1a2230]/92 backdrop-blur-sm flex flex-col select-none"
    >
      {/* Minimalny górny pasek */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-[#1a2230]/75 border-b border-white/10 z-10">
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

        <button
          type="button"
          onClick={onClose}
          aria-label="Zamknij podgląd"
          title="Zamknij (Esc)"
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-[#ed254f] text-white border border-white/25 cursor-pointer transition-colors shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Obszar podglądu zdjęcia */}
      <div
        ref={containerRef}
        onClick={handleBackdropClick}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: 'none' }}
        className={`relative flex-1 flex items-center justify-center overflow-hidden p-3 sm:p-6 ${
          scale > 1
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : hasMultiple && isSwiping
              ? 'cursor-grabbing'
              : 'cursor-default'
        }`}
      >
        <img
          src={fullUrl}
          alt={activeAlt}
          draggable={false}
          onDoubleClick={handleDoubleClick}
          style={{
            transform: `translate(${translateX}px, ${translateY}px) scale(${scale})`,
            transition:
              isDragging || isSwiping || pinchStartRef.current
                ? 'none'
                : 'transform 180ms ease-out',
          }}
          className="max-w-full max-h-full object-contain rounded-[12px] shadow-2xl pointer-events-auto"
        />
      </div>
    </div>
  )
}
