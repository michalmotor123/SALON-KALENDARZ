import { AlertTriangle, Bug, Check, FileText, Scissors } from 'lucide-react'

export const DEFAULT_VISIT_FLAGS = {
  severeMatting: false,
  shortCutConsent: false,
  fleasTicks: false,
}

export const VISIT_FLAG_ITEMS = [
  {
    key: 'severeMatting',
    label: 'Silne skołtunienie (uszy/pachy/portki)',
    shortLabel: 'Silne skołtunienie',
    badgeClass: 'bg-orange-500 text-white border-[#2d374a]',
    activeBg: 'bg-orange-100 border-orange-600',
    Icon: AlertTriangle,
  },
  {
    key: 'shortCutConsent',
    label: 'Zgoda na skrócenie bez rozczesywania',
    shortLabel: 'Zgoda na skrócenie',
    badgeClass: 'bg-amber-400 text-[#2d374a] border-[#2d374a]',
    activeBg: 'bg-amber-100 border-amber-600',
    Icon: Scissors,
  },
  {
    key: 'fleasTicks',
    label: 'Zauważone pchły/kleszcze',
    shortLabel: 'Pchły / kleszcze',
    badgeClass: 'bg-[#ed254f] text-white border-[#2d374a]',
    activeBg: 'bg-rose-100 border-[#ed254f]',
    Icon: Bug,
  },
]

export function hasAnyVisitFlag(visitFlags) {
  if (!visitFlags) return false
  return Boolean(
    visitFlags.severeMatting || visitFlags.shortCutConsent || visitFlags.fleasTicks
  )
}

export function VisitFlagBadges({ visitFlags }) {
  if (!hasAnyVisitFlag(visitFlags)) return null

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {VISIT_FLAG_ITEMS.map(({ key, shortLabel, badgeClass, Icon }) => {
        if (!visitFlags?.[key]) return null
        return (
          <span
            key={key}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-2 text-xs font-extrabold shadow-[2px_2px_0_#2d374a] ${badgeClass}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{shortLabel}</span>
          </span>
        )
      })}
    </div>
  )
}

export function VisitCharacteristicsForm({
  flags = DEFAULT_VISIT_FLAGS,
  visitNotes = '',
  onFlagToggle,
  onNotesChange,
  onSaveNotes,
  savingNotes = false,
  savedNotesMsg = '',
  savingFlagKey = null,
  showSaveButton = true,
  idPrefix = 'visit',
}) {
  return (
    <div className="bg-white border-2 border-[#2d374a]/30 rounded-[14px] p-3 sm:p-4 space-y-3">
      <p className="font-bold text-xs sm:text-sm text-[#2d374a] uppercase tracking-wide m-0">
        Charakterystyka wizyty
      </p>

      <div className="space-y-2">
        {VISIT_FLAG_ITEMS.map(({ key, label, activeBg }) => {
          const checked = Boolean(flags?.[key])
          const isSavingThis = savingFlagKey === key
          return (
            <label
              key={key}
              className={`flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-[10px] border-2 cursor-pointer transition-colors select-none ${
                checked
                  ? activeBg
                  : 'bg-[#f9f9f9] border-[#2d374a]/25 hover:border-[#2d374a]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={isSavingThis}
                onChange={(e) => onFlagToggle(key, e.target.checked)}
                className="w-5 h-5 accent-[#2d374a] rounded cursor-pointer shrink-0"
              />
              <span className="text-sm font-bold text-[#2d374a] leading-snug flex-1">
                {label}
              </span>
              {isSavingThis && (
                <span className="text-[11px] font-bold text-[#294156]">
                  Zapis...
                </span>
              )}
            </label>
          )
        })}
      </div>

      <div className="space-y-2 pt-1">
        <label
          htmlFor={`${idPrefix}-notes`}
          className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-[#2d374a]"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Notatka z wizyty</span>
        </label>
        <textarea
          id={`${idPrefix}-notes`}
          rows={2}
          placeholder="Jak pies się zachowywał, jakich kosmetyków/ostrzy użyłem, uwagi na przyszłość..."
          value={visitNotes}
          onChange={(e) => onNotesChange(e.target.value)}
          className="input-brutal !min-h-[76px] py-2 resize-y text-sm"
        />

        {showSaveButton && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-h-[20px]">
              {savedNotesMsg && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  <span>{savedNotesMsg}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={savingNotes}
              onClick={onSaveNotes}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[10px] bg-[#b0ddd3] hover:bg-[#9ed3c7] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] font-bold text-sm text-[#2d374a] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{savingNotes ? 'Zapisywanie...' : 'Zapisz notatkę'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
