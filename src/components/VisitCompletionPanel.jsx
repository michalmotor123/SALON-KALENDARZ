import { useEffect, useState } from 'react'
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Minus,
  Plus,
  Smartphone,
  StickyNote,
  Timer,
} from 'lucide-react'
import {
  computeElapsedMinutesNow,
  formatActualDurationHm,
  formatDurationDiff,
  getDiffBadgeClasses,
  getPlannedBookingMinutes,
} from './ActualDurationControl'
import VoiceDictationButton from './VoiceDictationButton'
import VisitPhotosSection from './VisitPhotosSection'
import { formatPriceDiff, getPriceDiffBadgeClasses } from '../constants/services'
import { getTodayDateStr } from '../utils/slots'

const PAYMENT_OPTIONS = [
  { value: 'gotówka', label: 'Gotówka', Icon: Banknote },
  { value: 'BLIK', label: 'BLIK', Icon: Smartphone },
  { value: 'karta', label: 'Karta', Icon: CreditCard },
]

/**
 * Compact visit completion summary panel with 4 fields:
 * 1. Actual grooming duration (-15 / +15 min + "Skończyłem teraz")
 * 2. Actual price (PLN) + quick payment method toggles (Gotówka / BLIK / Karta)
 * 3. Visit note with voice dictation
 * 4. "Zapisz podsumowanie" submit button
 */
export default function VisitCompletionPanel({
  booking,
  suggestedPrice = 0,
  dogName = '',
  onZoomImage,
  onSave,
}) {
  const plannedMinutes = getPlannedBookingMinutes(booking)
  const startTime = booking.startTime || booking.time || ''
  const isToday = booking.date === getTodayDateStr()

  const resolveInitialDuration = () => {
    const existing = Number(booking.actualDurationMinutes)
    if (Number.isFinite(existing) && existing > 0) return String(Math.round(existing))
    return String(plannedMinutes)
  }

  const resolveInitialPrice = () => {
    if (booking.actualPrice !== undefined && booking.actualPrice !== null && booking.actualPrice !== '') {
      const existing = Number(booking.actualPrice)
      if (Number.isFinite(existing) && existing >= 0) return String(existing)
    }
    return suggestedPrice > 0 ? String(suggestedPrice) : ''
  }

  const resolveInitialNote = () => booking.visitNote ?? booking.visitNotes ?? ''

  const [durationStr, setDurationStr] = useState(resolveInitialDuration)
  const [priceStr, setPriceStr] = useState(resolveInitialPrice)
  const [paymentMethod, setPaymentMethod] = useState(booking.paymentMethod || '')
  const [visitNote, setVisitNote] = useState(resolveInitialNote)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    setDurationStr(resolveInitialDuration())
    setPriceStr(resolveInitialPrice())
    setPaymentMethod(booking.paymentMethod || '')
    setVisitNote(resolveInitialNote())
  }, [
    booking.id,
    booking.actualDurationMinutes,
    booking.actualPrice,
    booking.paymentMethod,
    booking.visitNote,
    booking.visitNotes,
  ])

  const handleStepDuration = (delta) => {
    const current = Number(durationStr)
    const base = Number.isFinite(current) && current > 0 ? Math.round(current) : plannedMinutes
    const next = Math.min(720, Math.max(5, base + delta))
    setDurationStr(String(next))
    setErrorMsg('')
  }

  const handleFinishedNow = () => {
    if (!isToday || !startTime) return
    const elapsed = computeElapsedMinutesNow(startTime)
    setDurationStr(String(elapsed))
    setErrorMsg('')
  }

  const handleDictatedTranscript = (chunk) => {
    setVisitNote((prev) => {
      const trimmedPrev = (prev || '').trimEnd()
      if (!trimmedPrev) return chunk
      const needsSpace = !/[\s\n]$/.test(trimmedPrev)
      return `${trimmedPrev}${needsSpace ? ' ' : ''}${chunk}`
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setSavedMsg('')

    const parsedDuration = Number(durationStr)
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setErrorMsg('Podaj poprawny realny czas wizyty (w minutach).')
      return
    }

    let parsedPrice = null
    if (priceStr !== '') {
      const numPrice = Number(priceStr)
      if (!Number.isFinite(numPrice) || numPrice < 0) {
        setErrorMsg('Podaj poprawną kwotę (zł).')
        return
      }
      parsedPrice = Math.round(numPrice * 100) / 100
    }

    setSaving(true)
    try {
      await onSave({
        actualDurationMinutes: Math.round(parsedDuration),
        actualPrice: parsedPrice,
        paymentMethod: paymentMethod || null,
        visitNote: visitNote.trim(),
      })
      setSavedMsg('Zapisano podsumowanie!')
      setTimeout(() => setSavedMsg(''), 2500)
    } catch (err) {
      setErrorMsg(err?.message || 'Nie udało się zapisać podsumowania.')
    } finally {
      setSaving(false)
    }
  }

  const numericDuration = Number(durationStr)
  const hasValidDuration = Number.isFinite(numericDuration) && numericDuration > 0
  const previewDiff = hasValidDuration ? Math.round(numericDuration - plannedMinutes) : null

  const numericPrice = Number(priceStr)
  const hasValidPrice = priceStr !== '' && Number.isFinite(numericPrice) && numericPrice >= 0
  const previewPriceDiff =
    hasValidPrice && suggestedPrice > 0 ? Math.round(numericPrice - suggestedPrice) : null

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[14px] border border-emerald-500/35 bg-emerald-50/55 p-3 sm:p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#2d374a]">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Podsumowanie wizyty</span>
        </span>
        {savedMsg && (
          <span className="text-xs font-extrabold text-emerald-700">
            {savedMsg}
          </span>
        )}
      </div>

      {/* 1. Realny czas pielęgnacji */}
      <div className="bg-white/90 border border-[#2d374a]/15 rounded-[12px] p-2.5 sm:p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`completion-duration-${booking.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#294156]"
          >
            <Timer className="w-3.5 h-3.5 text-[#2d374a]" />
            <span>Realny czas pielęgnacji</span>
          </label>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#294156]/75 tabular-nums">
            <span>Plan: {formatActualDurationHm(plannedMinutes)}</span>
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
            onClick={() => handleStepDuration(-15)}
            className="inline-flex items-center gap-0.5 px-2.5 h-9 rounded-[8px] bg-[#f9f9f9] hover:bg-[#c2e8fb] border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors"
            title="Odejmij 15 minut"
          >
            <Minus className="w-3.5 h-3.5" />
            <span>15 min</span>
          </button>

          <div className="relative flex items-center">
            <input
              id={`completion-duration-${booking.id}`}
              type="number"
              min={1}
              max={720}
              step={1}
              value={durationStr}
              onChange={(e) => {
                setDurationStr(e.target.value)
                setErrorMsg('')
              }}
              className="w-22 h-9 rounded-[8px] border border-[#2d374a]/20 focus:border-[#2d374a]/45 focus:outline-none bg-white px-2 pr-8 text-xs font-extrabold text-[#2d374a] tabular-nums text-center"
            />
            <span className="absolute right-2 text-[11px] font-bold text-[#294156]/60 pointer-events-none">
              min
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleStepDuration(15)}
            className="inline-flex items-center gap-0.5 px-2.5 h-9 rounded-[8px] bg-[#f9f9f9] hover:bg-[#c2e8fb] border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer transition-colors"
            title="Dodaj 15 minut"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>15 min</span>
          </button>

          <button
            type="button"
            disabled={!isToday || !startTime}
            onClick={handleFinishedNow}
            title={
              isToday
                ? `Wylicz czas od ${startTime} do aktualnej godziny`
                : 'Dostępne tylko dla dzisiejszych wizyt'
            }
            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-[8px] bg-[#f3e206]/85 hover:bg-[#f3e206] disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 border border-[#2d374a]/20 text-xs font-extrabold text-[#2d374a] cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Skończyłem teraz</span>
          </button>
        </div>
      </div>

      {/* 2. Realna cena (zł) + płatność */}
      <div className="bg-white/90 border border-[#2d374a]/15 rounded-[12px] p-2.5 sm:p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`completion-price-${booking.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#294156]"
          >
            <Banknote className="w-3.5 h-3.5 text-[#2d374a]" />
            <span>Realna cena (zł)</span>
          </label>
          {suggestedPrice > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#294156]/70 tabular-nums">
              <span>Sugerowana: {suggestedPrice} zł</span>
              {previewPriceDiff !== null && previewPriceDiff !== 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full border font-extrabold ${getPriceDiffBadgeClasses(previewPriceDiff)}`}
                >
                  {formatPriceDiff(previewPriceDiff)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <input
              id={`completion-price-${booking.id}`}
              type="number"
              min={0}
              step={1}
              placeholder={suggestedPrice > 0 ? String(suggestedPrice) : '0'}
              value={priceStr}
              onChange={(e) => {
                setPriceStr(e.target.value)
                setErrorMsg('')
              }}
              className="w-28 h-9 rounded-[8px] border border-[#2d374a]/20 focus:border-[#2d374a]/45 focus:outline-none bg-white px-2.5 pr-7 text-sm font-extrabold text-[#2d374a] tabular-nums"
            />
            <span className="absolute right-2.5 text-xs font-bold text-[#294156]/60 pointer-events-none">
              zł
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Metoda płatności">
            {PAYMENT_OPTIONS.map(({ value, label, Icon }) => {
              const active = paymentMethod === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPaymentMethod(active ? '' : value)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-[8px] border text-xs font-extrabold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2d374a] text-white border-[#2d374a]'
                      : 'bg-[#f9f9f9] hover:bg-[#c2e8fb]/60 text-[#2d374a] border-[#2d374a]/20'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* 3. Jak przebiegła wizyta (notatka + dyktowanie głosem) */}
      <div className="bg-white/90 border border-[#2d374a]/15 rounded-[12px] p-2.5 sm:p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <label
            htmlFor={`completion-note-${booking.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#294156] pt-1"
          >
            <StickyNote className="w-3.5 h-3.5 text-[#2d374a]" />
            <span>Jak przebiegła wizyta (notatka)</span>
          </label>
          <VoiceDictationButton
            onTranscript={handleDictatedTranscript}
            disabled={saving}
          />
        </div>

        <textarea
          id={`completion-note-${booking.id}`}
          rows={2}
          placeholder="Krótka notatka z przebiegu wizyty (możesz podyktować głosem)..."
          value={visitNote}
          onChange={(e) => setVisitNote(e.target.value)}
          className="w-full rounded-[10px] border border-[#2d374a]/20 focus:border-[#2d374a]/45 focus:outline-none px-3 py-2 text-sm bg-white text-[#2d374a] resize-y min-h-[68px]"
        />
      </div>

      {/* 4. Zdjęcia z wizyty (Przed / Po) */}
      <VisitPhotosSection
        booking={booking}
        dogName={dogName}
        onZoomImage={onZoomImage}
      />

      {errorMsg && (
        <p className="text-xs font-bold text-[#ed254f] m-0">{errorMsg}</p>
      )}

      {/* 4. Przycisk Zapisz podsumowanie */}
      <div className="flex items-center justify-end">
        <button
          type="submit"
          disabled={saving}
          className="btn-base w-full sm:w-auto px-5 py-2.5 rounded-[12px] bg-[#b0ddd3] hover:bg-[#95d0c3] disabled:opacity-60 font-extrabold text-sm text-[#2d374a] shadow-[0_2px_8px_rgba(45,55,74,0.12)]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saving ? 'Zapisywanie...' : 'Zapisz podsumowanie'}</span>
        </button>
      </div>
    </form>
  )
}
