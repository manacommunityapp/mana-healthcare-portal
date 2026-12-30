import { useCallback, useEffect, useState } from 'react';
import { Button } from '@manacommunityapp/ui-kit';
import { createHealthcareApi, type HealthcareProviderCredential } from '@manacommunityapp/api-sdk';
import { RefreshIcon } from './components/Icons';
import { EmptyPanel, FeedbackBanner, StatusBadge } from './components/PortalPrimitives';
import { api } from './lib/api';

const healthcare = createHealthcareApi(api);

function daysUntil(isoDate: string): number | null {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export default function CredentialsPage({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<HealthcareProviderCredential[]>([]);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      setRows(await healthcare.listProviderCredentials(expiringOnly ? 30 : undefined));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load provider credentials.');
    } finally {
      setLoading(false);
    }
  }, [expiringOnly]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function verify(row: HealthcareProviderCredential) {
    setBusyId(row.id);
    setError('');
    setFeedback('');
    try {
      await healthcare.verifyProviderCredential(row.id);
      setFeedback(`Credential for provider #${row.providerId} verified.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Credential verification failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-bold leading-[26px] tracking-[-0.02em] text-on-surface">
            Provider credentials
          </h1>
          <p className="mt-1 text-[12px] text-on-surface-variant">
            Review verification status and expiry dates for providers in the active community.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-outline-variant bg-surface px-3 py-1.5 text-[12px] font-semibold text-on-surface hover:bg-surface-subtle">
            <input
              type="checkbox"
              checked={expiringOnly}
              onChange={(event) => {
                setLoading(true);
                setExpiringOnly(event.target.checked);
              }}
              className="rounded border-outline text-[var(--primary)] focus:ring-[var(--primary)]"
            />
            <span>Expiring in 30 days</span>
          </label>
          <Button
            size="sm"
            variant="outline"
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

      {error ? (
        <FeedbackBanner
          variant="error"
          title="Could not load provider credentials"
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
          title="No credentials match this view"
          description={
            expiringOnly
              ? 'No provider credentials are expiring within the next 30 days.'
              : 'No provider credentials are recorded for this community.'
          }
          action={
            expiringOnly ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setLoading(true);
                  setExpiringOnly(false);
                }}
              >
                Show all credentials
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-outline-variant bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="border-b border-outline-variant bg-surface-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Provider
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Credential
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Issuer
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Expiry
                  </th>
                  <th scope="col" className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Verification
                  </th>
                  <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {rows.map((row) => {
                  const days = daysUntil(row.expiryDate);
                  const expiringSoon = days !== null && days <= 30;
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-on-surface tabular-nums">
                        #{row.providerId}
                      </td>
                      <td className="px-4 py-3 text-[12px] font-medium text-on-surface">{row.credentialType}</td>
                      <td className="px-4 py-3 text-[12px] text-on-surface-variant">{row.issuedBy || '—'}</td>
                      <td
                        className={`px-4 py-3 text-[12px] tabular-nums ${
                          expiringSoon ? 'font-semibold text-[var(--mana-warning)]' : 'text-on-surface-variant'
                        }`}
                      >
                        {new Date(row.expiryDate).toLocaleDateString()}
                        {expiringSoon && days !== null ? ` (${Math.max(days, 0)}d)` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={row.verified ? 'success' : 'warning'}>
                          {row.verified ? 'Verified' : 'Awaiting review'}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.verified ? (
                          <span className="text-[12px] text-on-surface-variant">Verified</span>
                        ) : canManage ? (
                          <Button size="sm" disabled={busyId === row.id} onClick={() => void verify(row)}>
                            Verify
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

      <p className="text-[12px] text-on-surface-variant">
        Credential numbers and document links are intentionally omitted from this overview.
      </p>
    </div>
  );
}
