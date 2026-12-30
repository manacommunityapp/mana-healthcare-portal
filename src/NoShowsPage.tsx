import { useCallback, useEffect, useState } from 'react';
import { Button } from '@manacommunityapp/ui-kit';
import { createHealthcareApi, type HealthcareAppointmentNoShow } from '@manacommunityapp/api-sdk';
import { RefreshIcon } from './components/Icons';
import { EmptyPanel, FeedbackBanner, ReasonPromptDialog, StatusBadge } from './components/PortalPrimitives';
import { api } from './lib/api';

const healthcare = createHealthcareApi(api);

export default function NoShowsPage({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<HealthcareAppointmentNoShow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [waiveTarget, setWaiveTarget] = useState<HealthcareAppointmentNoShow | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      setRows(await healthcare.listNoShows());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load no-show records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function confirmNoShow(row: HealthcareAppointmentNoShow) {
    setBusyId(row.id);
    setError('');
    setFeedback('');
    try {
      await healthcare.confirmNoShow(row.id);
      setFeedback(`No-show for appointment #${row.appointmentId} confirmed.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The no-show record could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitWaiver(reason: string) {
    if (!waiveTarget) return;
    const target = waiveTarget;
    setBusyId(target.id);
    setError('');
    setFeedback('');
    try {
      await healthcare.waiveNoShowFee(target.id, reason);
      setWaiveTarget(null);
      setFeedback(`Fee waived for appointment #${target.appointmentId}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The no-show record could not be updated.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
            Appointment no-shows
          </h1>
          <p className="mt-1 text-[12px] text-on-surface-variant">
            Review no-show records for the active community. Confirm charges or record a reasoned waiver.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={loading}
          leftIcon={<RefreshIcon size={15} />}
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          className="self-start sm:self-center"
        >
          Refresh
        </Button>
      </div>

      {error ? (
        <FeedbackBanner
          variant="error"
          title="Could not load no-show records"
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

      {loading ? (
        <div className="space-y-3 rounded-md border border-outline-variant bg-surface p-6">
          <div className="h-9 animate-pulse rounded bg-surface-subtle" />
          <div className="h-11 animate-pulse rounded bg-surface-subtle" />
          <div className="h-11 animate-pulse rounded bg-surface-subtle" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyPanel
          title="No appointment no-shows"
          description="No appointment no-shows are recorded for this community."
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="border-b border-outline-variant bg-surface-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Time
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Appointment
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Doctor
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Patient account
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Fee / review status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {rows.map((row) => {
                  const reviewed = row.reviewedBy != null;
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-surface-subtle">
                      <td className="px-4 py-3 text-[12px] text-on-surface-variant tabular-nums">
                        {row.noShowAt ? new Date(row.noShowAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface tabular-nums">
                        #{row.appointmentId}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-on-surface tabular-nums">
                        #{row.doctorId}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                        #{row.patientUserId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={reviewed ? (row.feeWaived ? 'success' : 'info') : 'warning'}
                          >
                            {reviewed ? (row.feeWaived ? 'Waived' : 'Confirmed') : 'Pending review'}
                          </StatusBadge>
                          <span className="text-[12px] text-on-surface-variant tabular-nums">
                            {row.feeCharged == null ? 'No fee' : `₹${row.feeCharged}`}
                          </span>
                        </div>
                        {row.waiverReason ? (
                          <p className="mt-1 max-w-xs text-[11px] text-on-surface-variant">{row.waiverReason}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          reviewed ? (
                            <span className="text-[12px] text-on-surface-variant">Reviewed</span>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <Button
                                size="sm"
                                disabled={busyId === row.id}
                                onClick={() => void confirmNoShow(row)}
                              >
                                Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === row.id}
                                onClick={() => setWaiveTarget(row)}
                              >
                                Waive fee
                              </Button>
                            </div>
                          )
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
        Waive and confirm actions are checked against the caller&apos;s community by the backend.
      </p>

      <ReasonPromptDialog
        open={waiveTarget !== null}
        title="Waive no-show fee"
        description={
          waiveTarget ? (
            <>
              Provide an operational reason for waiving{' '}
              <span className="font-mono font-semibold text-on-surface">#{waiveTarget.appointmentId}</span>.
            </>
          ) : null
        }
        label="Waiver reason (required)"
        placeholder="e.g., Patient notified clinic of emergency transport delay"
        confirmLabel="Confirm waiver"
        busy={waiveTarget !== null && busyId === waiveTarget.id}
        onCancel={() => setWaiveTarget(null)}
        onSubmit={(reason) => void submitWaiver(reason)}
      />
    </div>
  );
}
