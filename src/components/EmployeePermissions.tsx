import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';

type Access = { userRights: Record<string, boolean>; userReports: Record<string, boolean> };
const Context = createContext<Access | null>(null);
export function EmployeePermissionsProvider({ user, children }: { user: StoredUser | null; children: ReactNode }) {
  const [access, setAccess] = useState<Access | null>(null);
  useEffect(() => {
    let active = true;
    setAccess(null);
    const refresh = () => { void apiFetch<Access>('/app-permissions/me').then(data => { if (active) setAccess(data); }).catch(() => { if (active) setAccess(null); }); };
    refresh();
    const timer = setInterval(refresh, 30000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [user?.id, user?.employee_id]);
  return <Context.Provider value={access}>{children}</Context.Provider>;
}
export function useEmployeePermissions() {
  const access = useContext(Context);
  return { ready: access !== null, right: (key: string) => access?.userRights[key] === true, report: (key: string) => access?.userReports[key] === true };
}
