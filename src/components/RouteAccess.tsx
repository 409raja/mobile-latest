import { AppFeedback } from './AppFeedback';
import { Text } from '../font/AppTypography';
import { ReactNode, useEffect, useState } from 'react';
import {  } from 'react-native';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { AppTab, CRM_ROUTES } from '../types/navigation';
import { Button, NativePage } from './NativePage';
import permissionMenu from '../data/permission-menu.json';

type Node = { label: string; href?: string; children?: Node[] };
function flatten(nodes: Node[]): Node[] { return nodes.flatMap(node => [node, ...flatten(node.children || [])]); }
export function RouteAccess({ tab, user, theme, onBack, children }: { tab: AppTab; user: StoredUser | null; theme: ThemeColors; onBack: () => void; children: ReactNode }) {
  const [access, setAccess] = useState<'loading' | 'allowed' | 'denied' | 'error'>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const route = CRM_ROUTES[tab as keyof typeof CRM_ROUTES];
  const privileged = ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(String(user?.role || '').toLowerCase());
  useEffect(() => {
    if (privileged) return;
    let active = true;
    setAccess('loading'); setError('');
    void apiFetch<{ allowed_labels?: string[]; permissions?: boolean[] }>(`/role-permissions?role=${encodeURIComponent(user?.role || '')}&category=${encodeURIComponent(route.category)}`).then(data => {
      const nodes = flatten(permissionMenu.find(item => item.label === route.category)?.items || []);
      const index = nodes.findIndex(node => node.href === route.path);
      const labels = (data.allowed_labels || []).map(label => label.trim().toLowerCase());
      const allowed = labels.includes(route.title.toLowerCase()) || index >= 0 && (labels.includes(nodes[index].label.toLowerCase()) || !labels.length && !!data.permissions?.[index]);
      if (active) setAccess(allowed ? 'allowed' : 'denied');
    }).catch(failure => { if (active) { setError(failure instanceof Error ? failure.message : 'Unable to check access.'); setAccess('error'); } });
    return () => { active = false; };
  }, [attempt, privileged, route, user?.role]);
  if (privileged || access === 'allowed') return <>{children}</>;
  if (access === 'denied') return <NativePage title={route.title} theme={theme} onBack={onBack}><AppFeedback kind="permission" theme={theme} message="Your role does not have access to this page. Contact your administrator." onAction={onBack} actionLabel="Go Back" /></NativePage>;
  return <NativePage title={route.title} theme={theme} onBack={onBack} loading={access === 'loading'} error={error}><Text style={{ color: theme.textMuted }} fontCategory="content">{access === 'loading' ? 'Checking access…' : 'Could not verify page access.'}</Text>{access === 'error' && <Button theme={theme} label="Try again" onPress={() => setAttempt(attempt + 1)} />}</NativePage>;
}
