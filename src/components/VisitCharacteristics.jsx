import { useState } from 'react'
import { Check, Edit3, StickyNote } from 'lucide-react'

export function VisitCharacteristicsForm({
  visitNotes = '',
  onNotesChange,
  onSaveNotes,
  savingNotes = false,
  savedNotesMsg = '',
  showSaveButton = true,
  idPrefix = 'visit',
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draftBeforeEdit, setDraftBeforeEdit] = useState('')

  const handleStartEdit = () => {
    setDraftBeforeEdit(visitNotes || '')
    setIsEditing(true)
  }

  const handleCancel = () => {
    if (onNotesChange) {
      onNotesChange(draftBeforeEdit)
    }
    setIsEditing(false)
  }

  const handleSave = async () => {
    if (onSaveNotes) {
      await onSaveNotes()
    }
    setIsEditing(false)
  }

  if (showSaveButton && !isEditing) {
    if ((visitNotes || '').trim()) {
      return (
        <div className="rounded-[14px] border border-[#2d374a]/15 bg-[#f9f9f9]/70 px-3.5 py-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <StickyNote className="w-3.5 h-3.5 shrink-0 text-[#294156]/55 mt-1" />
              <p className="text-sm text-[#2d374a] whitespace-pre-wrap break-words m-0 leading-relaxed min-w-0">
                {visitNotes}
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartEdit}
              title="Edytuj notatkę z wizyty"
              aria-label="Edytuj notatkę z wizyty"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-[#294156]/65 hover:text-[#2d374a] hover:bg-[#c2e8fb]/40 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edytuj</span>
            </button>
          </div>
          {savedNotesMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 mt-1">
              <Check className="w-3.5 h-3.5" />
              <span>{savedNotesMsg}</span>
            </span>
          )}
        </div>
      )
    }

    return (
      <button
        type="button"
        onClick={handleStartEdit}
        className="w-full text-left flex items-center gap-2 px-3.5 py-2.5 rounded-[14px] border border-dashed border-[#2d374a]/20 bg-[#f9f9f9]/60 hover:bg-[#f9f9f9] hover:border-[#2d374a]/20 text-xs sm:text-sm font-medium text-[#294156]/70 transition-colors cursor-pointer"
      >
        <StickyNote className="w-4 h-4 shrink-0 opacity-60" />
        <span>Dodaj notatkę z wizyty (zachowanie, kosmetyki, ostrza...)</span>
      </button>
    )
  }

  return (
    <div className="bg-[#f9f9f9]/80 border border-[#2d374a]/15 rounded-[14px] p-3 space-y-2">
      <label
        htmlFor={`${idPrefix}-notes`}
        className="flex items-center gap-1.5 text-xs font-extrabold text-[#294156]"
      >
        <StickyNote className="w-3.5 h-3.5 opacity-75" />
        <span>Notatka z wizyty</span>
      </label>
      <textarea
        id={`${idPrefix}-notes`}
        rows={showSaveButton ? 3 : 2}
        autoFocus={showSaveButton}
        placeholder="Jak pies się zachowywał, jakich kosmetyków/ostrzy użyłem, uwagi na przyszłość..."
        value={visitNotes}
        onChange={(e) => onNotesChange(e.target.value)}
        className="w-full rounded-[10px] border border-[#2d374a]/15 focus:border-[#2d374a]/35 focus:outline-none px-3 py-2 text-sm bg-white text-[#2d374a] resize-y min-h-[72px]"
      />

      {showSaveButton && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={savingNotes}
            onClick={handleCancel}
            className="px-3 py-1.5 rounded-full text-xs font-bold text-[#294156] hover:bg-[#2d374a]/10 transition-colors cursor-pointer"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={savingNotes}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#c2e8fb] hover:bg-[#b0ddd3] border border-[#2d374a]/18 text-xs font-extrabold text-[#2d374a] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{savingNotes ? 'Zapisywanie...' : 'Zapisz'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
