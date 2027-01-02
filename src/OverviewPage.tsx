import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import {
  createHealthcareApi,
  createPortalModulesApi,
  type HealthcareAppointmentNoShow,
  type HealthcareDiagnosticsSla,
  type HealthcareProviderCredential,
  type HealthcareReferral,
  type PortalRecord,
  type StoredUser,
} from '@manacommunityapp/api-sdk';
import { Button } from '@manacommunityapp/ui-kit';
import {
  ArrowForwardIcon,
  BiotechIcon,
  ClinicalNotesIcon,
  EventBusyIcon,
  InfoIcon,
  MedicationIcon,
  RefreshIcon,
} from './components/Icons';
import { EmptyPanel, KpiCard, StatusBadge, type StatusTone } from './components/PortalPrimitives';
import { api } from './lib/api';
import { localDate } from './lib/dates';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';

const healthcare = createHealthcareApi(api);
const ext = createPortalModulesApi(api);

type PendingFollowup = {
  id: number;
  appointmentId: number;
  patientUserId: number;
  doctorId: number;
  followupDueDate: string;
};

type PriorityItem = {
  id: string;
  code: string;
  badgeText: string;
  badgeTone: StatusTone;
  detail: string;
  actionLabel: string;
  href: string;
};

const DESTINATION_CARDS = [
  {
    id: 'diagnostics',
    title: 'Diagnostics and capacity',
    description: 'SLA queues, AI audit, doctor utilization, and referrals.',
    href: '/diagnostics',
  },
  {
    id: 'clinical-ops',
    title: 'Clinical operations',
    description: 'Appointment queues, verification, consents, and dispatch.',
    href: '/clinical-ops',
  },
  {
    id: 'no-shows',
    title: 'Appointment no-shows',
    description: 'Confirm attendance charges or record reasoned waivers.',
    href: '/no-shows',
  },
  {
    id: 'credentials',
    title: 'Provider credentials',
    description: 'Verification register and 30-day expiry filter.',
    href: '/credentials',
  },
  {
    id: 'followups',
    title: 'Prescription follow-ups',
    description: 'Track overdue, due-today, and upcoming items.',
    href: '/followups',
  },
  {
    id: 'analytics',
    title: 'Analytics Hub',
    description: 'Operational modules and date-scoped clinical reports.',
    href: '/analytics',
  },
  {
    id: 'workforce',
    title: 'Staff & Workforce',
    description: 'Directory, attendance status, and shift assignments.',
    href: '/workforce',
  },
] as const;

function formatShortDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function OverviewPage({
  user,
  canManage,
  isAdmin,
  communityLabel,
  onNavigate,
}: {
  user: StoredUser;
  canManage: boolean;
  isAdmin: boolean;
  communityLabel: string;
  onNavigate: (href: string) => void;
}) {
  const [today] = useState(() => localDate());
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [diagnostics, setDiagnostics] = useState<HealthcareDiagnosticsSla[]>([]);
  const [referrals, setReferrals] = useState<HealthcareReferral[]>([]);
  const [noShows, setNoShows] = useState<HealthcareAppointmentNoShow[]>([]);
  const [expiringCreds, setExpiringCreds] = useState<HealthcareProviderCredential[]>([]);
  const [followups, setFollowups] = useState<PendingFollowup[]>([]);
  const [appointments, setAppointments] = useState<PortalRecord[]>([]);
  const [consents, setConsents] = useState<PortalRecord[]>([]);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        healthcare.listDiagnostics(),
        healthcare.listReferrals(),
        healthcare.listNoShows(),
        healthcare.listProviderCredentials(30),
        api.get<PendingFollowup[]>('/healthcare/followups/pending'),
        ext.listDoctorAppointments(),
        ext.listCaregiverConsents(),
      ]);
      setProblems(
        findLoadProblems(
          ['diagnostics SLA', 'referrals', 'no-shows', 'provider credentials', 'follow-ups', 'appointments', 'consents'],
          results,
        ),
      );
      if (results[0].status === 'fulfilled') setDiagnostics(results[0].value);
      if (results[1].status === 'fulfilled') setReferrals(results[1].value);
      if (results[2].status === 'fulfilled') setNoShows(results[2].value);
      if (results[3].status === 'fulfilled') setExpiringCreds(results[3].value);
      if (results[4].status === 'fulfilled') setFollowups(results[4].value);
      if (results[5].status === 'fulfilled') setAppointments(results[5].value);
      if (results[6].status === 'fulfilled') setConsents(results[6].value);
      setUpdatedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  function followLink(event: MouseEvent, href: string) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(href);
  }

  const openDiagnostics = diagnostics.filter((item) => !item.reportDeliveredAt);
  const breachedDiagnostics = openDiagnostics.filter((item) => item.breach);
  const escalatedDiagnostics = openDiagnostics.filter((item) => item.escalated && !item.breach);
  const withinSlaCount = Math.max(0, openDiagnostics.length - breachedDiagnostics.length - escalatedDiagnostics.length);

  const pendingNoShows = noShows.filter((row) => row.reviewedBy == null);
  const overdueFollowups = followups.filter((row) => row.followupDueDate < today);
  const dueTodayFollowups = followups.filter((row) => row.followupDueDate === today);

  const priorityItems: PriorityItem[] = [
    ...breachedDiagnostics.slice(0, 2).map((item) => ({
      id: `diag-${item.id}`,
      code: `ORD-${item.orderId}`,
      badgeText: 'Breached SLA',
      badgeTone: 'error' as const,
      detail: `${item.partnerName} · ${item.testCategory} · Account #${item.patientUserId}`,
      actionLabel: 'Review order',
      href: '/diagnostics',
    })),
    ...overdueFollowups.slice(0, 2).map((item) => ({
      id: `fu-${item.id}`,
      code: `FU-${item.id}`,
      badgeText: 'Overdue follow-up',
      badgeTone: 'error' as const,
      detail: `Account #${item.patientUserId} · Doctor #${item.doctorId} · Due ${formatShortDate(item.followupDueDate)}`,
      actionLabel: 'Open follow-ups',
      href: '/followups',
    })),
    ...expiringCreds
      .filter((cred) => !cred.verified)
      .slice(0, 2)
      .map((cred) => ({
        id: `cred-${cred.id}`,
        code: `PROV-${cred.providerId}`,
        badgeText: 'Expiring within 30d',
        badgeTone: 'warning' as const,
        detail: `${cred.credentialType}${cred.issuedBy ? ` · ${cred.issuedBy}` : ''} · Expires ${formatShortDate(cred.expiryDate)}`,
        actionLabel: 'Inspect register',
        href: '/credentials',
      })),
  ].slice(0, 5);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
            Healthcare workspace
          </h1>
          <p className="mt-1 text-[12px] text-on-surface-variant">
            Operational queue summary and direct access to active workflows for {communityLabel}.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-center">
          {updatedAt ? (
            <span className="text-[12px] text-on-surface-variant tabular-nums">Updated {updatedAt}</span>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadSummary()}
            disabled={loading}
            leftIcon={<RefreshIcon size={15} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <LoadProblemsBanner problems={problems} onRetry={() => void loadSummary()} />

      <section aria-label="Operational queue totals" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Diagnostic SLA open"
          value={loading ? '—' : openDiagnostics.length}
          icon={<BiotechIcon size={18} className={breachedDiagnostics.length > 0 ? 'text-error' : 'text-[var(--primary)]'} />}
          badge={
            !loading ? (
              <StatusBadge tone={breachedDiagnostics.length > 0 ? 'error' : 'success'}>
                {breachedDiagnostics.length} breached
              </StatusBadge>
            ) : null
          }
          helper={
            loading
              ? 'Loading SLA queue…'
              : `${escalatedDiagnostics.length} escalated · ${withinSlaCount} open within SLA`
          }
        />

        <KpiCard
          label="Clinical queue today"
          value={loading ? '—' : appointments.length}
          icon={<ClinicalNotesIcon size={18} className="text-[var(--primary)]" />}
          badge={
            !loading ? (
              <StatusBadge tone="info">{referrals.length} referrals</StatusBadge>
            ) : null
          }
          helper={loading ? 'Loading clinical queue…' : `${consents.length} caregiver consents active`}
        />

        <KpiCard
          label="No-shows to review"
          value={loading ? '—' : pendingNoShows.length}
          icon={<EventBusyIcon size={18} className={pendingNoShows.length > 0 ? 'text-[var(--mana-warning)]' : 'text-on-surface-variant'} />}
          badge={
            !loading ? (
              <StatusBadge tone={pendingNoShows.length > 0 ? 'warning' : 'success'}>
                {pendingNoShows.length > 0 ? 'Pending review' : 'All reviewed'}
              </StatusBadge>
            ) : null
          }
          helper="Confirm or waive fee with reason"
        />

        <KpiCard
          label="Follow-ups due today"
          value={loading ? '—' : dueTodayFollowups.length}
          icon={<MedicationIcon size={18} className={overdueFollowups.length > 0 ? 'text-error' : 'text-[var(--primary)]'} />}
          badge={
            !loading ? (
              <StatusBadge tone={overdueFollowups.length > 0 ? 'error' : 'neutral'}>
                {overdueFollowups.length} overdue
              </StatusBadge>
            ) : null
          }
          helper={loading ? 'Loading follow-ups…' : `${followups.length} total pending follow-ups`}
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <section className="overflow-hidden rounded-md border border-outline-variant bg-surface lg:col-span-2">
          <header className="flex items-center justify-between gap-4 border-b border-outline-variant px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-bold text-on-surface">Priority operational items</h2>
              <p className="text-[12px] text-on-surface-variant">
                Items requiring review or escalation from active community queues.
              </p>
            </div>
            <a
              href="/diagnostics"
              onClick={(event) => followLink(event, '/diagnostics')}
              className="shrink-0 text-[12px] font-semibold text-[var(--primary)] hover:text-primary-hover"
            >
              View all diagnostics
            </a>
          </header>

          {loading ? (
            <div className="space-y-3 p-5">
              <div className="h-12 animate-pulse rounded bg-surface-subtle" />
              <div className="h-12 animate-pulse rounded bg-surface-subtle" />
            </div>
          ) : priorityItems.length === 0 ? (
            <div className="p-5">
              <EmptyPanel
                title="No urgent items in queue"
                description="There are no breached diagnostic SLAs, overdue follow-ups, or unverified expiring credentials right now."
              />
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {priorityItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-subtle sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold text-on-surface tabular-nums">
                        {item.code}
                      </span>
                      <StatusBadge tone={item.badgeTone}>{item.badgeText}</StatusBadge>
                    </div>
                    <p className="text-[12px] text-on-surface">{item.detail}</p>
                  </div>
                  <a
                    href={item.href}
                    onClick={(event) => followLink(event, item.href)}
                    className="inline-flex shrink-0 items-center justify-center rounded border border-outline-variant bg-surface px-3 py-1.5 text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-subtle"
                  >
                    {item.actionLabel}
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4 rounded-md border border-outline-variant bg-surface p-5">
          <div>
            <h2 className="text-[14px] font-bold text-on-surface">Workspace scope</h2>
            <p className="mt-1 text-[12px] text-on-surface-variant">
              Active session, community context, and permissions.
            </p>
          </div>
          <dl className="flex flex-col gap-2.5 border-t border-outline-variant pt-3 text-[12px]">
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Account</dt>
              <dd className="truncate font-medium text-on-surface">
                {user.fullName || user.email || String(user.userId)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Community</dt>
              <dd className="truncate font-medium text-on-surface">{communityLabel}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Role</dt>
              <dd className="font-medium text-on-surface">{user.role || 'Healthcare'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Access level</dt>
              <dd className="font-medium text-on-surface">
                {isAdmin ? 'Administrator · Full Access' : canManage ? 'Staff · Operational' : 'View-only'}
              </dd>
            </div>
          </dl>
          <div className="flex items-start gap-2.5 rounded border border-outline-variant bg-info-container p-3.5">
            <InfoIcon size={17} className="mt-0.5 shrink-0 text-[var(--primary)]" />
            <p className="text-[12px] text-on-info-container">
              {canManage
                ? 'Review and update diagnostics, appointment no-shows, provider credentials, and prescription follow-ups for this community.'
                : 'Your account can review diagnostics, appointment no-shows, provider credentials, and follow-ups in view-only mode.'}
            </p>
          </div>
        </aside>
      </div>

      <section aria-label="Portal destinations" className="flex flex-col gap-3">
        <h2 className="text-[16px] font-bold tracking-[-0.01em] text-on-surface">Portal destinations</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {DESTINATION_CARDS.map((card) => (
            <a
              key={card.id}
              href={card.href}
              onClick={(event) => followLink(event, card.href)}
              className="group flex items-start justify-between gap-3 rounded-md border border-outline-variant bg-surface p-4 transition-colors duration-150 hover:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <div className="flex flex-col gap-1">
                <h3 className="text-[13px] font-semibold text-on-surface group-hover:text-[var(--primary)]">
                  {card.title}
                </h3>
                <p className="text-[12px] text-on-surface-variant">{card.description}</p>
              </div>
              <ArrowForwardIcon
                size={18}
                className="shrink-0 text-on-surface-variant transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--primary)]"
              />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
