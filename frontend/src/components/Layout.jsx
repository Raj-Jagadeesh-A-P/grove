import { Link, useLocation } from 'react-router-dom';
import { PartyPopper, LayoutDashboard, PlusCircle, LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';

export default function Layout({ children }) {
  const { authenticated, profile, login, logout } = useAuth();
  const location = useLocation();
  const isActive = (path) => location.pathname === path;

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-stone-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
              <PartyPopper className="h-5 w-5" />
            </span>
            <span className="text-lg">Hosting Parties</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            {authenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive('/dashboard')
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span className="hidden sm:inline">Dashboard</span>
                </Link>
                <Link
                  to="/parties/new"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-amber-600"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Host Party</span>
                </Link>
                <span className="hidden md:inline text-sm text-stone-500 px-1">
                  {profile?.name}
                </span>
                <button
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
                >
                  Account
                </Link>
                <button
                  onClick={() => login()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-stone-800"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign in</span>
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-stone-200 bg-white py-5 text-center text-xs text-stone-500">
        Hosting Parties — Simple planning for unforgettable gatherings.
      </footer>
    </div>
  );
}
