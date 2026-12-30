import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Calendar, Lock, LogOut } from 'lucide-react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from '../firebase'
import logoImg from '../assets/Menu/LOGO.svg'

export default function Layout({ children }) {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')
  const currentYear = new Date().getFullYear()
  const [adminUser, setAdminUser] = useState(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setAdminUser(currentUser)
    })
    return () => unsub()
  }, [])

  const handleLogout = async () => {
    await signOut(auth)
  }

  return (
    <div className="min-h-screen flex flex-col bg-brick">
      {/* Header w pudrowym różu (#e6c6db) z falą z czyste-psyjemnosci */}
      <header className="relative bg-[#e6c6db] z-30">
        <div className="max-w-4xl mx-auto px-4 h-[76px] sm:h-[84px] flex items-center justify-between gap-3 relative">
          {/* Lewa strona headera */}
          <div className="relative z-20 flex items-center">
            {isAdmin && (
              <Link to="/" className="btn-header-cta">
                <Calendar className="w-4 h-4" />
                <span>Widok klienta</span>
              </Link>
            )}
          </div>

          {/* Logo wyśrodkowane i wystające poza dolną krawędź headera nad falą */}
          <Link
            to="/"
            aria-label="Czyste Psyjemności – Strona główna"
            className="absolute left-1/2 -translate-x-1/2 z-20 flex items-center group no-underline"
          >
            <img
              src={logoImg}
              alt="Czyste Psyjemności Logo"
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain translate-y-4 sm:translate-y-5 group-hover:scale-105 transition-transform drop-shadow-sm"
            />
          </Link>

          {/* Prawa strona headera */}
          <div className="relative z-20 flex items-center gap-2.5">
            {isAdmin ? (
              adminUser ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Wyloguj"
                  aria-label="Wyloguj"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] flex items-center justify-center text-[#2d374a] cursor-pointer hover:-translate-y-0.5 transition-all active:translate-y-0"
                >
                  <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              ) : null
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

        {/* Faliste przejście pod menu */}
        <div className="header-wave-bottom" aria-hidden="true" />
      </header>

      {/* Główna zawartość z odstępem na falę i wystające logo */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 pt-10 pb-6 sm:pt-12 sm:pb-8">
        {children}
      </main>

      {/* Stopka z czyste-psyjemnosci (miętowa zieleń #b0ddd3 + fala) */}
      <footer className="footer-czyste px-4 py-8 text-[#294156]">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-4 text-center">
          <img
            src={logoImg}
            alt="Czyste Psyjemności Logo"
            className="w-[72px] h-[72px] object-contain"
          />

          <div className="text-[1.05rem] leading-relaxed">
            <p className="font-bold text-[#2d374a] m-0">Czyste Psyjemności</p>
            <p className="m-0">ul. Perłowa 26, Łódź</p>
            <p className="m-0">
              tel:{' '}
              <a href="tel:+48505272131" className="font-bold text-[#2d374a] hover:underline">
                505 272 131
              </a>
            </p>
            <p className="mt-2 mb-0 text-sm sm:text-base">
              Pn – Pt: 8:00 – 20:00 &bull; Sobota: 9:00 – 19:00 &bull; Niedziela: 10:00 – 18:00
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
            <Link
              to={isAdmin ? '/' : '/admin'}
              className="btn-secondary !py-2 !px-5 !text-base !min-h-[40px]"
            >
              {isAdmin ? 'Kalendarz klienta' : 'Panel salonu'}
            </Link>
          </div>

          <div className="text-[13px] opacity-75 mt-2">
            <p className="m-0">
              &copy; {currentYear} Czyste Psyjemności. Wszystkie prawa zastrzeżone.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
