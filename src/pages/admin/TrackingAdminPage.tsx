import { Link } from 'react-router-dom';
import { ExternalLink, Shield } from 'lucide-react';
import { OrderStatusChip, PunctualityChip } from '../../components/ui/StatusChip';
import { computePunctuality, getEtaRemainingMinutes } from '../../services/dispatchService';
import { useAppStore } from '../../store/useAppStore';
import { formatWindowIST } from '../../utils/format';

export function TrackingAdminPage() {
  const { state, revokeOrRestoreTrackingToken } = useAppStore();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
        <h2 className="text-base font-semibold text-[#172C28]">
          Public Tracking Tokens &amp; ETA Monitor
        </h2>
        <p className="text-xs text-[#60716D]">
          Each order gets an opaque fictional token returning ONLY safe public fields (reference, status, ETA, last updated, support contact). Test invalid/expired/revoked states below.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#DBE5E0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] text-xs font-semibold uppercase text-[#60716D]">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Status &amp; Punctuality</th>
              <th className="px-4 py-3">Promised vs Current ETA</th>
              <th className="px-4 py-3">Token &amp; State</th>
              <th className="px-4 py-3 text-right">Preview / Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DBE5E0]">
            {state.orders.map((ord) => {
              const tok = state.trackingTokens.find((t) => t.token === ord.trackingToken);
              const punct = computePunctuality(ord, state.virtualNowISO);
              const remMin = getEtaRemainingMinutes(ord, state.virtualNowISO);
              return (
                <tr key={ord.id} className="hover:bg-[#F7F9F8]/60">
                  <td className="px-4 py-3 font-semibold">
                    <Link to={`/admin/orders/${ord.id}`} className="text-[#087A58] hover:underline">
                      {ord.orderRef}
                    </Link>
                  </td>
                  <td className="px-4 py-3 space-y-1">
                    <div><OrderStatusChip status={ord.status} /></div>
                    <div><PunctualityChip status={punct} /></div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>Promised: {formatWindowIST(ord.promisedWindowStartISO, ord.promisedWindowEndISO)}</div>
                    <div className="font-semibold text-[#172C28]">
                      Current ETA: {formatWindowIST(ord.currentEtaStartISO, ord.currentEtaEndISO)} ({remMin}m left)
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <code className="rounded bg-[#F7F9F8] px-1.5 py-0.5">{ord.trackingToken}</code>
                    <div className="mt-1 capitalize text-[#60716D]">
                      Token state: <strong>{tok?.state ?? 'active'}</strong>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center gap-1.5">
                      <a
                        href={`#/track/${ord.trackingToken}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#087A58] hover:bg-[#F7F9F8]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open Public Link
                      </a>
                      {tok?.state === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => revokeOrRestoreTrackingToken(ord.id, 'expire')}
                            className="rounded border border-[#DBE5E0] px-2 py-1 text-xs hover:bg-[#F7F9F8]"
                          >
                            Expire
                          </button>
                          <button
                            type="button"
                            onClick={() => revokeOrRestoreTrackingToken(ord.id, 'revoke')}
                            className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                          >
                            Revoke
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => revokeOrRestoreTrackingToken(ord.id, 'restore')}
                          className="rounded border border-[#087A58] px-2 py-1 text-xs text-[#087A58]"
                        >
                          Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[#DBE5E0] bg-white p-3 text-xs text-[#60716D]">
        <Shield className="h-4 w-4 text-[#087A58]" />
        <span>
          Test invalid token state directly at{' '}
          <a href="#/track/invalid-demo-token" target="_blank" rel="noreferrer" className="font-semibold text-[#087A58] underline">
            #/track/invalid-demo-token
          </a>
        </span>
      </div>
    </div>
  );
}
