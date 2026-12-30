import { useCallback, useEffect, useState } from 'react';
import { Button } from '@manacommunityapp/ui-kit';
import { FilterOffIcon, RefreshIcon } from './components/Icons';
import { ConfirmDialog, EmptyPanel, FeedbackBanner, KpiCard, StatusBadge } from './components/PortalPrimitives';
import { api } from './lib/api';
import { localDate } from './lib/dates';

type Followup = {
  id: number;
  appointmentId: number;
  patientUserId: number;
  doctorId: number;
  followupDueDate: string;
  reminderSent: boolean | null;
  completed: boolean | null;
};

export default function FollowupsPage({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<Followup[]>([]);
  const [filter, setFilter] = useState('');
  const [dueBy, setDueBy] = useState('');
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState<number | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Followup | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoaded(false);
    setError('');
    try {
      const pending = await api.get<Followup[]>('/healthcare/followups/pending');
      setRows(
        pending.map(({ id, appointmentId, patientUserId, doctorId, followupDueDate, reminderSent, completed }) => ({
          id,
          appointmentId,
          patientUserId,
          doctorId,
          followupDueDate,
          reminderSent,
          completed,
        })),
      );
      setLoaded(true);
    } catch {
      setRows([]);
      setError('Could not load prescription follow-ups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function complete(followup: Followup) {
    setCompleting(followup.id);
    setError('');
    setNotice('');
    try {
      await api.put<Followup>(`/healthcare/followups/${followup.id}/complete`, {});
      setRows((current) => current.filter((item) => item.id !== followup.id));
      setConfirmTarget(null);
      setNotice(`Follow-up #${followup.id} marked complete.`);
    } catch {
      setError('Could not complete the follow-up. Refresh the queue.');
      setLoaded(false);
      setRows([]);
      setConfirmTarget(null);
    } finally {
      setCompleting(null);
    }
  }

  const todayDate = localDate();
  const query = filter.trim().toLowerCase();
  const visibleRows = rows.filter(
    (row) =>
      (!dueBy || row.followupDueDate <= dueBy) &&
      [row.id, row.appointmentId, row.patientUserId, row.doctorId].some((value) => String(value).includes(query)),
  );
  const hasFilters = Boolean(query || dueBy);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
            Prescription follow-ups
          </h1>
          <p className="mt-1 text-[12px] text-on-surface-variant">
            {canManage
              ? 'Review pending follow-ups for your community and mark completed follow-ups.'
              : 'Review pending, overdue, and due-today prescription follow-up reminders.'}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={loading || completing !== null}
          leftIcon={<RefreshIcon size={15} />}
          onClick={() => void load()}
          className="self-start sm:self-center"
        >
          Refresh
        </Button>
      </div>

      {error ? (
        <FeedbackBanner
          variant="error"
          title="Could not load prescription follow-ups"
          message={error}
          onRetry={() => void load()}
        />
      ) : null}

      {notice ? <FeedbackBanner variant="success" message={notice} onDismiss={() => setNotice('')} /> : null}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="h-24 animate-pulse rounded-md border border-outline-variant bg-surface" />
            <div className="h-24 animate-pulse rounded-md border border-outline-variant bg-surface" />
            <div className="h-24 animate-pulse rounded-md border border-outline-variant bg-surface" />
          </div>
          <div className="h-44 animate-pulse rounded-md border border-outline-variant bg-surface" />
        </div>
      ) : loaded ? (
        <>
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <KpiCard label="Pending" value={rows.length} />
            <KpiCard
              label="Overdue"
              value={rows.filter((row) => row.followupDueDate < todayDate).length}
              valueClassName="text-error"
            />
            <KpiCard
              label="Due today"
              value={rows.filter((row) => row.followupDueDate === todayDate).length}
              valueClassName="text-[var(--mana-warning)]"
            />
          </section>

          <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-4 md:flex-row md:items-end">
            <div className="flex-1">
              <label htmlFor="fu-search" className="mb-1 block text-[12px] font-medium text-on-surface">
                Reference search
              </label>
              <input
                id="fu-search"
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Follow-up, patient, doctor or appointment ID"
                className="w-full rounded border border-outline-variant bg-surface px-3 py-1.5 text-[12px] text-on-surface placeholder:text-outline focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
              />
            </div>
            <div className="w-full md:w-52">
              <label htmlFor="fu-date" className="mb-1 block text-[12px] font-medium text-on-surface">
                Due on or before
              </label>
              <input
                id="fu-date"
                type="date"
                value={dueBy}
                onChange={(event) => setDueBy(event.target.value)}
                className="w-full rounded border border-outline-variant bg-surface px-3 py-1.5 text-[12px] text-on-surface focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFilter('');
                setDueBy('');
              }}
            >
              Clear filters
            </Button>
          </section>

          {visibleRows.length === 0 ? (
            <EmptyPanel
              icon={<FilterOffIcon size={20} />}
              title={hasFilters ? 'No matching follow-ups' : 'No pending follow-ups'}
              description={
                hasFilters
                  ? 'Adjust your reference search or due-date filter to see pending items.'
                  : 'All prescription follow-ups for this community are currently resolved.'
              }
              action={
                hasFilters ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFilter('');
                      setDueBy('');
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead className="border-b border-outline-variant bg-surface-subtle">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Follow-up ID
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Patient account
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Doctor ID
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Appointment ID
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Due date
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Reminder
                      </th>
                      <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {visibleRows.map((row) => {
                      const overdue = row.followupDueDate < todayDate;
                      const dueToday = row.followupDueDate === todayDate;
                      return (
                        <tr key={row.id} className="transition-colors hover:bg-surface-subtle">
                          <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface tabular-nums">
                            #{row.id}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                            #{row.patientUserId}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                            #{row.doctorId}
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant tabular-nums">
                            #{row.appointmentId}
                          </td>
                          <td className="px-4 py-3 text-[12px] text-on-surface tabular-nums">{row.followupDueDate}</td>
                          <td className="px-4 py-3 text-[12px] text-on-surface-variant">
                            {row.reminderSent ? 'Recorded' : 'Not sent'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge tone={overdue ? 'error' : dueToday ? 'warning' : 'info'}>
                              {overdue ? 'Overdue' : dueToday ? 'Due today' : 'Upcoming'}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canManage ? (
                              <Button
                                size="sm"
                                disabled={completing !== null}
                                onClick={() => setConfirmTarget(row)}
                              >
                                {completing === row.id ? 'Completing…' : 'Mark complete'}
                              </Button>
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
        </>
      ) : null}

      <ConfirmDialog
        open={confirmTarget !== null}
        title="Complete prescription follow-up?"
        description={
          confirmTarget ? (
            <>
              Confirm that follow-up{' '}
              <span className="font-mono font-semibold text-on-surface">#{confirmTarget.id}</span> has been resolved and
              should be removed from the pending queue.
            </>
          ) : null
        }
        confirmLabel="Mark complete"
        busy={confirmTarget !== null && completing === confirmTarget.id}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => {
          if (confirmTarget) void complete(confirmTarget);
        }}
      />
    </div>
  );
}
