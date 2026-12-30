import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Clock } from 'lucide-react'

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = ['00', '15', '30', '45']

/**
 * Prosty, neo-brutalistyczny wybór godziny (siatka godzin + przyciski co 15 min).
 */
export default function TimePicker({
  id,
  value = '09:00',
  onChange,
  className = '',
  align = 'left',
  compact = false,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const [rawHour = '09', rawMinute = '00'] = (value || '09:00').split(':')
  const currentHour = rawHour.padStart(2, '0')
  const currentMinute = rawMinute.padStart(2, '0')

  useEffect(() => {
    if (!open) return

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
  }, [open])

  const handleSelectHour = (hour) => {
    onChange(`${hour}:${currentMinute}`)
  }

  const handleSelectMinute = (minute) => {
    onChange(`${currentHour}:${minute}`)
    setOpen(false)
  }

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
          <Clock
            className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#0095ff] shrink-0`}
          />
          <span>{`${currentHour}:${currentMinute}`}</span>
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
          aria-label="Wybór godziny"
          className={`absolute z-50 mt-1.5 w-[248px] max-w-[calc(100vw-2rem)] bg-white border border-[#2d374a]/18 rounded-[16px] shadow-[0_5px_16px_rgba(45,55,74,0.16)] p-3 space-y-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Nagłówek z podglądem */}
          <div className="flex items-center justify-between pb-1.5 border-b border-[#2d374a]/15">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#2d374a]/70">
              Godzina
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#f3e206] border border-[#2d374a]/35 text-xs font-extrabold tabular-nums text-[#2d374a]">
              {currentHour}:{currentMinute}
            </span>
          </div>

          {/* Siatka godzin 00–23 */}
          <div className="grid grid-cols-6 gap-1">
            {HOURS.map((h) => {
              const isSelected = h === currentHour
              const num = Number(h)
              const isDaytime = num >= 7 && num <= 21
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleSelectHour(h)}
                  className={`h-8 rounded-[8px] text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0095ff] text-white border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                      : isDaytime
                        ? 'bg-[#f9f9f9] text-[#2d374a] border-[#2d374a]/15 hover:bg-[#a6d9fb]/40 hover:border-[#2d374a]/35'
                        : 'bg-white text-[#2d374a]/45 border-[#2d374a]/15 hover:bg-[#a6d9fb]/25 hover:text-[#2d374a]'
                  }`}
                >
                  {h}
                </button>
              )
            })}
          </div>

          {/* Minuty co 15 min */}
          <div className="pt-1.5 border-t border-[#2d374a]/15">
            <span className="block text-[11px] font-bold uppercase tracking-wide text-[#2d374a]/70 mb-1.5">
              Minuty
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {MINUTES.map((m) => {
                const isSelected = m === currentMinute
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMinute(m)}
                    className={`h-9 rounded-[10px] text-xs font-extrabold tabular-nums border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#f3e206] text-[#2d374a] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)]'
                        : 'bg-white text-[#2d374a] border-[#2d374a]/15 hover:bg-[#a6d9fb]/35 hover:border-[#2d374a]/35'
                    }`}
                  >
                    :{m}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
