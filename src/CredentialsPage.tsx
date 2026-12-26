import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createHealthcareApi, type HealthcareProviderCredential } from '@manacommunityapp/api-sdk';
import { api } from './lib/api';

const healthcare = createHealthcareApi(api);

export default function CredentialsPage({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<HealthcareProviderCredential[]>([]);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try { setRows(await healthcare.listProviderCredentials(expiringOnly ? 30 : undefined)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load provider credentials.'); }
    finally { setLoading(false); }
  }, [expiringOnly]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function verify(row: HealthcareProviderCredential) {
    setBusyId(row.id); setError('');
    try { await healthcare.verifyProviderCredential(row.id); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Credential verification failed.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <PageHeader title="Provider credentials" description="Review verification and expiry dates for providers in the active community." />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    <Card><CardContent className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Credential register</h2><div className="flex gap-2"><Button size="sm" variant={expiringOnly ? 'primary' : 'outline'} onClick={() => { setLoading(true); setExpiringOnly((value) => !value); }}>{expiringOnly ? 'Showing expiring in 30 days' : 'Show expiring in 30 days'}</Button><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>Refresh</Button></div></div>
      {loading ? <Spinner label="Loading provider credentials" /> : rows.length === 0 ? <p className="text-sm text-slate-600">No credentials match this view.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Provider</th><th className="p-2">Credential</th><th className="p-2">Issuer</th><th className="p-2">Expiry</th><th className="p-2">Verification</th><th className="p-2">Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-b last:border-0"><td className="p-2">{row.providerId}</td><td className="p-2">{row.credentialType}</td><td className="p-2">{row.issuedBy || '—'}</td><td className="p-2">{new Date(row.expiryDate).toLocaleDateString()}</td><td className="p-2">{row.verified ? 'Verified' : 'Awaiting review'}</td><td className="p-2">{row.verified ? <span className="text-slate-500">Complete</span> : canManage ? <Button size="sm" disabled={busyId === row.id} onClick={() => void verify(row)}>Verify credential</Button> : null}</td></tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-slate-500">Credential numbers and document links are intentionally omitted from this overview.</p>
    </CardContent></Card>
  </div>;
}
