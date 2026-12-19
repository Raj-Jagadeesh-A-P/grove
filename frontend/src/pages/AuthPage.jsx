import { Navigate } from 'react-router-dom';
import { ShieldCheck, LogIn, UserPlus, AlertCircle } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';

export default function AuthPage() {
  const { authenticated, authError, login, register } = useAuth();

  if (authenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Sign in or Create Account</h1>
        <p className="mt-2 text-sm text-stone-600">
          Sign in to create parties, send invites, chat with guests, and share photos. Have an
          invite link? You can RSVP right away without creating an account.
        </p>

        {authError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              We couldn&apos;t connect to the sign-in service right now. Please try again in a
              moment.
            </span>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            onClick={() => login()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white hover:bg-stone-800"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </button>
          <button
            onClick={() => register()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create New Account</span>
          </button>
        </div>
      </div>
    </div>
  );
}
