import { useEffect, useState, type FormEvent } from 'react';
import { canManageHealthcare, getPortalAccessRule, hasAnyRole } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, PortalAnalyticsHubView, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import DiagnosticsPage from './DiagnosticsPage';
import NoShowsPage from './NoShowsPage';
import CredentialsPage from './CredentialsPage';
import FollowupsPage from './FollowupsPage';
import WorkforcePage from './WorkforcePage';
import HealthcareClinicalOpsPage from './HealthcareClinicalOpsPage';
import './index.css';

const portalName = 'Mana Healthcare Portal';
const portalId = 'healthcare' as const;
const workspaceLabel = 'healthcare workspace';
const auth = createAuthApi(api);
const analyticsApi = createAnalyticsHubApi(api);
const accessRule = getPortalAccessRule(portalId);
const navGroups = [{ id: 'workspace', title: 'Workspace', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'diagnostics', label: 'Diagnostics and capacity', href: '/diagnostics' },
  { id: 'clinical-ops', label: 'Queue, Referrals & Dispatch', href: '/clinical-ops' },
  { id: 'no-shows', label: 'Appointment no-shows', href: '/no-shows' },
  { id: 'credentials', label: 'Provider credentials', href: '/credentials' },
  { id: 'followups', label: 'Prescription follow-ups', href: '/followups' },
  { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
  { id: 'workforce', label: 'Staff & Workforce', href: '/workforce' },
] }];
type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function Workspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [path, setPath] = useState(() => window.location.pathname);
  const analyticsRoute = path === '/analytics' || path.startsWith('/analytics/');
  const diagnosticsRoute = path === '/diagnostics';
  const clinicalOpsRoute = path === '/clinical-ops';
  const noShowsRoute = path === '/no-shows';
  const credentialsRoute = path === '/credentials';
  const followupsRoute = path === '/followups';
  const workforceRoute = path === '/workforce';
  const canManage = canManageHealthcare(user);
  // The doctor directory and emergency incidents are open to administrators only, whatever permissions a role has.
  const isAdmin = hasAnyRole(user.role, user.roles, ['SUPER_ADMIN', 'ADMIN', 'COMMUNITY_ADMIN']);
  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Workspace unavailable" description={decision.message} /><Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold text-emerald-700">Mana</span>}
        portalName={portalName}
        activeItemId={analyticsRoute ? 'analytics' : clinicalOpsRoute ? 'clinical-ops' : diagnosticsRoute ? 'diagnostics' : noShowsRoute ? 'no-shows' : credentialsRoute ? 'credentials' : followupsRoute ? 'followups' : workforceRoute ? 'workforce' : 'overview'}
        navGroups={navGroups}
        headerActions={<div className="flex items-center gap-3"><Badge variant="success">{workspaceLabel} access verified</Badge><Button variant="outline" size="sm" onClick={onLogout} disabled={busy}>Sign out</Button></div>}
      >
        {analyticsRoute ? <PortalAnalyticsHubView client={analyticsApi} pathname={path} onNavigate={(href) => setPath(href)} title="Healthcare Analytics" description="Clinical capacity, appointments, diagnostics SLA, and workspace insights." /> : workforceRoute ? <WorkforcePage /> : clinicalOpsRoute ? <HealthcareClinicalOpsPage canManage={canManage} isAdmin={isAdmin} /> : diagnosticsRoute ? <DiagnosticsPage canManage={canManage} /> : noShowsRoute ? <NoShowsPage canManage={canManage} /> : credentialsRoute ? <CredentialsPage canManage={canManage} /> : followupsRoute ? <FollowupsPage canManage={canManage} /> : <>
          <PageHeader title={portalName} description={`Workspace for authorised ${workspaceLabel} accounts.`} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Account" value={user.fullName || user.email || user.userId} />
            <StatCard label="Workspace" value={workspaceLabel} />
            <StatCard label="Authentication" value="Verified session" />
            <StatCard label="Community" value={user.communityName || (user.communityId ? `Community #${user.communityId}` : 'Not selected')} />
          </div>
          <Card className="mt-6"><CardContent className="space-y-2 p-6">
            <h2 className="font-semibold">Healthcare workspace</h2>
            <p className="text-sm text-slate-600">{canManage ? 'Review and update diagnostics, appointment no-shows, provider credentials and prescription follow-ups.' : 'Review diagnostics, appointment no-shows, provider credentials and prescription follow-ups. Your account can view these records but not change them.'}</p>
            <nav aria-label="Healthcare shortcuts" className="grid gap-3 pt-3 sm:grid-cols-2">{navGroups.flatMap((group) => group.items).filter((item) => item.id !== 'overview').map((item) => <a key={item.id} href={item.href} className="rounded-lg border border-slate-200 p-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50">{item.label}</a>)}</nav>
          </CardContent></Card>
        </>}
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    auth.getMe().then((user) => { if (active) setSession({ status: 'ready', user }); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => { active = false; };
  }, []);
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      setSession({ status: 'ready', user: await auth.getMe() });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view if the server session expired */ }
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
    <PageHeader title="Sign in to Mana" description={`Use your Mana account to open the ${workspaceLabel}.`} />
    <form className="space-y-4" onSubmit={handleLogin}>
      <label className="block space-y-1.5 text-sm font-medium">Email or mobile number<Input autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
      <label className="block space-y-1.5 text-sm font-medium">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  </CardContent></Card></main>;
  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
