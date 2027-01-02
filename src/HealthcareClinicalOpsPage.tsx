import { useCallback, useEffect, useState } from 'react';
import { createHealthIntelligenceApi, createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import type { SharedPatientRecords } from '@manacommunityapp/types';
import { Button, Input, Modal } from '@manacommunityapp/ui-kit';
import { RefreshIcon, VisibilityIcon } from './components/Icons';
import { EmptyPanel, FeedbackBanner, KpiCard, StatusBadge } from './components/PortalPrimitives';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';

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

function statusToneOf(raw: string): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  const value = raw.toUpperCase();
  if (value.includes('COMPLET') || value.includes('ACTIVE') || value.includes('VERIF')) return 'success';
  if (value.includes('WAIT') || value.includes('PEND') || value.includes('URGENT')) return 'warning';
  if (value.includes('CRIT') || value.includes('HIGH') || value.includes('EMERG') || value.includes('OPEN')) return 'error';
  return 'info';
}

type AppointmentStep = { status: string; label: string; done: string; variant: 'primary' | 'outline' };

/** What a doctor may do next: a request is confirmed first, and only a confirmed visit can be completed. */
function nextAppointmentSteps(status: string): AppointmentStep[] {
  const decline: AppointmentStep = { status: 'CANCELLED', label: 'Cancel visit', done: 'Appointment cancelled.', variant: 'outline' };
  switch (status.toUpperCase()) {
    case 'REQUESTED':
      return [{ status: 'CONFIRMED', label: 'Confirm', done: 'Appointment confirmed.', variant: 'primary' }, { ...decline, label: 'Decline', done: 'Appointment declined.' }];
    case 'CONFIRMED':
      return [
        { status: 'COMPLETED', label: 'Complete', done: 'Appointment marked completed.', variant: 'primary' },
        { status: 'NO_SHOW', label: 'No show', done: 'Appointment marked as no show.', variant: 'outline' },
        decline,
      ];
    default:
      return [];
  }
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
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosForm, setSosForm] = useState({
    description: '',
    locationAddress: '',
    severity: 'LEVEL_3_POSSIBLE_EMERGENCY',
  });
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [doctorForm, setDoctorForm] = useState({
    name: '',
    phone: '',
    specialty: '',
    qualifications: '',
    experienceYears: '',
    registrationNumber: '',
    medicalCouncil: '',
    clinicName: '',
    clinicAddress: '',
    consultationFee: '500',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.listDoctorAppointments(),
        isAdmin ? ext.listAdminDoctors() : Promise.resolve([] as PortalRecord[]),
        ext.listHealthcareReferrals(),
        ext.listCaregiverConsents(),
        isAdmin ? ext.listHealthGuardAdminIncidents() : Promise.resolve([] as PortalRecord[]),
        isAdmin ? ext.listHealthGuardAmbulances() : Promise.resolve([] as PortalRecord[]),
        hi.listSharedWithMe(),
      ]);
      const names = ['appointments', 'referrals', 'consents', 'shared records'];
      const tracked: PromiseSettledResult<unknown>[] = [res[0], res[2], res[3], res[6]];
      if (isAdmin) {
        names.push('clinicians', 'incidents', 'ambulances');
        tracked.push(res[1], res[4], res[5]);
      }
      setProblems(findLoadProblems(names, tracked));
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

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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

  const tabs: Array<{ id: HealthOpsTab; label: string; count: number; danger?: boolean }> = (
    [
      { id: 'appointments' as const, label: 'Appointments Queue', count: appointments.length },
      { id: 'doctors' as const, label: 'Doctor Verification', count: doctors.length },
      { id: 'referrals-consents' as const, label: 'Referrals & Consents', count: referrals.length + consents.length },
      { id: 'shared-records' as const, label: 'Consented Patient Records', count: sharedRecords.length },
      {
        id: 'healthguard' as const,
        label: 'HealthGuard Dispatch',
        count: incidents.length + ambulances.length,
        danger: incidents.length > 0,
      },
    ]
  ).filter((item) => isAdmin || (item.id !== 'doctors' && item.id !== 'healthguard'));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
            Clinical operations
          </h1>
          <p className="mt-1 text-[12px] text-on-surface-variant">
            {isAdmin
              ? 'Coordinate appointment queues, clinician verification, referrals, consented records, and emergency dispatch.'
              : 'Inspect active appointment queues, specialist referrals, caregiver consents, and consented patient records.'}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-center">
          {!canManage ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-[12px] font-medium text-on-surface-container">
              <VisibilityIcon size={15} />
              <span>View-only role</span>
            </span>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            leftIcon={<RefreshIcon size={15} />}
            onClick={() => void loadAll()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {notice ? (
        <FeedbackBanner variant={notice.variant} message={notice.text} onDismiss={() => setNotice(null)} />
      ) : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <section className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${isAdmin ? 'xl:grid-cols-4' : ''}`}>
        <KpiCard label="Doctor queue" value={appointments.length} helper="Scheduled resident consultations" />
        {isAdmin ? (
          <KpiCard
            label="Clinicians"
            value={doctors.length}
            icon={
              <span className="rounded bg-surface-container px-2 py-0.5 text-[11px] font-semibold text-on-surface-container">
                Admin
              </span>
            }
            helper={`${doctors.filter((d) => !Boolean(d.verified)).length} pending verification`}
          />
        ) : null}
        <KpiCard
          label="Referrals & consents"
          value={referrals.length + consents.length}
          helper={`${referrals.length} referrals · ${consents.length} consents`}
        />
        {isAdmin ? (
          <KpiCard
            label="HealthGuard"
            value={incidents.length}
            valueClassName={incidents.length > 0 ? 'text-error' : 'text-on-surface'}
            icon={
              <span className="rounded bg-surface-container px-2 py-0.5 text-[11px] font-semibold text-on-surface-container">
                Admin
              </span>
            }
            helper={`${ambulances.length} ambulance dispatches`}
          />
        ) : null}
      </section>

      <div className="overflow-x-auto border-b border-outline-variant">
        <div role="tablist" aria-label="Clinical operations workflows" className="flex min-w-max items-center gap-1">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-[12px] transition-colors ${
                  active
                    ? 'border-[var(--primary)] font-semibold text-[var(--primary)]'
                    : 'border-transparent font-medium text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    item.danger
                      ? 'bg-error-container text-on-error-container'
                      : active
                        ? 'bg-primary-container text-on-primary-container'
                        : 'bg-surface-container text-on-surface-container'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 rounded-md border border-outline-variant bg-surface p-6">
          <div className="h-9 animate-pulse rounded bg-surface-subtle" />
          <div className="h-12 animate-pulse rounded bg-surface-subtle" />
          <div className="h-12 animate-pulse rounded bg-surface-subtle" />
        </div>
      ) : null}

      {!loading && tab === 'appointments' ? (
        appointments.length === 0 ? (
          <EmptyPanel title="No doctor queue items" description="Scheduled resident consultations appear here." />
        ) : (
          <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead className="border-b border-outline-variant bg-surface-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Patient / resident
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Scheduled time
                    </th>
                    <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Status
                    </th>
                    {canManage ? (
                      <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Action
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {appointments.map((apt, idx) => {
                    const statusText = textOf(apt, 'status');
                    return (
                      <tr key={String(apt.appointmentUuid ?? idx)} className="hover:bg-surface-subtle">
                        <td className="px-4 py-3 text-[12px] font-medium text-on-surface">
                          {textOf(apt, 'patientName', 'residentName')}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-on-surface-variant tabular-nums">
                          {`${textOf(apt, 'slotDate')} ${String(apt.slotStartTime ?? '').slice(0, 5)}`.trim()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={statusToneOf(statusText)}>{statusText}</StatusBadge>
                        </td>
                        {canManage ? (
                          <td className="px-4 py-3 text-right">
                            {apt.appointmentUuid && nextAppointmentSteps(statusText).length > 0 ? (
                              <div className="flex justify-end gap-2">
                                {nextAppointmentSteps(statusText).map((step) => (
                                  <Button
                                    key={step.status}
                                    size="sm"
                                    variant={step.variant}
                                    disabled={busy}
                                    onClick={() =>
                                      void runAction(step.done, () =>
                                        ext.updateDoctorAppointmentStatus(String(apt.appointmentUuid), { status: step.status }),
                                      )
                                    }
                                  >
                                    {step.label}
                                  </Button>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[12px] text-on-surface-variant">—</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : null}

      {!loading && tab === 'doctors' && isAdmin ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setDoctorModalOpen(true)}>
              Register clinician
            </Button>
          </div>
          {doctors.length === 0 ? (
            <EmptyPanel
              title="No doctors in directory"
              description="Registered physicians awaiting credential checks appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {doctors.map((doc, idx) => {
                const verified = Boolean(doc.verified);
                return (
                  <article
                    key={String(doc.id ?? idx)}
                    className="flex flex-col justify-between gap-4 rounded-md border border-outline-variant bg-surface p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-[14px] font-bold text-on-surface">{textOf(doc, 'name', 'fullName')}</h3>
                        <p className="text-[12px] text-on-surface-variant">{textOf(doc, 'specialty')}</p>
                        <p className="mt-1 font-mono text-[11px] text-on-surface-variant">
                          Reg: {textOf(doc, 'registrationNumber')} · {textOf(doc, 'medicalCouncil')}
                        </p>
                      </div>
                      <StatusBadge tone={verified ? 'success' : 'warning'}>
                        {verified ? 'Verified' : 'Unverified'}
                      </StatusBadge>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-outline-variant pt-3">
                      <Button
                        size="sm"
                        variant={verified ? 'danger' : 'primary'}
                        disabled={busy || doc.id == null}
                        onClick={() =>
                          doc.id != null &&
                          void runAction('Doctor verification updated.', () =>
                            ext.verifyAdminDoctor(String(doc.id), !verified),
                          )
                        }
                      >
                        {verified ? 'Revoke' : 'Verify'}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'referrals-consents' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-5">
            <h2 className="text-[14px] font-bold text-on-surface">Specialist referrals</h2>
            {referrals.length === 0 ? (
              <EmptyPanel title="No referrals" description="Cross-clinic referrals appear here." />
            ) : (
              <div className="divide-y divide-outline-variant">
                {referrals.map((ref, idx) => (
                  <div key={String(ref.id ?? idx)} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-[12px] font-semibold text-on-surface">
                        {textOf(ref, 'patientName', 'specialty')}
                      </p>
                      <p className="text-[12px] text-on-surface-variant">{textOf(ref, 'status')}</p>
                    </div>
                    {canManage ? (
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || ref.id == null}
                          onClick={() =>
                            ref.id != null &&
                            void runAction('Referral accepted.', () => ext.acceptHealthcareReferral(String(ref.id)))
                          }
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy || ref.id == null}
                          onClick={() =>
                            ref.id != null &&
                            void runAction('Referral completed.', () =>
                              ext.completeHealthcareReferral(String(ref.id)),
                            )
                          }
                        >
                          Complete
                        </Button>
                      </div>
                    ) : (
                      <StatusBadge tone={statusToneOf(textOf(ref, 'status'))}>{textOf(ref, 'status')}</StatusBadge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-5">
            <h2 className="text-[14px] font-bold text-on-surface">Caregiver access consents</h2>
            {consents.length === 0 ? (
              <EmptyPanel
                title="No caregiver consents"
                description="Family health delegation permissions appear here."
              />
            ) : (
              <div className="divide-y divide-outline-variant">
                {consents.map((c, idx) => (
                  <div key={String(c.id ?? idx)} className="flex items-center justify-between gap-3 py-3">
                    <span className="text-[12px] font-medium text-on-surface">
                      {textOf(c, 'caregiverName', 'patientName')}
                    </span>
                    <StatusBadge tone="success">{textOf(c, 'status', 'scope')}</StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {!loading && tab === 'shared-records' ? (
        sharedRecords.length === 0 ? (
          <EmptyPanel
            title="No consented patient records"
            description="Records appear here only when a resident grants explicit sharing consent to your account."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sharedRecords.map((sr) => (
              <article
                key={sr.grantUuid}
                className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-bold text-on-surface">{sr.patientName}</h3>
                    <p className="text-[12px] text-on-surface-variant">Purpose: {sr.purpose}</p>
                  </div>
                  <StatusBadge tone="info">Scopes: {sr.grantedScopes.join(', ')}</StatusBadge>
                </div>
                {sr.validUntil ? (
                  <dl className="grid grid-cols-1 gap-2 border-t border-outline-variant pt-2.5 text-[12px]">
                    <div>
                      <dt className="text-on-surface-variant">Valid until</dt>
                      <dd className="font-medium text-on-surface tabular-nums">{sr.validUntil.slice(0, 10)}</dd>
                    </div>
                  </dl>
                ) : null}
                {sr.biomarkers.length > 0 ? (
                  <div className="rounded border border-outline-variant bg-surface-subtle p-3 text-[12px] text-on-surface">
                    Biomarkers:{' '}
                    {sr.biomarkers
                      .map((b) => `${b.biomarkerName}: ${b.numericValue} ${b.unit} (${b.observedDate})`)
                      .join(' · ')}
                  </div>
                ) : null}
                {sr.medicalRecords.length > 0 ? (
                  <div className="rounded border border-outline-variant bg-surface-subtle p-3 text-[12px] text-on-surface">
                    Records: {sr.medicalRecords.map((r) => `${r.title} (${r.recordDate})`).join(', ')}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )
      ) : null}

      {!loading && tab === 'healthguard' && isAdmin ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant="danger" onClick={() => setSosModalOpen(true)}>
              Log emergency SOS
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-bold text-on-surface">HealthGuard Emergency Incidents</h2>
                {incidents.length > 0 ? <StatusBadge tone="error">{incidents.length} active</StatusBadge> : null}
              </div>
              {incidents.length === 0 ? (
                <EmptyPanel
                  title="No active medical incidents"
                  description="Resident panic and medical escalations appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {incidents.map((inc, idx) => (
                    <div
                      key={String(inc.id ?? idx)}
                      className="space-y-2 rounded border border-outline-variant bg-error-container/40 p-3.5 text-[12px]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-semibold text-on-surface">{textOf(inc, 'residentName', 'type', 'triggerType')}</span>
                          {inc.residentFlat || inc.locationAddress ? (
                            <p className="text-[11px] text-on-surface-variant">{textOf(inc, 'residentFlat', 'locationAddress')}</p>
                          ) : null}
                          {inc.description ? <p className="mt-1 text-on-surface-variant">{String(inc.description)}</p> : null}
                        </div>
                        <StatusBadge tone="error">{textOf(inc, 'status')}</StatusBadge>
                      </div>
                      {inc.id != null ? (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || inc.status === 'ACKNOWLEDGED'}
                            onClick={() => void runAction('Incident acknowledged.', () => api.put(`/healthguard/incidents/${String(inc.id)}/acknowledge`, {}))}
                          >
                            Acknowledge
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || inc.status === 'ESCALATED'}
                            onClick={() => void runAction('Incident escalated.', () => api.put(`/healthguard/incidents/${String(inc.id)}/escalate`, {}))}
                          >
                            Escalate
                          </Button>
                          <Button
                            size="sm"
                            disabled={busy || inc.status === 'RESOLVED'}
                            onClick={() => void runAction('Incident resolved.', () => api.put(`/healthguard/incidents/${String(inc.id)}/resolve`, { notes: 'Resolved from clinical ops dispatch' }))}
                          >
                            Resolve
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface p-5">
              <h2 className="text-[14px] font-bold text-on-surface">Ambulance Dispatches</h2>
              {ambulances.length === 0 ? (
                <EmptyPanel
                  title="No ambulance requests"
                  description="Active emergency ambulance dispatches appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {ambulances.map((a, idx) => (
                    <div
                      key={String(a.id ?? idx)}
                      className="space-y-2 rounded border border-outline-variant bg-surface-subtle p-3.5 text-[12px]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-semibold text-on-surface">{textOf(a, 'pickupAddress', 'pickupLocation', 'patientName')}</span>
                          {a.patientName ? <p className="text-[11px] text-on-surface-variant">{String(a.patientName)}{a.patientPhone ? ` · ${String(a.patientPhone)}` : ''}</p> : null}
                        </div>
                        <StatusBadge tone="info">{textOf(a, 'status')}</StatusBadge>
                      </div>
                      {a.id != null ? (
                        <div className="flex flex-wrap gap-1.5">
                          <Button size="sm" variant="outline" disabled={busy || a.status === 'CONFIRMED'} onClick={() => void runAction('Ambulance confirmed.', () => api.put(`/healthguard/admin/ambulance/${String(a.id)}/status`, { status: 'CONFIRMED' }))}>Confirm</Button>
                          <Button size="sm" variant="outline" disabled={busy || a.status === 'DISPATCHED'} onClick={() => void runAction('Ambulance dispatched.', () => api.put(`/healthguard/admin/ambulance/${String(a.id)}/status`, { status: 'DISPATCHED' }))}>Dispatch</Button>
                          <Button size="sm" variant="outline" disabled={busy || a.status === 'ARRIVED'} onClick={() => void runAction('Ambulance marked arrived.', () => api.put(`/healthguard/admin/ambulance/${String(a.id)}/status`, { status: 'ARRIVED' }))}>Arrived</Button>
                          <Button size="sm" disabled={busy || a.status === 'COMPLETED'} onClick={() => void runAction('Dispatch completed.', () => api.put(`/healthguard/admin/ambulance/${String(a.id)}/status`, { status: 'COMPLETED' }))}>Complete</Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}

      <Modal
        open={sosModalOpen}
        onClose={() => { if (!busy) setSosModalOpen(false); }}
        title="Log HealthGuard SOS"
        description="Trigger an emergency medical incident on HealthGuard dispatch."
        size="md"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!sosForm.description.trim()) return;
            void runAction('SOS incident logged.', async () => {
              await api.post('/healthguard/sos', {
                description: sosForm.description.trim(),
                locationAddress: sosForm.locationAddress.trim() || undefined,
                severity: sosForm.severity,
                triggerType: 'MANUAL_SOS',
              });
              setSosModalOpen(false);
              setSosForm({ description: '', locationAddress: '', severity: 'LEVEL_3_POSSIBLE_EMERGENCY' });
            });
          }}
        >
          <label className="block space-y-1 text-xs font-medium">Severity
            <select className="h-9 w-full rounded-md border border-outline-variant bg-surface px-2.5 text-sm" value={sosForm.severity} onChange={(e) => setSosForm((p) => ({ ...p, severity: e.target.value }))}>
              <option value="LEVEL_1_NOTICE">Level 1 — Notice</option>
              <option value="LEVEL_2_ATTENTION">Level 2 — Attention</option>
              <option value="LEVEL_3_POSSIBLE_EMERGENCY">Level 3 — Possible emergency</option>
              <option value="LEVEL_4_CONFIRMED">Level 4 — Confirmed emergency</option>
            </select>
          </label>
          <label className="block space-y-1 text-xs font-medium">Location / Block &amp; Flat<Input value={sosForm.locationAddress} onChange={(e) => setSosForm((p) => ({ ...p, locationAddress: e.target.value }))} placeholder="Tower B, Lobby / Flat 402" /></label>
          <label className="block space-y-1 text-xs font-medium">Description *<Input required value={sosForm.description} onChange={(e) => setSosForm((p) => ({ ...p, description: e.target.value }))} placeholder="Medical situation summary" /></label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setSosModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={busy}>{busy ? 'Triggering…' : 'Trigger SOS'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={doctorModalOpen}
        onClose={() => { if (!busy) setDoctorModalOpen(false); }}
        title="Register clinician"
        description="Add a community doctor so admins can verify credentials and patients can book consultations."
        size="md"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!doctorForm.name.trim() || !doctorForm.phone.trim() || !doctorForm.specialty.trim() || !doctorForm.registrationNumber.trim() || !doctorForm.medicalCouncil.trim() || !doctorForm.clinicName.trim() || !doctorForm.clinicAddress.trim()) return;
            void runAction('Clinician registered.', async () => {
              await api.post('/health/admin/doctors', {
                name: doctorForm.name.trim(),
                phone: doctorForm.phone.trim(),
                specialty: doctorForm.specialty.trim(),
                qualifications: doctorForm.qualifications.trim() || undefined,
                experienceYears: doctorForm.experienceYears ? Number(doctorForm.experienceYears) : undefined,
                registrationNumber: doctorForm.registrationNumber.trim(),
                medicalCouncil: doctorForm.medicalCouncil.trim(),
                clinicName: doctorForm.clinicName.trim(),
                clinicAddress: doctorForm.clinicAddress.trim(),
                consultationFee: Number(doctorForm.consultationFee) || 0,
              });
              setDoctorModalOpen(false);
              setDoctorForm({
                name: '',
                phone: '',
                specialty: '',
                qualifications: '',
                experienceYears: '',
                registrationNumber: '',
                medicalCouncil: '',
                clinicName: '',
                clinicAddress: '',
                consultationFee: '500',
              });
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">Full name *<Input required value={doctorForm.name} onChange={(e) => setDoctorForm((p) => ({ ...p, name: e.target.value }))} placeholder="Dr. Kavita Rao" /></label>
            <label className="space-y-1 text-xs font-medium">Phone *<Input required pattern="\+?[0-9]{10,15}" value={doctorForm.phone} onChange={(e) => setDoctorForm((p) => ({ ...p, phone: e.target.value }))} placeholder="+919876543210" /></label>
            <label className="space-y-1 text-xs font-medium">Specialty *<Input required value={doctorForm.specialty} onChange={(e) => setDoctorForm((p) => ({ ...p, specialty: e.target.value }))} placeholder="General Physician" /></label>
            <label className="space-y-1 text-xs font-medium">Consultation fee (INR) *<Input required type="number" min="0" max="100000" value={doctorForm.consultationFee} onChange={(e) => setDoctorForm((p) => ({ ...p, consultationFee: e.target.value }))} /></label>
            <label className="space-y-1 text-xs font-medium">Registration no. *<Input required value={doctorForm.registrationNumber} onChange={(e) => setDoctorForm((p) => ({ ...p, registrationNumber: e.target.value }))} placeholder="KMC-98412" /></label>
            <label className="space-y-1 text-xs font-medium">Medical council *<Input required value={doctorForm.medicalCouncil} onChange={(e) => setDoctorForm((p) => ({ ...p, medicalCouncil: e.target.value }))} placeholder="Karnataka Medical Council" /></label>
            <label className="space-y-1 text-xs font-medium">Clinic name *<Input required value={doctorForm.clinicName} onChange={(e) => setDoctorForm((p) => ({ ...p, clinicName: e.target.value }))} placeholder="Community Health Clinic" /></label>
            <label className="space-y-1 text-xs font-medium">Clinic address *<Input required value={doctorForm.clinicAddress} onChange={(e) => setDoctorForm((p) => ({ ...p, clinicAddress: e.target.value }))} placeholder="Clubhouse Medical Wing" /></label>
            <label className="space-y-1 text-xs font-medium">Qualifications<Input value={doctorForm.qualifications} onChange={(e) => setDoctorForm((p) => ({ ...p, qualifications: e.target.value }))} placeholder="MBBS, MD" /></label>
            <label className="space-y-1 text-xs font-medium">Experience (years)<Input type="number" min="0" max="80" value={doctorForm.experienceYears} onChange={(e) => setDoctorForm((p) => ({ ...p, experienceYears: e.target.value }))} /></label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDoctorModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Register clinician'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
