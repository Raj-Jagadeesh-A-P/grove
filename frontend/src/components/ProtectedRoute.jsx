import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

export default function ProtectedRoute({ children }) {
  const { initialized, authenticated } = useAuth();

  if (!initialized) {
    return (
      <div className="flex items-center justify-center py-24 text-stone-500">
        Checking session…
      </div>
    );
  }

  if (!authenticated) {
    return <Navigate to="/auth" replace />;
  }

  return children;
}
