import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { getFullCloudinaryPhotoUrl } from '../services/cloudinaryService'

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 0.15

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val))
}

function getPointerDistance(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y)
}

export default function PhotoCropModal({
  src,
  alt = 'Kadrowanie miniaturki',
  initialCrop = null,
  onSave,
  onClose,
}) {
  const frameRef = useRef(null)
  const pointersRef = useRef(new Map())
  const dragLastRef = useRef(null)
  const pinchStartRef = useRef(null)

  const [frameSize, setFrameSize] = useState(300)
  const [naturalSize, setNaturalSize] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const fullUrl = getFullCloudinaryPhotoUrl(src || '')

  // Measure responsive square frame size
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0) {
        setFrameSize(rect.width)
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, saving])

  const getBounds = useCallback(
    (z, nat = naturalSize, fSize = frameSize) => {
      if (!nat || !nat.width || !nat.height || !fSize) {
        return { baseScale: 1, scale: 1, dispW: fSize, dispH: fSize, maxPanX: 0, maxPanY: 0 }
      }
      const baseScale = fSize / Math.min(nat.width, nat.height)
      const scale = baseScale * z
      const dispW = nat.width * scale
      const dispH = nat.height * scale
      const maxPanX = Math.max(0, (dispW - fSize) / 2)
      const maxPanY = Math.max(0, (dispH - fSize) / 2)
      return { baseScale, scale, dispW, dispH, maxPanX, maxPanY }
    },
    [naturalSize, frameSize]
  )

  const clampPan = useCallback(
    (nextPan, z, nat = naturalSize, fSize = frameSize) => {
      const { maxPanX, maxPanY } = getBounds(z, nat, fSize)
      return {
        x: clamp(nextPan.x, -maxPanX, maxPanX),
        y: clamp(nextPan.y, -maxPanY, maxPanY),
      }
    },
    [getBounds, naturalSize, frameSize]
  )

  const applyZoom = useCallback(
    (nextZoomRaw) => {
      const nextZoom = clamp(Number(nextZoomRaw.toFixed(3)), MIN_ZOOM, MAX_ZOOM)
      setZoom((prevZoom) => {
        const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1
        setPan((prevPan) =>
          clampPan({ x: prevPan.x * ratio, y: prevPan.y * ratio }, nextZoom)
        )
        return nextZoom
      })
    },
    [clampPan]
  )

  // Wheel zoom on the crop frame
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const handleWheel = (e) => {
      e.preventDefault()
      const factor = Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * 0.002)))
      setZoom((prevZoom) => {
        const nextZoom = clamp(Number((prevZoom * factor).toFixed(3)), MIN_ZOOM, MAX_ZOOM)
        const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1
        setPan((prevPan) =>
          clampPan({ x: prevPan.x * ratio, y: prevPan.y * ratio }, nextZoom)
        )
        return nextZoom
      })
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [clampPan])

  const handleImageLoad = (e) => {
    const natW = e.currentTarget.naturalWidth
    const natH = e.currentTarget.naturalHeight
    if (!natW || !natH) return
    const nat = { width: natW, height: natH }
    setNaturalSize(nat)
    setLoadError(false)

    if (
      initialCrop &&
      Number.isFinite(initialCrop.x) &&
      Number.isFinite(initialCrop.y) &&
      initialCrop.width > 0
    ) {
      const minSide = Math.min(natW, natH)
      const initZoom = clamp(minSide / initialCrop.width, MIN_ZOOM, MAX_ZOOM)
      const { scale, dispW, dispH, maxPanX, maxPanY } = getBounds(initZoom, nat, frameSize)
      const imgLeft = -initialCrop.x * scale
      const imgTop = -initialCrop.y * scale
      const initPanX = clamp(imgLeft - (frameSize / 2 - dispW / 2), -maxPanX, maxPanX)
      const initPanY = clamp(imgTop - (frameSize / 2 - dispH / 2), -maxPanY, maxPanY)
      setZoom(initZoom)
      setPan({ x: initPanX, y: initPanY })
    } else {
      setZoom(1)
      setPan({ x: 0, y: 0 })
    }
  }

  const handlePointerDown = (e) => {
    if (!naturalSize) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 1) {
      dragLastRef.current = { x: e.clientX, y: e.clientY }
      pinchStartRef.current = null
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values())
      pinchStartRef.current = {
        dist: getPointerDistance(pts[0], pts[1]),
        zoom,
      }
      dragLastRef.current = null
    }
  }

  const handlePointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values())
      const dist = getPointerDistance(pts[0], pts[1])
      if (pinchStartRef.current.dist > 0) {
        const nextZoom = clamp(
          Number(((pinchStartRef.current.zoom * dist) / pinchStartRef.current.dist).toFixed(3)),
          MIN_ZOOM,
          MAX_ZOOM
        )
        setZoom((prevZoom) => {
          const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1
          setPan((prevPan) =>
            clampPan({ x: prevPan.x * ratio, y: prevPan.y * ratio }, nextZoom)
          )
          return nextZoom
        })
      }
    } else if (pointersRef.current.size === 1 && dragLastRef.current) {
      const dx = e.clientX - dragLastRef.current.x
      const dy = e.clientY - dragLastRef.current.y
      dragLastRef.current = { x: e.clientX, y: e.clientY }
      setPan((prevPan) => clampPan({ x: prevPan.x + dx, y: prevPan.y + dy }, zoom))
    }
  }

  const handlePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0]
      dragLastRef.current = { x: remaining.x, y: remaining.y }
      pinchStartRef.current = null
    } else {
      dragLastRef.current = null
      pinchStartRef.current = null
    }
  }

  const handleReset = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleSave = async () => {
    if (!naturalSize || saving) return
    const { scale, dispW, dispH } = getBounds(zoom)
    const imgLeft = frameSize / 2 - dispW / 2 + pan.x
    const imgTop = frameSize / 2 - dispH / 2 + pan.y

    const maxCropSize = Math.min(naturalSize.width, naturalSize.height)
    const cropSize = clamp(Math.round(frameSize / scale), 1, maxCropSize)
    const cropX = clamp(Math.round(-imgLeft / scale), 0, naturalSize.width - cropSize)
    const cropY = clamp(Math.round(-imgTop / scale), 0, naturalSize.height - cropSize)

    setSaving(true)
    try {
      await onSave?.({
        x: cropX,
        y: cropY,
        width: cropSize,
        height: cropSize,
      })
    } finally {
      setSaving(false)
    }
  }

  const { dispW, dispH } = getBounds(zoom)

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2d374a]/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => {
        if (!saving) onClose?.()
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Kadrowanie miniaturki"
    >
      <div
        className="w-full max-w-[400px] bg-white border border-[#2d374a]/20 rounded-[22px] shadow-[0_12px_36px_rgba(45,55,74,0.28)] p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#2d374a] leading-tight">
              Kadrowanie miniaturki
            </h3>
            <p className="text-xs font-semibold text-[#294156]/80 mt-0.5">
              Przesuń i powiększ zdjęcie, aby ustawić kadr w kółku
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => onClose?.()}
            aria-label="Zamknij"
            className="w-8 h-8 rounded-full bg-[#f9f9f9] hover:bg-[#e6c6db] border border-[#2d374a]/15 flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crop viewport */}
        <div className="flex justify-center">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-[min(74vw,320px)] h-[min(74vw,320px)] rounded-[16px] overflow-hidden bg-[#1e2634] border border-[#2d374a]/25 select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {loadError ? (
              <div className="w-full h-full flex items-center justify-center text-center px-4 text-xs font-bold text-white/80">
                Nie udało się wczytać zdjęcia do kadrowania.
              </div>
            ) : (
              <img
                src={fullUrl}
                alt={alt}
                onLoad={handleImageLoad}
                onError={() => setLoadError(true)}
                draggable={false}
                style={
                  naturalSize
                    ? {
                        width: `${dispW}px`,
                        height: `${dispH}px`,
                        left: `${frameSize / 2 - dispW / 2 + pan.x}px`,
                        top: `${frameSize / 2 - dispH / 2 + pan.y}px`,
                      }
                    : { opacity: 0 }
                }
                className="absolute max-w-none max-h-none pointer-events-none select-none"
              />
            )}

            {!naturalSize && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-white/80" />
              </div>
            )}

            {/* Circular cutout mask */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none rounded-full border-2 border-white/90 shadow-[0_0_0_9999px_rgba(30,38,52,0.58)]"
            />
          </div>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-2.5 px-1">
          <button
            type="button"
            disabled={!naturalSize || zoom <= MIN_ZOOM || saving}
            onClick={() => applyZoom(zoom - ZOOM_STEP)}
            aria-label="Oddal"
            className="w-8 h-8 rounded-full bg-[#f9f9f9] hover:bg-[#c2e8fb] border border-[#2d374a]/18 flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.02}
            value={zoom}
            disabled={!naturalSize || saving}
            onChange={(e) => applyZoom(parseFloat(e.target.value))}
            aria-label="Powiększenie miniaturki"
            className="w-full accent-[#2d374a] cursor-pointer"
          />

          <button
            type="button"
            disabled={!naturalSize || zoom >= MAX_ZOOM || saving}
            onClick={() => applyZoom(zoom + ZOOM_STEP)}
            aria-label="Przybliż"
            className="w-8 h-8 rounded-full bg-[#f9f9f9] hover:bg-[#c2e8fb] border border-[#2d374a]/18 flex items-center justify-center text-[#2d374a] transition-colors cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={!naturalSize || saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] bg-[#f9f9f9] hover:bg-[#c2e8fb]/50 border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetuj</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => onClose?.()}
              className="px-3.5 py-2 rounded-[12px] bg-white hover:bg-[#f9f9f9] border border-[#2d374a]/18 text-xs sm:text-sm font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-50"
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={!naturalSize || saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#f3e206] hover:bg-[#e5d505] border border-[#2d374a]/25 shadow-[0_2px_6px_rgba(45,55,74,0.14)] text-xs sm:text-sm font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4 stroke-[2.5]" />
              )}
              <span>{saving ? 'Zapisywanie...' : 'Zapisz kadr'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
