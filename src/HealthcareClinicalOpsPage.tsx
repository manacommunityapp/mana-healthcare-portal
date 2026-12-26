import { useCallback, useEffect, useState } from 'react';
import { createHealthIntelligenceApi, createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import type { SharedPatientRecords } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const ext = createPortalModulesApi(api);
const hi = createHealthIntelligenceApi(api);
type HealthOpsTab = 'appointments' | 'doctors' | 'referrals-consents' | 'shared-records' | 'healthguard';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function HealthcareClinicalOpsPage({ canManage, isAdmin }: { canManage: boolean; isAdmin: boolean }) {
  const [tab, setTab] = useState<HealthOpsTab>('appointments');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [appointments, setAppointments] = useState<PortalRecord[]>([]);
  const [doctors, setDoctors] = useState<PortalRecord[]>([]);
  const [referrals, setReferrals] = useState<PortalRecord[]>([]);
  const [consents, setConsents] = useState<PortalRecord[]>([]);
  const [incidents, setIncidents] = useState<PortalRecord[]>([]);
  const [ambulances, setAmbulances] = useState<PortalRecord[]>([]);
  const [sharedRecords, setSharedRecords] = useState<SharedPatientRecords[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listDoctorAppointments(),
        isAdmin ? ext.listAdminDoctors() : [],
        ext.listHealthcareReferrals(),
        ext.listCaregiverConsents(),
        isAdmin ? ext.listHealthGuardAdminIncidents() : [],
        isAdmin ? ext.listHealthGuardAmbulances() : [],
        hi.listSharedWithMe(),
      ]);
      if (res[0].status === 'fulfilled') setAppointments(res[0].value);
      if (res[1].status === 'fulfilled') setDoctors(res[1].value);
      if (res[2].status === 'fulfilled') setReferrals(res[2].value);
      if (res[3].status === 'fulfilled') setConsents(res[3].value);
      if (res[4].status === 'fulfilled') setIncidents(res[4].value);
      if (res[5].status === 'fulfilled') setAmbulances(res[5].value);
      if (res[6].status === 'fulfilled') setSharedRecords(res[6].value);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Clinical Queue, Doctor Verification, Referrals & HealthGuard' : 'Clinical Queue & Referrals'}
        description={isAdmin
          ? 'Manage live patient appointments, verify medical practitioners, process specialist referrals & caregiver consents, and dispatch ambulances.'
          : 'Patient appointments, specialist referrals and caregiver consents.'}
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Doctor Queue" value={appointments.length} />
        {isAdmin ? <StatCard label="Clinicians" value={doctors.length} /> : null}
        <StatCard label="Active Referrals" value={referrals.length} helper={`Consents: ${consents.length}`} />
        {isAdmin ? <StatCard label="HealthGuard Incidents" value={incidents.length} helper={`Ambulances: ${ambulances.length}`} /> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['appointments', 'Appointments Queue'],
            ['doctors', 'Doctor Verification'],
            ['referrals-consents', 'Referrals & Consents'],
            ['shared-records', 'Consented Patient Records'],
            ['healthguard', 'HealthGuard Dispatch'],
          ] as Array<[HealthOpsTab, string]>
        ).filter(([id]) => isAdmin || (id !== 'doctors' && id !== 'healthguard')).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading clinical operations" /></div> : null}

      {!loading && tab === 'appointments' && (
        <div className="grid gap-3 md:grid-cols-2">
          {appointments.length === 0 ? <EmptyState title="No doctor queue items" description="Scheduled resident consultations appear here." /> : appointments.map((apt, idx) => (
            <Card key={String(apt.uuid ?? apt.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
              <div><p className="font-semibold">{textOf(apt, 'patientName', 'residentName')}</p><p className="text-xs text-slate-500">{textOf(apt, 'scheduledAt', 'slot')} · {textOf(apt, 'status')}</p></div>
              {apt.uuid ? (
                <Button size="sm" disabled={busy} onClick={() => void runAction('Appointment marked completed.', () => ext.updateDoctorAppointmentStatus(String(apt.uuid), { status: 'COMPLETED' }))}>Complete</Button>
              ) : null}
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'doctors' && (
        <div className="grid gap-3 md:grid-cols-2">
          {doctors.length === 0 ? <EmptyState title="No doctors in directory" description="Registered physicians awaiting credential checks appear here." /> : doctors.map((doc, idx) => (
            <Card key={String(doc.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
              <div><p className="font-semibold">{textOf(doc, 'name', 'fullName')}</p><p className="text-xs text-slate-500">{textOf(doc, 'specialization')} · Verified: {String(doc.verified ?? false)}</p></div>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Doctor verification updated.', () => ext.verifyAdminDoctor(String(doc.id ?? idx), !Boolean(doc.verified)))}>
                {doc.verified ? 'Revoke' : 'Verify'}
              </Button>
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'referrals-consents' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Specialist Referrals</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {referrals.length === 0 ? <EmptyState title="No referrals" description="Cross-clinic referrals appear here." /> : referrals.map((ref, idx) => (
                <div key={String(ref.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div><p className="font-semibold">{textOf(ref, 'patientName', 'specialty')}</p><p className="text-xs text-slate-500">{textOf(ref, 'status')}</p></div>
                  {canManage ? <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Referral accepted.', () => ext.acceptHealthcareReferral(String(ref.id ?? idx)))}>Accept</Button>
                    <Button size="sm" disabled={busy} onClick={() => void runAction('Referral completed.', () => ext.completeHealthcareReferral(String(ref.id ?? idx)))}>Complete</Button>
                  </div> : null}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Caregiver Access Consents</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {consents.length === 0 ? <EmptyState title="No caregiver consents" description="Family health delegation permissions appear here." /> : consents.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(c, 'caregiverName', 'patientName')}</span>
                  <Badge variant="success">{textOf(c, 'status', 'scope')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'shared-records' && (
        <Card>
          <CardHeader><CardTitle>Resident-Consented Shared Records ({sharedRecords.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {sharedRecords.length === 0 ? (
              <EmptyState title="No consented patient records" description="Records appear here only when a resident grants explicit sharing consent to your account." />
            ) : (
              sharedRecords.map((sr) => (
                <div key={sr.grantUuid} className="space-y-2 rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{sr.patientName}</span>
                    <Badge variant="success">Scopes: {sr.grantedScopes.join(', ')}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">Purpose: {sr.purpose}{sr.validUntil ? ` · Valid until ${sr.validUntil.slice(0, 10)}` : ''}</p>
                  {sr.biomarkers.length > 0 && (
                    <div className="text-xs text-slate-700">
                      Biomarkers: {sr.biomarkers.map((b) => `${b.biomarkerName}: ${b.numericValue} ${b.unit} (${b.observedDate})`).join(' · ')}
                    </div>
                  )}
                  {sr.medicalRecords.length > 0 && (
                    <div className="text-xs text-slate-700">
                      Records: {sr.medicalRecords.map((r) => `${r.title} (${r.recordDate})`).join(', ')}
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'healthguard' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>HealthGuard Emergency Incidents</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {incidents.length === 0 ? <EmptyState title="No active medical incidents" description="Resident panic/medical escalations appear here." /> : incidents.map((inc, idx) => (
                <div key={String(inc.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(inc, 'residentName', 'type')}</span>
                  <Badge variant="danger">{textOf(inc, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Ambulance Dispatches</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {ambulances.length === 0 ? <EmptyState title="No ambulance requests" description="Active emergency ambulance dispatches appear here." /> : ambulances.map((a, idx) => (
                <div key={String(a.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(a, 'pickupLocation', 'patientName')}</span>
                  <Badge>{textOf(a, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
