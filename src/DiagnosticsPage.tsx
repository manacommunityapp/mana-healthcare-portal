import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createAutomationApi, createHealthcareApi, type HealthcareDiagnosticsSla, type HealthcareDoctorUtilization, type HealthcareReferral } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';
import { localDate } from './lib/dates';

const healthcare = createHealthcareApi(api);
const automationApi = createAutomationApi();

export default function DiagnosticsPage({ canManage }: { canManage: boolean }) {
  const [today] = useState(() => localDate());
  const [records, setRecords] = useState<HealthcareDiagnosticsSla[]>([]);
  const [utilization, setUtilization] = useState<HealthcareDoctorUtilization[]>([]);
  const [referrals, setReferrals] = useState<HealthcareReferral[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [aiAudit, setAiAudit] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const refresh = useCallback(async () => {
    setError('');
    try {
      const [diagnostics, slots, referralRows] = await Promise.all([healthcare.listDiagnostics(), healthcare.getUtilizationForDate(today), healthcare.listReferrals()]);
      setRecords(diagnostics);
      setUtilization(slots);
      setReferrals(referralRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load healthcare operations.');
    } finally { setLoading(false); }
  }, [today]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function act(id: number, action: 'delivered' | 'escalate') {
    setBusyId(id); setError('');
    try {
      if (action === 'delivered') await healthcare.markDiagnosticDelivered(id);
      else await healthcare.escalateDiagnostic(id, 'Escalated from healthcare workspace');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The operation could not be updated.'); }
    finally { setBusyId(null); }
  }

  async function referralAction(id: number, action: 'book' | 'complete') {
    setBusyId(id); setError('');
    try {
      if (action === 'book') await healthcare.markReferralAppointmentBooked(id, today);
      else await healthcare.completeReferral(id);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The referral could not be updated.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-6">
    <PageHeader title="Diagnostics and capacity" description="Track diagnostic report SLAs and today's doctor slot utilization for your active community." />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    <Card><CardContent className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Diagnostic report queue</h2>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={aiBusy || loading} onClick={() => void (async () => {
            setAiBusy(true);
            try {
              const breached = records.filter((r) => r.breach && !r.reportDeliveredAt).length;
              const res = await automationApi.triggerWorkflow<object, { recommendation: string }>(
                'health-ai-symptom-guide',
                { queueSize: records.length, breachedCount: breached },
              );
              setAiAudit(res.status === 'success' ? res.data.recommendation : 'The AI audit is not available right now, so nothing was checked.');
            } finally { setAiBusy(false); }
          })()}>{aiBusy ? 'Analyzing…' : 'AI SLA Audit'}</Button>
          <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>Refresh</Button>
        </div>
      </div>
      {aiAudit ? <p className="mb-3 rounded-lg border border-indigo-200 bg-indigo-50 p-2.5 text-xs text-indigo-900">{aiAudit}</p> : null}
      {loading ? <Spinner label="Loading diagnostics" /> : records.length === 0 ? <p className="text-sm text-slate-600">No diagnostic SLA records for this community.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Partner / test</th><th className="p-2">Order</th><th className="p-2">Patient user</th><th className="p-2">Due</th><th className="p-2">Status</th><th className="p-2">Actions</th></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="border-b last:border-0"><td className="p-2"><div className="font-medium">{record.partnerName}</div><div className="text-slate-500">{record.testCategory}</div></td><td className="p-2">{record.orderId}</td><td className="p-2">{record.patientUserId}</td><td className="p-2">{new Date(record.reportDueAt).toLocaleString()}</td><td className="p-2"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${record.reportDeliveredAt ? 'bg-emerald-50 text-emerald-700' : record.breach ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-700'}`}>{record.reportDeliveredAt ? 'Delivered' : record.breach ? 'Breached' : record.escalated ? 'Escalated' : 'Open'}</span></td><td className="p-2"><div className="flex gap-2">{canManage && !record.reportDeliveredAt ? <Button size="sm" disabled={busyId === record.id} onClick={() => void act(record.id, 'delivered')}>Mark delivered</Button> : null}{canManage && !record.escalated ? <Button size="sm" variant="outline" disabled={busyId === record.id} onClick={() => void act(record.id, 'escalate')}>Escalate</Button> : null}</div></td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-slate-500">Patient identifiers are shown as account IDs from the backend; use your approved clinical system for patient details.</p>
    </CardContent></Card>
    <Card><CardContent className="p-5"><h2 className="mb-4 font-semibold">Doctor utilization · {today}</h2>{loading ? <Spinner label="Loading utilization" /> : utilization.length === 0 ? <p className="text-sm text-slate-600">No utilization records for today.</p> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{utilization.map((slot) => <div key={slot.id} className="rounded-lg border p-3"><div className="font-medium">Doctor {slot.doctorId}</div><div className="mt-2 text-sm text-slate-600">Booked {slot.bookedSlots}/{slot.totalSlots} · Attended {slot.attendedSlots}</div><div className="text-sm text-slate-600">No-shows {slot.noShowSlots} · Cancelled {slot.cancelledSlots}</div></div>)}</div>}</CardContent></Card>
    <Card><CardContent className="p-5"><h2 className="mb-4 font-semibold">Referrals</h2>{loading ? <Spinner label="Loading referrals" /> : referrals.length === 0 ? <p className="text-sm text-slate-600">No referrals for this community.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Patient account</th><th className="p-2">Referred to</th><th className="p-2">Urgency / status</th><th className="p-2">Reason</th><th className="p-2">Actions</th></tr></thead><tbody>{referrals.map((referral) => <tr key={referral.id} className="border-b align-top last:border-0"><td className="p-2">{referral.patientUserId}</td><td className="p-2"><div className="font-medium">{referral.referredToName}</div><div className="text-slate-500">{referral.specialization || referral.referredToType}</div></td><td className="p-2"><div>{referral.urgency || 'ROUTINE'}</div><div className="text-slate-500">{referral.status}</div></td><td className="max-w-sm p-2">{referral.reason}</td><td className="p-2"><div className="flex gap-2">{canManage && !referral.appointmentBooked && referral.status !== 'COMPLETED' ? <Button size="sm" variant="outline" disabled={busyId === referral.id} onClick={() => void referralAction(referral.id, 'book')}>Book today</Button> : null}{canManage && referral.status !== 'COMPLETED' ? <Button size="sm" disabled={busyId === referral.id} onClick={() => void referralAction(referral.id, 'complete')}>Complete</Button> : null}</div></td></tr>)}</tbody></table></div>}<p className="mt-3 text-xs text-slate-500">Referral details are available only through the backend office policy and active community context.</p></CardContent></Card>
  </div>;
}
