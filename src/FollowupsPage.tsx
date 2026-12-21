import { useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type Followup = {
  id: number;
  appointmentId: number;
  patientUserId: number;
  doctorId: number;
  followupDueDate: string;
  reminderSent: boolean | null;
  completed: boolean | null;
};

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function FollowupsPage({ allowed }: { allowed: boolean }) {
  if (!allowed) return <Card><CardContent className="p-6">
    <PageHeader title="Prescription follow-ups" description="An authorised community healthcare office account is required." />
  </CardContent></Card>;
  return <FollowupQueue />;
}

function FollowupQueue() {
  const [rows, setRows] = useState<Followup[]>([]);
  const [filter, setFilter] = useState('');
  const [dueBy, setDueBy] = useState('');
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loaded, setLoaded] = useState(false);

  async function load() {
    setLoading(true);
    setLoaded(false);
    setError('');
    try {
      const pending = await api.get<Followup[]>('/healthcare/followups/pending');
      setRows(pending.map(({ id, appointmentId, patientUserId, doctorId, followupDueDate, reminderSent, completed }) => ({
        id, appointmentId, patientUserId, doctorId, followupDueDate, reminderSent, completed,
      })));
      setLoaded(true);
    } catch {
      setRows([]);
      setError('Could not load prescription follow-ups.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function complete(followup: Followup) {
    if (!window.confirm(`Mark follow-up #${followup.id} as completed?`)) return;
    setCompleting(followup.id);
    setError('');
    setNotice('');
    try {
      await api.put<Followup>(`/healthcare/followups/${followup.id}/complete`, {});
      setRows((current) => current.filter((item) => item.id !== followup.id));
      setNotice('Follow-up marked complete.');
    } catch {
      setError('Could not complete the follow-up. Refresh the queue.');
      setLoaded(false);
      setRows([]);
    } finally {
      setCompleting(null);
    }
  }

  const todayDate = today();
  const query = filter.trim().toLowerCase();
  const visibleRows = rows.filter((row) =>
    (!dueBy || row.followupDueDate <= dueBy) &&
    [row.id, row.appointmentId, row.patientUserId, row.doctorId].some((value) => String(value).includes(query))
  );

  return <div className="space-y-5">
    <PageHeader title="Prescription follow-ups" description="Review pending follow-ups for your community and mark completed follow-ups." actions={<Button variant="outline" disabled={loading || completing !== null} onClick={() => void load()}>Refresh</Button>} />
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <Spinner label="Loading prescription follow-ups" /> : loaded && <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Pending" value={rows.length} />
        <StatCard label="Overdue" value={rows.filter((row) => row.followupDueDate < todayDate).length} />
        <StatCard label="Due today" value={rows.filter((row) => row.followupDueDate === todayDate).length} />
      </div>
      <Card><CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-48 flex-1 space-y-1 text-sm">Search by reference<Input placeholder="Follow-up, patient, doctor or appointment ID" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
          <label className="space-y-1 text-sm">Due on or before<Input type="date" value={dueBy} onChange={(event) => setDueBy(event.target.value)} /></label>
          <Button variant="outline" onClick={() => { setFilter(''); setDueBy(''); }}>Clear filters</Button>
        </div>
        <h2 className="font-semibold">Pending follow-ups ({visibleRows.length})</h2>
        {visibleRows.length === 0 && <p className="text-sm text-slate-500">No matching pending follow-ups.</p>}
        {visibleRows.map((row) => <article key={row.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Follow-up #{row.id}</h3>
              <p className="text-sm text-slate-600">Patient #{row.patientUserId} · Doctor #{row.doctorId} · Appointment #{row.appointmentId}</p>
            </div>
            <Badge variant={row.followupDueDate < todayDate ? 'danger' : row.followupDueDate === todayDate ? 'warning' : 'info'}>
              {row.followupDueDate < todayDate ? 'Overdue' : row.followupDueDate === todayDate ? 'Due today' : 'Upcoming'}
            </Badge>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Due date</dt><dd>{row.followupDueDate}</dd></div>
            <div><dt className="text-slate-500">Reminder recorded</dt><dd>{row.reminderSent ? 'Yes' : 'No'}</dd></div>
          </dl>
          <Button size="sm" disabled={completing !== null} onClick={() => void complete(row)}>{completing === row.id ? 'Completing…' : 'Mark complete'}</Button>
        </article>)}
      </CardContent></Card>
    </>}
  </div>;
}
