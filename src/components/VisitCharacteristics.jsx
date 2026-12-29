import { Check, FileText } from 'lucide-react'

export function VisitCharacteristicsForm({
  visitNotes = '',
  onNotesChange,
  onSaveNotes,
  savingNotes = false,
  savedNotesMsg = '',
  showSaveButton = true,
  idPrefix = 'visit',
}) {
  return (
    <div className="bg-white border-2 border-[#2d374a]/30 rounded-[14px] p-3 sm:p-4 space-y-2">
      <div className="space-y-2">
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
