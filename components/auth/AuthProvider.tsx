import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type AuthUser = { id: string; email?: string; phone?: string; created_at?: string; user_metadata?: Record<string, unknown> };
type AuthContextValue = { user: AuthUser | null; token: string | null; loading: boolean; signOut: () => void; refresh: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = 'jabiyen_access_token';

export async function accountRequest<T = any>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const accessToken = token ?? (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null);
  const response = await fetch(`/api/${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) throw new Error(body.error || 'Request failed');
  return body;
}

export async function checkoutRequest<T = any>(path: string, options: RequestInit = {}, token?: string | null, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await accountRequest<T>(path, { ...options, signal: controller.signal }, token);
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new Error('Checkout verification took too long. Please try again or make your saved address more specific.');
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const saved = localStorage.getItem(TOKEN_KEY);
    setToken(saved);
    if (!saved) { setUser(null); setLoading(false); return; }
    try { const result = await accountRequest<{ data: { user: AuthUser } }>('auth/session', {}, saved); setUser(result.data.user); }
    catch { localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  const signOut = useCallback(() => { localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); }, []);
  const value = useMemo(() => ({ user, token, loading, signOut, refresh }), [user, token, loading, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value; }
export { TOKEN_KEY };
