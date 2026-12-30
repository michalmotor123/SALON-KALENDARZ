import { useEffect, useState } from 'react'
import { Check, Clock, Minus, Plus, RotateCcw, Timer } from 'lucide-react'
import { SERVICES } from '../constants/services'
import { getTodayDateStr, timeToMinutes } from '../utils/slots'

/**
 * Formats minutes into a compact Polish duration label, e.g. "1h 30m", "2h", "45 min".
 */
export function formatActualDurationHm(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

/**
 * Formats signed minute difference, e.g. "-30 min", "+15 min", "0 min".
 */
export function formatDurationDiff(diffMinutes) {
  const diff = Math.round(Number(diffMinutes) || 0)
  if (diff > 0) return `+${diff} min`
  if (diff < 0) return `-${Math.abs(diff)} min`
  return '0 min'
}

/**
 * Returns Tailwind classes for a duration difference badge/text:
 * green when faster (< 0), red when longer (> 0), gray when equal (0).
 */
export function getDiffBadgeClasses(diffMinutes) {
  const diff = Math.round(Number(diffMinutes) || 0)
  if (diff < 0) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300'
  }
  if (diff > 0) {
    return 'bg-rose-100 text-rose-800 border-rose-300'
  }
  return 'bg-slate-100 text-slate-700 border-slate-300'
}

export function getDiffTextClasses(diffMinutes) {
  const diff = Math.round(Number(diffMinutes) || 0)
  if (diff < 0) return 'text-emerald-700'
  if (diff > 0) return 'text-rose-700'
  return 'text-slate-600'
}

/**
 * Resolves the planned duration in minutes for a booking without modifying it.
 */
export function getPlannedBookingMinutes(booking) {
  if (!booking) return 150
  const explicit = Number(booking.durationMinutes)
  if (Number.isFinite(explicit) && explicit > 0) return explicit

  const startStr = booking.startTime || booking.time
  if (startStr && booking.endTime) {
    const diff = timeToMinutes(booking.endTime) - timeToMinutes(startStr)
    if (diff > 0) return diff
  }

  const srv = SERVICES.find(
    (s) =>
      (booking.serviceId && s.id === booking.serviceId) ||
      (booking.serviceName && s.name === booking.serviceName)
  )
  return srv?.durationMinutes || 150
}

/**
 * Computes elapsed minutes between booking startTime and current local time (min 1).
 */
export function computeElapsedMinutesNow(startTime) {
  const startMin = timeToMinutes(startTime)
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  return Math.max(1, nowMin - startMin)
}

/**
 * Subtle pill displaying saved actual duration and colored difference vs planned duration.
 */
export function ActualDurationBadge({
  plannedMinutes,
  actualMinutes,
  className = '',
}) {
  const actual = Number(actualMinutes)
  if (!Number.isFinite(actual) || actual <= 0) return null

  const planned = Number(plannedMinutes) > 0 ? Number(plannedMinutes) : actual
  const diff = Math.round(actual - planned)

  return (
    <span
      title={`Zaplanowano: ${formatActualDurationHm(planned)} · Realnie: ${formatActualDurationHm(actual)}`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-[#2d374a]/18 text-xs font-bold text-[#2d374a] tabular-nums ${className}`}
    >
      <Timer className="w-3.5 h-3.5 shrink-0 text-[#294156]/75" />
      <span>Realnie: {formatActualDurationHm(actual)}</span>
      <span
        className={`px-1.5 py-0.2 rounded-full border text-[11px] font-extrabold ${getDiffBadgeClasses(diff)}`}
      >
        {formatDurationDiff(diff)}
      </span>
    </span>
  )
}

/**
 * Compact control for entering/updating actualDurationMinutes.
 * Supports two modes:
 * - "inline": manages draft locally and saves via async `onSave(minutesOrNull)`
 * - "form": controlled via `value` and `onChange(minutesOrEmptyString)`
 */
export default function ActualDurationControl({
  bookingDate,
  startTime,
  plannedMinutes = 150,
  actualMinutes = null,
  value,
  onChange,
  onSave,
  mode = 'inline',
  idPrefix = 'actual-duration',
}) {
  const safePlanned = Math.max(1, Math.round(Number(plannedMinutes) || 150))
  const isToday = bookingDate === getTodayDateStr()

  const [draft, setDraft] = useState(() => {
    if (mode === 'form') {
      return value !== undefined && value !== null && value !== '' ? String(value) : ''
    }
    return Number(actualMinutes) > 0 ? String(Math.round(Number(actualMinutes))) : String(safePlanned)
  })
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (mode === 'form') {
      setDraft(value !== undefined && value !== null && value !== '' ? String(value) : '')
    }
  }, [mode, value])

  useEffect(() => {
    if (mode === 'inline') {
      setDraft(
        Number(actualMinutes) > 0
          ? String(Math.round(Number(actualMinutes)))
          : String(safePlanned)
      )
    }
  }, [mode, actualMinutes, safePlanned])

  const getCurrentNumericOrPlanned = () => {
    const parsed = Number(draft)
    if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed)
    return safePlanned
  }

  const updateValue = (nextValStr) => {
    setDraft(nextValStr)
    setErrorMsg('')
    if (mode === 'form' && onChange) {
      if (nextValStr === '') {
        onChange('')
      } else {
        const parsed = Math.round(Number(nextValStr))
        onChange(Number.isFinite(parsed) && parsed > 0 ? parsed : '')
      }
    }
  }

  const handleStep = (delta) => {
    const base =
      draft === '' && mode === 'form' ? safePlanned : getCurrentNumericOrPlanned()
    const next = Math.min(720, Math.max(5, base + delta))
    updateValue(String(next))
  }

  const handleSaveNow = async () => {
    if (!isToday) return
    const elapsed = computeElapsedMinutesNow(startTime)
    updateValue(String(elapsed))

    if (mode === 'inline' && onSave) {
      await triggerSave(elapsed)
    }
  }

  const triggerSave = async (overrideMinutes) => {
    if (!onSave) return
    const target =
      overrideMinutes !== undefined ? overrideMinutes : Number(draft)
    if (target !== null && (!Number.isFinite(target) || target <= 0)) {
      setErrorMsg('Podaj dodatnią liczbę minut.')
      return
    }

    setSaving(true)
    setErrorMsg('')
    try {
      await onSave(target === null ? null : Math.round(target))
      setSavedMsg(target === null ? 'Wyczyszczono' : 'Zapisano!')
      setTimeout(() => setSavedMsg(''), 2200)
    } catch (err) {
      setErrorMsg(err?.message || 'Nie udało się zapisać czasu.')
    } finally {
      setSaving(false)
    }
  }

  const numericDraft = Number(draft)
  const hasValidDraft = Number.isFinite(numericDraft) && numericDraft > 0
  const previewDiff = hasValidDraft ? Math.round(numericDraft - safePlanned) : null

  return (
    <div className="bg-[#f9f9f9]/90 border border-[#2d374a]/18 rounded-[12px] p-2.5 sm:p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={`${idPrefix}-input`}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#294156]"
        >
          <Timer className="w-3.5 h-3.5 text-[#2d374a]" />
          <span>Realny czas pielęgnacji</span>
        </label>

        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#294156]/75 tabular-nums">
          <span>Plan: {formatActualDurationHm(safePlanned)}</span>
          {previewDiff !== null && (
            <span
              className={`px-1.5 py-0.2 rounded-full border font-extrabold ${getDiffBadgeClasses(previewDiff)}`}
            >
              {formatDurationDiff(previewDiff)}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleStep(-15)}
          className="inline-flex items-center gap-0.5 px-2.5 h-8 rounded-[8px] bg-white hover:bg-[#c2e8fb] border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors"
          title="Odejmij 15 minut"
        >
          <Minus className="w-3 h-3" />
          <span>15 min</span>
        </button>

        <div className="relative flex items-center">
          <input
            id={`${idPrefix}-input`}
            type="number"
            min={1}
            max={720}
            step={1}
            placeholder={String(safePlanned)}
            value={draft}
            onChange={(e) => updateValue(e.target.value)}
            className="w-20 h-8 rounded-[8px] border border-[#2d374a]/20 focus:border-[#2d374a]/45 focus:outline-none bg-white px-2 pr-8 text-xs font-extrabold text-[#2d374a] tabular-nums text-center"
          />
          <span className="absolute right-2 text-[11px] font-bold text-[#294156]/60 pointer-events-none">
            min
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleStep(15)}
          className="inline-flex items-center gap-0.5 px-2.5 h-8 rounded-[8px] bg-white hover:bg-[#c2e8fb] border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors"
          title="Dodaj 15 minut"
        >
          <Plus className="w-3 h-3" />
          <span>15 min</span>
        </button>

        <button
          type="button"
          disabled={!isToday || saving}
          onClick={handleSaveNow}
          title={
            isToday
              ? 'Oblicz czas od godziny rozpoczęcia wizyty do teraz i zapisz'
              : 'Przycisk „Zapisz (teraz)” działa tylko dla dzisiejszych wizyt'
          }
          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[8px] bg-[#f3e206]/85 hover:bg-[#f3e206] disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>Zapisz (teraz)</span>
        </button>

        {mode === 'inline' && (
          <button
            type="button"
            disabled={saving || !hasValidDraft}
            onClick={() => triggerSave()}
            className="inline-flex items-center gap-1 px-3 h-8 rounded-[8px] bg-[#b0ddd3] hover:bg-[#95d0c3] disabled:opacity-55 border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{saving ? 'Zapisywanie...' : 'Zapisz'}</span>
          </button>
        )}

        {((mode === 'inline' && Number(actualMinutes) > 0) ||
          (mode === 'form' && draft !== '')) && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (mode === 'form') {
                updateValue('')
              } else {
                triggerSave(null)
              }
            }}
            title="Usuń zapisany realny czas"
            className="inline-flex items-center gap-1 px-2 h-8 rounded-[8px] bg-white hover:bg-rose-50 border border-[#2d374a]/15 hover:border-rose-300 text-[11px] font-bold text-[#294156]/75 hover:text-rose-700 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>Wyczyść</span>
          </button>
        )}

        {savedMsg && (
          <span className="text-xs font-extrabold text-emerald-700 ml-1">
            {savedMsg}
          </span>
        )}
      </div>

      {errorMsg && (
        <p className="text-xs font-bold text-[#ed254f]">{errorMsg}</p>
      )}
    </div>
  )
}
