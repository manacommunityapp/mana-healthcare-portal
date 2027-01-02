import { useCallback, useEffect, useState } from 'react';
import { Button, Input, Modal, NodControlPanel } from '@manacommunityapp/ui-kit';
import {
  createAutomationApi,
  createHealthcareApi,
  createNodApi,
  NOD_PORTAL_PROFILES,
  type HealthcareDiagnosticsSla,
  type HealthcareDoctorUtilization,
  type HealthcareReferral,
} from '@manacommunityapp/api-sdk';
import { AnalyticsIcon, RefreshIcon, SparklesIcon } from './components/Icons';
import { EmptyPanel, FeedbackBanner, SkeletonCards, StatusBadge } from './components/PortalPrimitives';
import { api } from './lib/api';
import { localDate } from './lib/dates';

const healthcare = createHealthcareApi(api);
const automationApi = createAutomationApi();
const nodApi = createNodApi({ portal: 'healthcare' });
const nodProfile = NOD_PORTAL_PROFILES.healthcare;

function diagnosticStatus(record: HealthcareDiagnosticsSla) {
  if (record.reportDeliveredAt) return { tone: 'success' as const, label: 'Delivered' };
  if (record.breach) return { tone: 'error' as const, label: 'Breached' };
  if (record.escalated) return { tone: 'info' as const, label: 'Escalated' };
  return { tone: 'warning' as const, label: 'Open' };
}

function referralStatusTone(referral: HealthcareReferral) {
  const status = (referral.status || '').toUpperCase();
  if (status === 'COMPLETED') return 'success' as const;
  if ((referral.urgency || '').toUpperCase() === 'URGENT') return 'warning' as const;
  return 'info' as const;
}

export default function DiagnosticsPage({ canManage }: { canManage: boolean }) {
  const [today] = useState(() => localDate());
  const [utilDate, setUtilDate] = useState(() => localDate());
  const [records, setRecords] = useState<HealthcareDiagnosticsSla[]>([]);
  const [utilization, setUtilization] = useState<HealthcareDoctorUtilization[]>([]);
  const [referrals, setReferrals] = useState<HealthcareReferral[]>([]);
  const [referralDates, setReferralDates] = useState<Record<number, string>>({});
  const [escalatingItem, setEscalatingItem] = useState<{ id: number; orderId: number } | null>(null);
  const [escalateReason, setEscalateReason] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [aiAudit, setAiAudit] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [diagnostics, slots, referralRows] = await Promise.all([
        healthcare.listDiagnostics(),
        healthcare.getUtilizationForDate(utilDate),
        healthcare.listReferrals(),
      ]);
      setRecords(diagnostics);
      setUtilization(slots);
      setReferrals(referralRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load healthcare operations.');
    } finally {
      setLoading(false);
    }
  }, [utilDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function markDelivered(id: number, orderId: number) {
    setBusyId(id);
    setError('');
    setFeedback('');
    try {
      await healthcare.markDiagnosticDelivered(id);
      setFeedback(`Order ORD-${orderId} marked delivered.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The operation could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitEscalate(event: React.FormEvent) {
    event.preventDefault();
    if (!escalatingItem) return;
    const { id, orderId } = escalatingItem;
    const reason = escalateReason.trim() || 'Escalated from healthcare workspace';
    setEscalatingItem(null);
    setBusyId(id);
    setError('');
    setFeedback('');
    try {
      await healthcare.escalateDiagnostic(id, reason);
      setFeedback(`Order ORD-${orderId} escalated.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The operation could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  async function referralAction(id: number, action: 'book' | 'complete') {
    setBusyId(id);
    setError('');
    setFeedback('');
    try {
      if (action === 'book') {
        const chosenDate = referralDates[id] || today;
        await healthcare.markReferralAppointmentBooked(id, chosenDate);
        setFeedback(`Referral appointment booked for ${chosenDate}.`);
      } else {
        await healthcare.completeReferral(id);
        setFeedback('Referral marked complete.');
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The referral could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  async function runAiAudit() {
    setAiBusy(true);
    try {
      const breached = records.filter((r) => r.breach && !r.reportDeliveredAt).length;
      const res = await automationApi.triggerWorkflow<object, { recommendation: string }>(
        'health-ai-symptom-guide',
        { queueSize: records.length, breachedCount: breached },
      );
      setAiAudit(
        res.status === 'success'
          ? res.data.recommendation
          : 'The AI audit is not available right now, so nothing was checked.',
      );
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
          Diagnostics and capacity
        </h1>
        <p className="mt-1 text-[12px] text-on-surface-variant">
          Track diagnostic report SLAs, daily doctor slot utilization, and active specialist referrals.
        </p>
      </div>

      {error ? (
        <FeedbackBanner
          variant="error"
          title="Unable to load diagnostics data"
          message={error}
          onRetry={() => {
            setLoading(true);
            void refresh();
          }}
        />
      ) : null}

      {feedback ? (
        <FeedbackBanner variant="success" message={feedback} onDismiss={() => setFeedback('')} />
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-[16px] font-bold tracking-[-0.01em] text-on-surface">Diagnostic report queue</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={aiBusy || loading}
              loading={aiBusy}
              leftIcon={<SparklesIcon size={15} />}
              onClick={() => void runAiAudit()}
            >
              {aiBusy ? 'Analyzing…' : 'AI SLA Audit'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              leftIcon={<RefreshIcon size={15} />}
              onClick={() => {
                setLoading(true);
                void refresh();
              }}
            >
              Refresh
            </Button>
          </div>
        </div>

        {aiAudit ? (
          <div className="flex flex-col gap-2 rounded-md border border-outline-variant bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <AnalyticsIcon size={18} className="text-[var(--primary)]" />
                <h3 className="text-[13px] font-semibold text-on-surface">AI SLA Audit Recommendations</h3>
              </div>
              <button
                type="button"
                onClick={() => setAiAudit('')}
                className="text-[12px] font-medium text-on-surface-variant hover:text-on-surface"
              >
                Dismiss
              </button>
            </div>
            <p className="rounded border border-outline-variant bg-surface-subtle p-3 text-[12px] text-on-surface">
              {aiAudit}
            </p>
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-md border border-outline-variant bg-surface p-6">
            <div className="space-y-3">
              <div className="h-9 animate-pulse rounded bg-surface-subtle" />
              <div className="h-11 animate-pulse rounded bg-surface-subtle" />
              <div className="h-11 animate-pulse rounded bg-surface-subtle" />
            </div>
          </div>
        ) : records.length === 0 ? (
          <EmptyPanel
            title="No diagnostic SLA records"
            description="There are no diagnostic report SLA records for this community."
          />
        ) : (
          <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="border-b border-outline-variant bg-surface-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Partner / test
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Order
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Patient account
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Due
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {records.map((record) => {
                    const status = diagnosticStatus(record);
                    return (
                      <tr key={record.id} className="transition-colors hover:bg-surface-subtle">
                        <td className="px-4 py-3">
                          <div className="text-[12px] font-semibold text-on-surface">{record.partnerName}</div>
                          <div className="text-[12px] text-on-surface-variant">{record.testCategory}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface tabular-nums">
                          {record.orderId}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                          {record.patientUserId}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-on-surface-variant tabular-nums">
                          {new Date(record.reportDueAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {record.reportDeliveredAt && record.escalated ? (
                            <span className="text-[12px] text-on-surface-variant">Completed</span>
                          ) : canManage ? (
                            <div className="inline-flex items-center gap-2">
                              {!record.reportDeliveredAt ? (
                                <Button
                                  size="sm"
                                  disabled={busyId === record.id}
                                  onClick={() => void markDelivered(record.id, record.orderId)}
                                >
                                  Mark delivered
                                </Button>
                              ) : null}
                              {!record.escalated ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === record.id}
                                  onClick={() => {
                                    setEscalateReason('');
                                    setEscalatingItem({ id: record.id, orderId: record.orderId });
                                  }}
                                >
                                  Escalate
                                </Button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[12px] text-on-surface-variant">View-only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <p className="text-[12px] text-on-surface-variant">
          Patient identifiers are shown as account IDs from the backend; use your approved clinical system for patient details.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold tracking-[-0.01em] text-on-surface">Doctor utilization</h2>
          <label className="flex items-center gap-2 text-[12px] text-on-surface-variant">
            Date
            <Input
              type="date"
              className="h-8 w-40 text-xs"
              value={utilDate}
              onChange={(e) => {
                if (e.target.value) setUtilDate(e.target.value);
              }}
            />
          </label>
        </div>

        {loading ? (
          <SkeletonCards count={3} />
        ) : utilization.length === 0 ? (
          <EmptyPanel
            title="No utilization records for selected date"
            description={`No doctor slot utilization records have been recorded for ${utilDate}.`}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {utilization.map((slot) => (
              <article
                key={slot.id}
                className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-on-surface">Doctor #{slot.doctorId}</h3>
                    <p className="text-[12px] text-on-surface-variant tabular-nums">Slot date {slot.slotDate}</p>
                  </div>
                  <StatusBadge tone="info" className="tabular-nums">
                    {slot.bookedSlots} / {slot.totalSlots} slots
                  </StatusBadge>
                </div>
                <dl className="grid grid-cols-3 gap-2 border-t border-outline-variant pt-2.5 text-center">
                  <div>
                    <dt className="text-[11px] font-medium text-on-surface-variant">Attended</dt>
                    <dd className="text-[14px] font-bold text-[var(--mana-success)] tabular-nums">
                      {slot.attendedSlots}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-on-surface-variant">No-shows</dt>
                    <dd className="text-[14px] font-bold text-[var(--mana-warning)] tabular-nums">
                      {slot.noShowSlots}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-on-surface-variant">Cancelled</dt>
                    <dd className="text-[14px] font-bold text-on-surface-variant tabular-nums">
                      {slot.cancelledSlots}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[16px] font-bold tracking-[-0.01em] text-on-surface">Referrals</h2>
        {loading ? (
          <div className="h-32 animate-pulse rounded-md border border-outline-variant bg-surface" />
        ) : referrals.length === 0 ? (
          <EmptyPanel
            title="No active referrals"
            description="There are currently no pending or scheduled specialist referrals for this community."
          />
        ) : (
          <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead className="border-b border-outline-variant bg-surface-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Patient account
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Referred to
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Urgency / status
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Reason
                    </th>
                    <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {referrals.map((referral) => (
                    <tr key={referral.id} className="align-top transition-colors hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface tabular-nums">
                        {referral.patientUserId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[12px] font-semibold text-on-surface">{referral.referredToName}</div>
                        <div className="text-[12px] text-on-surface-variant">
                          {referral.specialization || referral.referredToType}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={referralStatusTone(referral)}>
                          {referral.urgency || 'ROUTINE'} · {referral.status}
                        </StatusBadge>
                      </td>
                      <td className="max-w-sm px-4 py-3 text-[12px] text-on-surface-variant">{referral.reason}</td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {!referral.appointmentBooked && referral.status !== 'COMPLETED' ? (
                              <>
                                <Input
                                  aria-label={`Appointment date for referral #${referral.id}`}
                                  type="date"
                                  className="h-8 w-36 text-xs"
                                  value={referralDates[referral.id] || today}
                                  onChange={(e) => setReferralDates((prev) => ({ ...prev, [referral.id]: e.target.value }))}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === referral.id}
                                  onClick={() => void referralAction(referral.id, 'book')}
                                >
                                  Book
                                </Button>
                              </>
                            ) : null}
                            {referral.status !== 'COMPLETED' ? (
                              <Button
                                size="sm"
                                disabled={busyId === referral.id}
                                onClick={() => void referralAction(referral.id, 'complete')}
                              >
                                Complete
                              </Button>
                            ) : (
                              <span className="text-[12px] text-on-surface-variant">Completed</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[12px] text-on-surface-variant">View-only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <p className="text-[12px] text-on-surface-variant">
          Referral details are available only through the backend office policy and active community context.
        </p>
      </section>

      <NodControlPanel
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        defaultWorkflow={nodProfile.defaultWorkflows[0]}
        guardrails={nodProfile.guardrails}
      />

      <Modal
        open={Boolean(escalatingItem)}
        onClose={() => { if (busyId === null) setEscalatingItem(null); }}
        title={escalatingItem ? `Escalate diagnostic order ORD-${escalatingItem.orderId}` : 'Escalate diagnostic order'}
        description="Provide clinical or SLA escalation notes for the diagnostic lab partner."
        size="sm"
      >
        <form className="space-y-3" onSubmit={(e) => void submitEscalate(e)}>
          <label className="block space-y-1 text-xs font-medium">
            Escalation reason
            <Input
              autoFocus
              required
              maxLength={300}
              placeholder="e.g. Report delayed beyond 24h SLA"
              value={escalateReason}
              onChange={(e) => setEscalateReason(e.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busyId !== null} onClick={() => setEscalatingItem(null)}>Cancel</Button>
            <Button type="submit" disabled={busyId !== null || !escalateReason.trim()}>Escalate order</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
