import { Fragment, useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { canManageHealthcare, getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, createMyAccessApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Badge, Button, Card, CardContent, MyAccessView, NotificationBanner, PageHeader, PortalAnalyticsHubView, Spinner, StatCard, UserProfileMenu } from '@manacommunityapp/ui-kit';
import { api, onUnauthorized } from './lib/api';
import { isHealthcareAdminRole, resolveHealthcareNav } from './lib/access';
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
const myAccess = createMyAccessApi(api);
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
  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  function navigate(item: { href?: string }) {
    if (!item.href) return;
    window.history.pushState(null, '', item.href);
    setPath(item.href);
    window.scrollTo(0, 0);
  }
  // A plain click changes the page in place; opening a link in a new tab still works.
  function followLink(event: MouseEvent, href: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate({ href });
  }
  const activeItemId = resolveHealthcareNav(path);
  const canManage = canManageHealthcare(user);
  // The doctor directory and emergency incidents are open to administrators only, whatever permissions a role has.
  const isAdmin = isHealthcareAdminRole(user);
  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Workspace unavailable" description={decision.message} />{decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}<Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold tracking-tight text-white">Mana</span>}
        portalName={portalName}
        sidebarVariant="brand"
        activeItemId={activeItemId}
        onNavigate={navigate}
        navGroups={navGroups}
        headerActions={<Badge variant="success">{workspaceLabel} access verified</Badge>}
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={user.role || 'Healthcare'}
            contextLabel={user.communityName || (user.communityId ? `Community #${user.communityId}` : 'Healthcare workspace')}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        {activeItemId === 'analytics' ? <PortalAnalyticsHubView client={analyticsApi} pathname={path} onNavigate={(href) => setPath(href)} title="Healthcare Analytics" description="Clinical capacity, appointments, diagnostics SLA, and workspace insights." /> : activeItemId === 'workforce' ? <WorkforcePage /> : activeItemId === 'clinical-ops' ? <HealthcareClinicalOpsPage canManage={canManage} isAdmin={isAdmin} /> : activeItemId === 'diagnostics' ? <DiagnosticsPage canManage={canManage} /> : activeItemId === 'no-shows' ? <NoShowsPage canManage={canManage} /> : activeItemId === 'credentials' ? <CredentialsPage canManage={canManage} /> : activeItemId === 'followups' ? <FollowupsPage canManage={canManage} /> : <>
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
            <nav aria-label="Healthcare shortcuts" className="grid gap-3 pt-3 sm:grid-cols-2">{navGroups.flatMap((group) => group.items).filter((item) => item.id !== 'overview').map((item) => <a key={item.id} href={item.href} onClick={(event) => followLink(event, item.href)} className="rounded-lg border border-slate-200 p-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50">{item.label}</a>)}</nav>
          </CardContent></Card>
        </>}
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);
  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);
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
    setSessionNotice('');
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return (
    <AuthPanel
      description={`Use your Mana account to open the ${workspaceLabel}.`}
      auth={auth}
      signUpNote="New accounts start as standard Mana members. After signing in, submit an access request or ask your administrator for healthcare workspace access."
      notice={sessionNotice || undefined}
      onAuthenticated={async () => {
        setSessionNotice('');
        setSession({ status: 'ready', user: await auth.getMe() });
      }}
    />
  );
  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
