import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { freshSession, isAdmin, Session, signOut as apiSignOut } from './api';

type State = {
  ready: boolean;
  session: Session | null;
  admin: boolean;
  name: string;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<State>({
  ready: false, session: null, admin: false, name: '',
  refresh: async () => undefined, signOut: async () => undefined
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [admin, setAdmin] = useState(false);

  const refresh = useCallback(async () => {
    const current = await freshSession().catch(() => null);
    setSession(current);
    setAdmin(current ? await isAdmin() : false);
    setReady(true);
  }, []);

  const signOut = useCallback(async () => {
    await apiSignOut();
    setSession(null);
    setAdmin(false);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const meta = session?.user?.user_metadata?.display_name?.trim();
  const name = meta || session?.user?.email?.split('@')[0] || '';

  return (
    <SessionContext.Provider value={{ ready, session, admin, name, refresh, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}

export const useSession = () => useContext(SessionContext);
