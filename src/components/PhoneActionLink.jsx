import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageSquare, Phone, X } from 'lucide-react'

/**
 * Clickable client phone number that opens a choice modal: Call or Send SMS.
 */
export default function PhoneActionLink({
  phone,
  ownerName = '',
  className = 'underline text-[#2d374a] hover:opacity-80 cursor-pointer',
  children,
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  if (!phone) return null

  const cleanPhone = String(phone).replace(/\s+/g, '')

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        className={className}
      >
        {children ?? phone}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-[#2d374a]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-action-modal-title"
            onClick={(e) => {
              e.stopPropagation()
              if (e.target === e.currentTarget) {
                setOpen(false)
              }
            }}
          >
            <div className="bg-white w-full sm:max-w-sm rounded-t-[24px] sm:rounded-[24px] border border-[#2d374a]/18 shadow-[0_-4px_14px_rgba(45,55,74,0.14)] sm:shadow-[0_8px_24px_rgba(45,55,74,0.18)] p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="phone-action-modal-title"
                    className="font-title text-xl sm:text-2xl text-[#2d374a] break-all"
                  >
                    {phone}
                  </h2>
                  {ownerName && (
                    <p className="text-sm font-semibold text-[#294156] truncate mt-0.5">
                      {ownerName}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Zamknij"
                  className="w-10 h-10 rounded-full bg-[#f9f9f9] border border-[#2d374a]/18 flex items-center justify-center cursor-pointer shrink-0 hover:bg-[#f0f0f0] transition-colors"
                >
                  <X className="w-5 h-5 text-[#2d374a]" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <a
                  href={`tel:${cleanPhone}`}
                  onClick={() => setOpen(false)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#b0ddd3] hover:bg-[#9dd3c7] border border-[#2d374a]/18 font-bold text-base text-[#2d374a] flex items-center justify-center gap-2.5 transition-colors"
                >
                  <Phone className="w-5 h-5 shrink-0" />
                  <span>Zadzwoń</span>
                </a>

                <a
                  href={`sms:${cleanPhone}`}
                  onClick={() => setOpen(false)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#f3e206] hover:bg-[#e5d505] border border-[#2d374a]/18 font-bold text-base text-[#2d374a] flex items-center justify-center gap-2.5 transition-colors"
                >
                  <MessageSquare className="w-5 h-5 shrink-0" />
                  <span>Wyślij SMS</span>
                </a>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
