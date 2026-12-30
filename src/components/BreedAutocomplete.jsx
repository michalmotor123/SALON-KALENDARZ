import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, X } from 'lucide-react'
import { DOG_BREEDS, filterBreeds, normalizeBreedText } from '../data/dogBreeds'

/**
 * Reużywalne pole wyboru rasy psa z wyszukiwaniem i autouzupełnianiem (combobox).
 * Obsługuje pisanie bez polskich znaków i bez rozróżniania wielkości liter,
 * a także ręczne wpisanie własnej nazwy („Użyj: [wpisana nazwa]”).
 */
export default function BreedAutocomplete({
  id,
  value = '',
  onChange,
  placeholder = 'np. Maltańczyk, Kundelek...',
  required = false,
  disabled = false,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const trimmedValue = (value || '').trim()

  const filteredBreeds = useMemo(() => {
    return filterBreeds(value, DOG_BREEDS).slice(0, 40)
  }, [value])

  const hasExactMatch = useMemo(() => {
    if (!trimmedValue) return true
    const normInput = normalizeBreedText(trimmedValue)
    return DOG_BREEDS.some((b) => normalizeBreedText(b) === normInput)
  }, [trimmedValue])

  const showCustomOption = Boolean(trimmedValue) && !hasExactMatch

  const options = useMemo(() => {
    const items = filteredBreeds.map((breed) => ({
      type: 'breed',
      label: breed,
      value: breed,
    }))
    if (showCustomOption) {
      items.push({
        type: 'custom',
        label: `Użyj: „${trimmedValue}”`,
        value: trimmedValue,
      })
    }
    return items
  }, [filteredBreeds, showCustomOption, trimmedValue])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
        setHighlightedIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const activeEl = listRef.current.children[highlightedIndex]
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [highlightedIndex])

  const selectOption = (selectedValue) => {
    onChange(selectedValue)
    setIsOpen(false)
    setHighlightedIndex(-1)
  }

  const handleClear = () => {
    onChange('')
    setIsOpen(true)
    setHighlightedIndex(-1)
    inputRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true)
      setHighlightedIndex(0)
      e.preventDefault()
      return
    }

    if (!isOpen) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) =>
        options.length === 0 ? -1 : (prev + 1) % options.length
      )
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) =>
        options.length === 0 ? -1 : (prev - 1 + options.length) % options.length
      )
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && options[highlightedIndex]) {
      e.preventDefault()
      selectOption(options[highlightedIndex].value)
    } else if (e.key === 'Escape') {
      setIsOpen(false)
      setHighlightedIndex(-1)
    } else if (e.key === 'Tab') {
      setIsOpen(false)
      setHighlightedIndex(-1)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={id ? `${id}-listbox` : undefined}
          autoComplete="off"
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value)
            setIsOpen(true)
            setHighlightedIndex(-1)
          }}
          onKeyDown={handleKeyDown}
          className={`input-brutal !pr-16 ${className}`}
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              aria-label="Wyczyść rasę"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#294156] hover:bg-[#e6c6db]/50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setIsOpen((prev) => !prev)
              if (!isOpen) inputRef.current?.focus()
            }}
            aria-label="Rozwiń listę ras"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#2d374a] hover:bg-[#c2e8fb]/50 cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isOpen && !disabled && (
        <ul
          ref={listRef}
          id={id ? `${id}-listbox` : undefined}
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1.5 max-h-64 overflow-y-auto bg-white border border-[#2d374a]/18 rounded-[14px] shadow-[0_4px_14px_rgba(45,55,74,0.08)] py-1"
        >
          {options.length === 0 ? (
            <li className="px-4 py-3 text-sm font-semibold text-[#294156]">
              Wpisz nazwę rasy...
            </li>
          ) : (
            options.map((opt, idx) => {
              const isHighlighted = idx === highlightedIndex
              const isSelected =
                opt.type === 'breed' &&
                normalizeBreedText(opt.value) === normalizeBreedText(trimmedValue)

              return (
                <li key={`${opt.type}:${opt.value}`} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectOption(opt.value)}
                    className={`w-full text-left px-4 py-3 min-h-[46px] flex items-center justify-between gap-2 text-base font-bold transition-colors cursor-pointer border-b border-[#2d374a]/10 last:border-b-0 ${
                      opt.type === 'custom'
                        ? isHighlighted
                          ? 'bg-[#f3e206] text-[#2d374a]'
                          : 'bg-[#f3e206]/35 hover:bg-[#f3e206]/70 text-[#2d374a]'
                        : isHighlighted
                        ? 'bg-[#c2e8fb] text-[#2d374a]'
                        : isSelected
                        ? 'bg-[#b0ddd3]/50 text-[#2d374a]'
                        : 'hover:bg-[#c2e8fb]/45 text-[#2d374a]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {opt.type === 'custom' && (
                        <Plus className="w-4 h-4 shrink-0 text-[#2d374a]" />
                      )}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && (
                      <Check className="w-4 h-4 shrink-0 text-emerald-700" />
                    )}
                  </button>
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
