import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BarChart3, BookOpen, Calendar, Home, Lock, LogOut, Menu, Sun, X } from 'lucide-react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from '../firebase'
import logoImg from '../assets/Menu/LOGO.svg'

export default function Layout({ children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isAdmin = location.pathname.startsWith('/admin')
  const currentYear = new Date().getFullYear()
  const [adminUser, setAdminUser] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const rawTab = searchParams.get('tab')
  const activeTab =
    rawTab === 'calendar'
      ? 'calendar'
      : rawTab === 'dogs'
      ? 'dogs'
      : rawTab === 'stats'
      ? 'stats'
      : 'today'

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setAdminUser(currentUser)
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!menuOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  const handleLogout = async () => {
    setMenuOpen(false)
    await signOut(auth)
  }

  const logoTarget = isAdmin ? '/admin' : '/'
  const logoAriaLabel = isAdmin
    ? 'Czyste Psyjemności – Dzisiejsze wizyty'
    : 'Czyste Psyjemności – Strona główna'

  const handleLogoClick = () => {
    setMenuOpen(false)
    if (!isAdmin) {
      try {
        window.sessionStorage.removeItem('salon_client_confirmed_booking')
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent('salon:go-home'))
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSelectAdminTab = (tab) => {
    setMenuOpen(false)
    if (tab === 'calendar') {
      navigate('/admin?tab=calendar')
    } else if (tab === 'dogs') {
      navigate('/admin?tab=dogs')
    } else if (tab === 'stats') {
      navigate('/admin?tab=stats')
    } else {
      navigate('/admin')
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-brick">
      {/* Header w pudrowym różu (#e6c6db) z falą z czyste-psyjemnosci */}
      <header className="relative bg-[#e6c6db] z-30">
        <div className="max-w-4xl mx-auto px-4 h-[76px] sm:h-[84px] flex items-center justify-between gap-3 relative">
          {/* Lewa strona headera */}
          <div className="relative z-20 flex items-center">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                title="Menu"
                aria-label="Otwórz menu"
                aria-expanded={menuOpen}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white border border-[#2d374a]/18 shadow-[0_4px_12px_rgba(45,55,74,0.16)] flex items-center justify-center text-[#2d374a] cursor-pointer hover:-translate-y-0.5 transition-all active:translate-y-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Logo wyśrodkowane i wystające poza dolną krawędź headera nad falą */}
          <Link
            to={logoTarget}
            onClick={handleLogoClick}
            aria-label={logoAriaLabel}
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

      {/* Wysuwane menu hamburgera w panelu admina */}
      {isAdmin && menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#2d374a]/45 backdrop-blur-[2px] flex justify-start"
          onClick={() => setMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Menu nawigacji"
        >
          <nav
            className="w-72 max-w-[85vw] h-full bg-white border-r border-[#2d374a]/18 shadow-[6px_0_24px_rgba(45,55,74,0.18)] p-4 flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
            aria-label="Sekcje panelu administratora"
          >
            <div className="flex items-center justify-between pb-3 mb-1 border-b border-[#2d374a]/12">
              <span className="font-title text-xl text-[#2d374a]">Menu</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                title="Zamknij menu"
                aria-label="Zamknij menu"
                className="w-9 h-9 rounded-full bg-[#f9f9f9] border border-[#2d374a]/15 flex items-center justify-center text-[#2d374a] cursor-pointer hover:bg-[#f0f0f0] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {adminUser && (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectAdminTab('today')}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border font-bold text-base flex items-center gap-3 cursor-pointer transition-all text-left ${
                    activeTab === 'today'
                      ? 'bg-[#e6c6db] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                      : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
                  }`}
                >
                  <Sun className="w-5 h-5 shrink-0" />
                  <span>Dziś</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAdminTab('calendar')}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border font-bold text-base flex items-center gap-3 cursor-pointer transition-all text-left ${
                    activeTab === 'calendar'
                      ? 'bg-[#c2e8fb] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                      : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
                  }`}
                >
                  <Calendar className="w-5 h-5 shrink-0" />
                  <span>Kalendarz</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAdminTab('dogs')}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border font-bold text-base flex items-center gap-3 cursor-pointer transition-all text-left ${
                    activeTab === 'dogs'
                      ? 'bg-[#f3e206] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                      : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
                  }`}
                >
                  <BookOpen className="w-5 h-5 shrink-0" />
                  <span>Karty psów</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectAdminTab('stats')}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border font-bold text-base flex items-center gap-3 cursor-pointer transition-all text-left ${
                    activeTab === 'stats'
                      ? 'bg-[#b0ddd3] border-[#2d374a]/35 shadow-[0_3px_8px_rgba(45,55,74,0.15)] text-[#2d374a]'
                      : 'bg-transparent border-transparent text-[#294156] hover:bg-[#f9f9f9]'
                  }`}
                >
                  <BarChart3 className="w-5 h-5 shrink-0" />
                  <span>Statystyki</span>
                </button>

                <div className="my-2 border-t border-[#2d374a]/12" />
              </>
            )}

            <Link
              to="/"
              onClick={() => setMenuOpen(false)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border border-[#2d374a]/18 bg-[#c2e8fb]/55 hover:bg-[#c2e8fb] font-bold text-base flex items-center gap-3 text-[#2d374a] no-underline transition-all"
            >
              <Home className="w-5 h-5 shrink-0" />
              <span>Widok klienta</span>
            </Link>
          </nav>
        </div>
      )}

      {/* Główna zawartość z odstępem na falę i wystające logo */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 pt-10 pb-6 sm:pt-12 sm:pb-8">
        {children}
      </main>

      {/* Stopka z czyste-psyjemnosci (miętowa zieleń #b0ddd3 + fala) */}
      <footer className="footer-czyste px-4 py-8 text-[#294156]">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-4 text-center">
          <Link
            to={logoTarget}
            onClick={handleLogoClick}
            aria-label={logoAriaLabel}
            className="inline-flex items-center group no-underline"
          >
            <img
              src={logoImg}
              alt="Czyste Psyjemności Logo"
              className="w-[72px] h-[72px] object-contain group-hover:scale-105 transition-transform"
            />
          </Link>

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
