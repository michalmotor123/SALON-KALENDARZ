import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Square } from 'lucide-react'

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/**
 * Button that toggles Polish voice dictation via Web Speech API and streams
 * finalized transcripts to `onTranscript(text)`.
 */
export default function VoiceDictationButton({
  onTranscript,
  disabled = false,
  className = '',
}) {
  const [isListening, setIsListening] = useState(false)
  const [interimText, setInterimText] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const recognitionRef = useRef(null)
  const onTranscriptRef = useRef(onTranscript)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null
      }
    }
  }, [])

  const isSupported = Boolean(getSpeechRecognitionCtor())

  const handleToggle = () => {
    if (disabled) return
    setErrorMsg('')

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore stop errors
      }
      setIsListening(false)
      setInterimText('')
      return
    }

    const SpeechRecognition = getSpeechRecognitionCtor()
    if (!SpeechRecognition) {
      setErrorMsg('Dyktowanie głosowe nie jest obsługiwane w tej przeglądarce.')
      return
    }

    try {
      const recognition = new SpeechRecognition()
      recognition.lang = 'pl-PL'
      recognition.continuous = true
      recognition.interimResults = true

      recognition.onstart = () => {
        setIsListening(true)
        setErrorMsg('')
      }

      recognition.onresult = (event) => {
        let finalChunk = ''
        let interimChunk = ''

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i]
          const transcript = result[0]?.transcript || ''
          if (result.isFinal) {
            finalChunk += transcript
          } else {
            interimChunk += transcript
          }
        }

        setInterimText(interimChunk.trim())

        const cleanFinal = finalChunk.trim()
        if (cleanFinal && onTranscriptRef.current) {
          onTranscriptRef.current(cleanFinal)
        }
      }

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg('Brak dostępu do mikrofonu. Sprawdź uprawnienia przeglądarki.')
        } else if (event.error === 'no-speech') {
          setErrorMsg('Nie wykryto mowy. Spróbuj ponownie.')
        } else if (event.error !== 'aborted') {
          setErrorMsg('Błąd rozpoznawania mowy.')
        }
        setIsListening(false)
        setInterimText('')
      }

      recognition.onend = () => {
        setIsListening(false)
        setInterimText('')
        recognitionRef.current = null
      }

      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setErrorMsg('Nie udało się uruchomić mikrofonu.')
      setIsListening(false)
      setInterimText('')
    }
  }

  return (
    <div className={`flex flex-col items-end gap-1 ${className}`}>
      <button
        type="button"
        disabled={disabled || !isSupported}
        onClick={handleToggle}
        title={
          !isSupported
            ? 'Dyktowanie głosowe nie jest wspierane w tej przeglądarce'
            : isListening
              ? 'Zatrzymaj dyktowanie'
              : 'Dyktuj notatkę głosem'
        }
        aria-label={isListening ? 'Zatrzymaj dyktowanie głosem' : 'Dyktuj notatkę głosem'}
        aria-pressed={isListening}
        className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-[10px] border text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isListening
            ? 'bg-[#ed254f] text-white border-[#ed254f] shadow-[0_0_0_3px_rgba(237,37,79,0.22)] animate-pulse'
            : 'bg-white hover:bg-[#c2e8fb]/60 text-[#2d374a] border-[#2d374a]/20'
        }`}
      >
        {!isSupported ? (
          <MicOff className="w-4 h-4 shrink-0" />
        ) : isListening ? (
          <Square className="w-3.5 h-3.5 fill-current shrink-0" />
        ) : (
          <Mic className="w-4 h-4 shrink-0" />
        )}
        <span>{isListening ? 'Stop' : 'Dyktuj'}</span>
      </button>

      {interimText && (
        <span className="text-[11px] font-semibold text-[#294156]/75 italic max-w-[220px] truncate">
          „{interimText}...”
        </span>
      )}

      {errorMsg && (
        <span className="text-[11px] font-bold text-[#ed254f] text-right max-w-[240px]">
          {errorMsg}
        </span>
      )}
    </div>
  )
}
