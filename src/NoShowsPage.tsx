import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createHealthcareApi, type HealthcareAppointmentNoShow } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const healthcare = createHealthcareApi(api);

export default function NoShowsPage({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<HealthcareAppointmentNoShow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try { setRows(await healthcare.listNoShows()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load no-show records.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function update(id: number, waive: boolean) {
    const reason = waive ? window.prompt('Enter the waiver reason:')?.trim() : '';
    if (waive && !reason) return;
    setBusyId(id); setError('');
    try {
      if (waive) await healthcare.waiveNoShowFee(id, reason!);
      else await healthcare.confirmNoShow(id);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The no-show record could not be updated.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <PageHeader title="Appointment no-shows" description="Review no-show records for the active community. Confirm the charge or record a reasoned waiver." />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    <Card><CardContent className="p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Review queue</h2><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div>
      {loading ? <Spinner label="Loading no-show records" /> : rows.length === 0 ? <p className="text-sm text-slate-600">No appointment no-shows are recorded for this community.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Time</th><th className="p-2">Appointment</th><th className="p-2">Doctor</th><th className="p-2">Patient account</th><th className="p-2">Fee / review</th><th className="p-2">Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-b last:border-0"><td className="p-2">{row.noShowAt ? new Date(row.noShowAt).toLocaleString() : '—'}</td><td className="p-2">{row.appointmentId}</td><td className="p-2">{row.doctorId}</td><td className="p-2">{row.patientUserId}</td><td className="p-2"><div>{row.feeCharged == null ? 'No fee' : `₹${row.feeCharged}`} · {row.reviewedBy ? row.feeWaived ? 'Waived' : 'Confirmed' : 'pending review'}</div>{row.waiverReason ? <div className="max-w-xs text-xs text-slate-500">{row.waiverReason}</div> : null}</td><td className="p-2">{canManage ? <div className="flex gap-2"><Button size="sm" disabled={busyId === row.id || row.reviewedBy != null} onClick={() => void update(row.id, false)}>Confirm</Button><Button size="sm" variant="outline" disabled={busyId === row.id || row.reviewedBy != null} onClick={() => void update(row.id, true)}>Waive fee</Button></div> : null}</td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-slate-500">Waive and confirm actions are checked against the caller's community by the backend.</p>
    </CardContent></Card>
  </div>;
}
