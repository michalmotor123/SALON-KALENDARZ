import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { getTodayDateStr } from '../utils/slots'

const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

function parseDateParts(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  return { year: y, month: m - 1, day: d }
}

function toDateStr(year, monthIndex, day) {
  const dt = new Date(year, monthIndex, day)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDisplayDate(dateStr) {
  const parts = parseDateParts(dateStr)
  if (!parts) return 'Wybierz datę'
  return `${String(parts.day).padStart(2, '0')}.${String(parts.month + 1).padStart(2, '0')}.${parts.year}`
}

/**
 * Neo-brutalistyczny wybór daty (kalendarz miesięczny w stylu TimePickera).
 */
export default function DatePicker({
  id,
  value = '',
  onChange,
  className = '',
  align = 'left',
  compact = false,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const todayStr = getTodayDateStr()
  const initialParts = parseDateParts(value) || parseDateParts(todayStr)
  const [viewYear, setViewYear] = useState(initialParts.year)
  const [viewMonth, setViewMonth] = useState(initialParts.month)

  useEffect(() => {
    if (!open) return

    const parts = parseDateParts(value) || parseDateParts(getTodayDateStr())
    if (parts) {
      setViewYear(parts.year)
      setViewMonth(parts.month)
    }

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, value])

  const monthTitle = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('pl-PL', {
      month: 'long',
      year: 'numeric',
    })
  }, [viewYear, viewMonth])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const startOffset = (firstDay.getDay() + 6) % 7 // Poniedziałek = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7

    const cells = []
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1
      const dt = new Date(viewYear, viewMonth, dayNum)
      const dateStr = toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate())
      cells.push({
        dateStr,
        day: dt.getDate(),
        inCurrentMonth: dt.getMonth() === viewMonth && dt.getFullYear() === viewYear,
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleSelectDate = (dateStr) => {
    onChange(dateStr)
    setOpen(false)
  }

  const displayLabel = formatDisplayDate(value)

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`input-brutal flex items-center justify-between gap-2 text-left cursor-pointer ${
          compact ? '!min-h-[38px] !py-1 !px-3 !text-xs' : '!min-h-[44px]'
        } ${open ? 'shadow-[0_5px_16px_rgba(45,55,74,0.16)] -translate-x-px -translate-y-px' : ''} ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 font-bold tabular-nums text-[#2d374a]">
          <Calendar
            className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#0095ff] shrink-0`}
          />
          <span>{displayLabel}</span>
        </span>
        <ChevronDown
          className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#2d374a]/70 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Wybór daty"
          className={`absolute z-50 mt-1.5 w-[280px] max-w-[calc(100vw-2rem)] bg-white border border-[#2d374a]/18 rounded-[16px] shadow-[0_5px_16px_rgba(45,55,74,0.16)] p-3 space-y-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Nagłówek z podglądem wybranej daty */}
          <div className="flex items-center justify-between pb-1.5 border-b border-[#2d374a]/15">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#2d374a]/70">
              Data
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#f3e206] border border-[#2d374a]/35 text-xs font-extrabold tabular-nums text-[#2d374a]">
              {displayLabel}
            </span>
          </div>

          {/* Nawigacja miesiąca */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Poprzedni miesiąc"
              className="w-7 h-7 rounded-[8px] border border-[#2d374a]/15 bg-[#f9f9f9] text-[#2d374a] hover:bg-[#a6d9fb]/40 hover:border-[#2d374a]/35 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-extrabold capitalize text-[#2d374a] text-center">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Następny miesiąc"
              className="w-7 h-7 rounded-[8px] border border-[#2d374a]/15 bg-[#f9f9f9] text-[#2d374a] hover:bg-[#a6d9fb]/40 hover:border-[#2d374a]/35 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Dni tygodnia */}
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS_PL.map((wd) => (
              <span
                key={wd}
                className="text-[10px] font-bold uppercase text-[#2d374a]/55 text-center"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Siatka dni */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              const isSelected = cell.dateStr === value
              const isToday = cell.dateStr === todayStr
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => handleSelectDate(cell.dateStr)}
                  className={`h-8 rounded-[8px] text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0095ff] text-white border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                      : isToday
                        ? 'bg-[#f3e206]/60 text-[#2d374a] border-[#2d374a]/35 font-extrabold hover:bg-[#f3e206]'
                        : cell.inCurrentMonth
                          ? 'bg-[#f9f9f9] text-[#2d374a] border-[#2d374a]/20 hover:bg-[#a6d9fb]/40 hover:border-[#2d374a]/35'
                          : 'bg-white text-[#2d374a]/35 border-transparent hover:bg-[#a6d9fb]/25 hover:text-[#2d374a]/75 hover:border-[#2d374a]/20'
                  }`}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Szybki powrót do dzisiaj */}
          <div className="pt-1.5 border-t border-[#2d374a]/15">
            <button
              type="button"
              onClick={() => handleSelectDate(todayStr)}
              className="w-full h-8 rounded-[10px] text-xs font-extrabold border border-[#2d374a]/15 bg-white text-[#2d374a] hover:bg-[#f3e206] hover:border-[#2d374a]/35 transition-colors cursor-pointer"
            >
              Dzisiaj
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
