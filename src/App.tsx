import { useEffect, useRef, useState } from 'react';
import { canManageHealthcare, getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import {
  createAnalyticsHubApi,
  createAuthApi,
  createMyAccessApi,
  createNodApi,
  listPortalNodModules,
  ManaApiError,
  NOD_PORTAL_PROFILES,
  resolveNodModuleContext,
  type StoredUser,
} from '@manacommunityapp/api-sdk';
import {
  AuthPanel,
  Button,
  Card,
  CardContent,
  MyAccessView,
  NodModuleDrawerButton,
  PageHeader,
  PortalAnalyticsHubView,
  Spinner,
  UserProfileMenu,
} from '@manacommunityapp/ui-kit';

const nodApi = createNodApi({ portal: 'healthcare' });
const nodProfile = NOD_PORTAL_PROFILES.healthcare;
const nodModules = [...listPortalNodModules('healthcare')];
import { api, onUnauthorized } from './lib/api';
import { isHealthcareAdminRole, resolveHealthcareNav } from './lib/access';
import { PortalShell, type PortalNavGroup } from './components/PortalShell';
import OverviewPage from './OverviewPage';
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

const navGroups: readonly PortalNavGroup[] = [
  {
    id: 'operations',
    title: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', href: '/' },
      { id: 'diagnostics', label: 'Diagnostics and capacity', href: '/diagnostics' },
      { id: 'clinical-ops', label: 'Queue, Referrals & Dispatch', href: '/clinical-ops' },
    ],
  },
  {
    id: 'compliance',
    title: 'Reviews & Compliance',
    items: [
      { id: 'no-shows', label: 'Appointment no-shows', href: '/no-shows' },
      { id: 'credentials', label: 'Provider credentials', href: '/credentials' },
      { id: 'followups', label: 'Prescription follow-ups', href: '/followups' },
    ],
  },
  {
    id: 'insights',
    title: 'Insights & Team',
    items: [
      { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
      { id: 'workforce', label: 'Staff & Workforce', href: '/workforce' },
    ],
  },
];

type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'ready'; user: StoredUser }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function Workspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function navigateTo(href: string) {
    window.history.pushState(null, '', href);
    setPath(href);
    window.scrollTo(0, 0);
  }

  const activeItemId = resolveHealthcareNav(path);
  const canManage = canManageHealthcare(user);
  // The doctor directory and emergency incidents are open to administrators only, whatever permissions a role has.
  const isAdmin = isHealthcareAdminRole(user);
  const communityLabel = user.communityName || (user.communityId ? `Community #${user.communityId}` : 'Healthcare workspace');
  const roleScopeLabel = isAdmin
    ? 'Administrator · Full Access'
    : canManage
      ? 'Healthcare Staff · Operational'
      : 'Healthcare Staff · View-only';

  return (
    <PortalAccessProvider
      portal={portalId}
      subject={user}
      rule={accessRule}
      fallback={
        <main className="grid min-h-screen place-items-center bg-background">
          <Spinner label="Verifying workspace access" />
        </main>
      }
      denied={(decision) => (
        <main className="mx-auto grid min-h-screen max-w-xl place-items-center bg-background p-6">
          <Card>
            <CardContent className="space-y-4 p-6">
              <PageHeader title="Workspace unavailable" description={decision.message} />
              {decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}
              <Button variant="outline" onClick={onLogout} disabled={busy}>
                Sign out
              </Button>
            </CardContent>
          </Card>
        </main>
      )}
    >
      <PortalShell
        portalName={portalName}
        navGroups={navGroups}
        activeItemId={activeItemId}
        onNavigate={(item) => navigateTo(item.href)}
        communityLabel={communityLabel}
        roleScopeLabel={roleScopeLabel}
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={user.role || 'Healthcare'}
            contextLabel={communityLabel}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        {activeItemId === 'analytics' ? (
          <PortalAnalyticsHubView
            client={analyticsApi}
            pathname={path}
            onNavigate={(href) => setPath(href)}
            title="Healthcare Analytics"
            description="Clinical capacity, appointments, diagnostics SLA, and workspace insights."
            filterModules={(list) => {
              const preferred = list.filter((m) => ['health', 'my-work', 'my-activity'].includes(m.key));
              return preferred.length > 0 ? preferred : list;
            }}
            resolveLink={(link) => {
              if (!link) return null;
              const p = link.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
              if (p === '/healthcare' || p === '/healthcare-ops' || p === '/insurance') return '/clinical-ops';
              if (p === '/diagnostics' || p.startsWith('/diagnostics/')) return '/diagnostics';
              if (p === '/no-shows') return '/no-shows';
              if (p === '/credentials') return '/credentials';
              if (p === '/followups') return '/followups';
              if (p === '/workforce' || p === '/hrm' || p.startsWith('/staff')) return '/workforce';
              return null;
            }}
          />
        ) : activeItemId === 'workforce' ? (
          <WorkforcePage />
        ) : activeItemId === 'clinical-ops' ? (
          <HealthcareClinicalOpsPage canManage={canManage} isAdmin={isAdmin} />
        ) : activeItemId === 'diagnostics' ? (
          <DiagnosticsPage canManage={canManage} />
        ) : activeItemId === 'no-shows' ? (
          <NoShowsPage canManage={canManage} />
        ) : activeItemId === 'credentials' ? (
          <CredentialsPage canManage={canManage} />
        ) : activeItemId === 'followups' ? (
          <FollowupsPage canManage={canManage} />
        ) : (
          <OverviewPage
            user={user}
            canManage={canManage}
            isAdmin={isAdmin}
            communityLabel={communityLabel}
            onNavigate={navigateTo}
          />
        )}
      </PortalShell>
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext('healthcare', path)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [busy, setBusy] = useState(false);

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
    auth
      .getMe()
      .then((user) => {
        if (active) setSession({ status: 'ready', user });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    setBusy(true);
    try {
      await auth.logout();
    } catch {
      /* clear the local view if the server session expired */
    }
    setSessionNotice('');
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (session.status === 'loading') {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <Spinner label="Checking your Mana session" />
      </main>
    );
  }

  if (session.status === 'error') {
    return (
      <main className="mx-auto grid min-h-screen max-w-xl place-items-center bg-background p-6">
        <Card>
          <CardContent className="space-y-4 p-6">
            <PageHeader title="Could not verify your session" description={session.message} />
            <Button onClick={() => window.location.reload()}>Try again</Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (session.status === 'signed-out') {
    return (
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
  }

  return <Workspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
