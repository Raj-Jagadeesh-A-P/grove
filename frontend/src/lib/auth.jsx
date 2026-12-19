import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import Keycloak from 'keycloak-js';

const AuthContext = createContext(null);

const KEYCLOAK_URL = import.meta.env.VITE_KEYCLOAK_URL || `${window.location.origin}/auth`;
const KEYCLOAK_REALM = import.meta.env.VITE_KEYCLOAK_REALM || 'hosting-parties';
const KEYCLOAK_CLIENT_ID = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'hosting-parties-web';

export function AuthProvider({ children }) {
  const kcRef = useRef(null);
  const [initialized, setInitialized] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [token, setToken] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const kc = new Keycloak({
      url: KEYCLOAK_URL,
      realm: KEYCLOAK_REALM,
      clientId: KEYCLOAK_CLIENT_ID,
    });
    kcRef.current = kc;

    kc.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      checkLoginIframe: false,
    })
      .then((auth) => {
        if (!mounted) return;
        setAuthenticated(auth);
        setToken(kc.token || null);
        if (auth && kc.tokenParsed) {
          setProfile({
            sub: kc.tokenParsed.sub,
            name: kc.tokenParsed.name || kc.tokenParsed.preferred_username || kc.tokenParsed.email,
            email: kc.tokenParsed.email || '',
          });
        }
        setInitialized(true);
      })
      .catch((err) => {
        if (!mounted) return;
        setAuthError(err?.message || 'Sign-in service is temporarily unavailable.');
        setInitialized(true);
      });

    const interval = setInterval(() => {
      if (kcRef.current?.authenticated) {
        kcRef.current
          .updateToken(60)
          .then((refreshed) => {
            if (refreshed && mounted) setToken(kcRef.current.token);
          })
          .catch(() => {
            if (mounted) {
              setAuthenticated(false);
              setToken(null);
            }
          });
      }
    }, 30_000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const login = useCallback((redirectUri) => {
    return kcRef.current?.login({ redirectUri: redirectUri || `${window.location.origin}/dashboard` });
  }, []);

  const register = useCallback((redirectUri) => {
    return kcRef.current?.register({ redirectUri: redirectUri || `${window.location.origin}/dashboard` });
  }, []);

  const logout = useCallback(() => {
    return kcRef.current?.logout({ redirectUri: window.location.origin });
  }, []);

  const getToken = useCallback(async () => {
    const kc = kcRef.current;
    if (!kc?.authenticated) return null;
    try {
      await kc.updateToken(30);
      setToken(kc.token || null);
      return kc.token || null;
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ initialized, authenticated, token, profile, authError, login, register, logout, getToken }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
