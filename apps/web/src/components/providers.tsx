'use client';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import * as React from 'react';
import type { PermissionKey, UserDto } from '@eco/shared-types';
import type { LoginInput, RegisterInput } from '@eco/validation';
import { api, tokenStore } from '@/lib/api-client';

interface AuthState {
  user: UserDto | null;
  ready: boolean;
  login: (b: LoginInput) => Promise<UserDto>;
  register: (b: RegisterInput) => Promise<UserDto>;
  logout: () => Promise<void>;
  can: (p: PermissionKey) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = React.createContext<AuthState | null>(null);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [booted, setBooted] = React.useState(false);
  const token = React.useSyncExternalStore(tokenStore.subscribe, tokenStore.getAccessToken, () => null);

  // Restore the session from the httpOnly refresh cookie on first load.
  React.useEffect(() => {
    api.refresh().finally(() => setBooted(true));
  }, []);

  const me = useQuery({ queryKey: ['me', token ? 'auth' : 'anon'], queryFn: () => api.auth.me(), enabled: booted && !!token, staleTime: 60_000, retry: false });

  const value = React.useMemo<AuthState>(
    () => ({
      user: token ? (me.data ?? null) : null,
      ready: booted && (!token || !me.isLoading),
      login: async (b) => {
        const t = await api.auth.login(b);
        qc.setQueryData(['me', 'auth'], t.user);
        return t.user;
      },
      register: async (b) => {
        const t = await api.auth.register(b);
        qc.setQueryData(['me', 'auth'], t.user);
        return t.user;
      },
      logout: async () => {
        await api.auth.logout().catch(() => undefined);
        qc.clear();
      },
      can: (p) => !!me.data?.permissions.includes(p),
      refreshUser: async () => {
        await qc.invalidateQueries({ queryKey: ['me'] });
      },
    }),
    [token, me.data, me.isLoading, booted, qc],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <Providers>');
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  );
}
