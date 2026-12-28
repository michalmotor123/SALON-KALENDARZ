import { Link, useLocation } from 'react-router-dom'
import { Calendar, Lock, Scissors, Sparkles } from 'lucide-react'
import { WaveSeparator } from './WaveSeparator'

export default function Layout({ children }) {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')

  return (
    <div className="min-h-screen flex flex-col bg-brick">
      {/* Header w pudrowym różu (#e6c6db) z konturem #2d374a */}
      <header className="relative bg-[#e6c6db] border-b-2 border-[#2d374a] z-30">
        <div className="max-w-4xl mx-auto px-4 h-16 sm:h-20 flex items-center justify-between gap-3">
          {/* Logo wystające lekko z headera */}
          <Link
            to="/"
            className="relative flex items-center gap-2.5 group no-underline"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#c2e8fb] border-2 border-[#2d374a] shadow-[3px_3px_0_#2d374a] flex items-center justify-center translate-y-2 sm:translate-y-3 group-hover:translate-y-1 transition-transform">
              <Scissors className="w-6 h-6 text-[#2d374a] -rotate-12" />
            </div>
            <div className="pt-1">
              <span className="font-title text-xl sm:text-2xl text-[#2d374a] block leading-none">
                Psia Fryzurka
              </span>
              <span className="font-hand text-base sm:text-lg text-[#294156] block leading-tight">
                salon pielęgnacji psów
              </span>
            </div>
          </Link>

          {/* Prawa strona headera - CTA */}
          <div className="flex items-center gap-2">
            {isAdmin ? (
              <Link to="/" className="btn-header-cta">
                <Calendar className="w-4 h-4" />
                <span>Widok klienta</span>
              </Link>
            ) : (
              <Link
                to="/admin"
                className="btn-header-cta"
                title="Panel administratora"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Admin</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Faliste przejście pod headerem */}
      <div className="-mt-[2px] bg-transparent">
        <WaveSeparator fill="#e6c6db" flip />
      </div>

      {/* Główna zawartość */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-4 sm:py-8">
        {children}
      </main>

      {/* Falisty separator przed stopką w kolorze miętowym (#b0ddd3) */}
      <div className="mt-8">
        <WaveSeparator fill="#b0ddd3" />
        <footer className="bg-[#b0ddd3] border-t-0 pb-8 pt-4 px-4">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-[10px] bg-[#f3e206] border-2 border-[#2d374a] shadow-[2px_2px_0_#2d374a] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#2d374a]" />
              </span>
              <p className="font-hand text-xl text-[#2d374a] m-0">
                Zadbamy o każdy ogonek i nosek!
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm font-semibold text-[#294156]">
              <span>Rezerwacje online</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#2d374a]" />
              <Link
                to={isAdmin ? '/' : '/admin'}
                className="underline hover:text-[#2d374a]"
              >
                {isAdmin ? 'Kalendarz klienta' : 'Panel salonu'}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
