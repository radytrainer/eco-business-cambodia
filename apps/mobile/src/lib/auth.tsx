import * as React from 'react';
import type { UserDto } from '@eco/shared-types';
import type { LoginInput, RegisterInput } from '@eco/validation';
import { api, hasStoredSession } from './api';

interface AuthState {
  user: UserDto | null;
  ready: boolean;
  login: (b: LoginInput) => Promise<UserDto>;
  register: (b: RegisterInput) => Promise<UserDto>;
  logout: () => Promise<void>;
}
const Ctx = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserDto | null>(null);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    (async () => {
      try {
        if (await hasStoredSession() && (await api.refresh())) setUser(await api.auth.me());
      } catch { /* signed out */ }
      setReady(true);
    })();
  }, []);
  const value = React.useMemo<AuthState>(() => ({
    user, ready,
    login: async (b) => { const t = await api.auth.login(b); setUser(t.user); return t.user; },
    register: async (b) => { const t = await api.auth.register(b); setUser(t.user); return t.user; },
    logout: async () => { try { await api.auth.logout(); } finally { setUser(null); } },
  }), [user, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth() {
  const c = React.useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
