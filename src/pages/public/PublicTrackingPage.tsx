import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { PunctualityChip } from '../../components/ui/StatusChip';
import { getPublicTrackingView } from '../../services/trackingService';
import { useAppStore } from '../../store/useAppStore';

export function PublicTrackingPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { state } = useAppStore();
  const view = getPublicTrackingView(state, token);

  return (
    <div className="min-h-screen bg-[#F7F9F8] px-4 py-8 flex flex-col items-center">
      <div className="w-full max-w-md space-y-5">
        {/* Clean Brand Header — No internal navigation or demo controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#087A58] text-white">
              <MapPin className="h-5 w-5" />
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#D97706]" />
            </div>
            <div>
              <div className="text-base font-bold text-[#172C28]">{view.businessName}</div>
              <div className="text-[11px] text-[#60716D]">Order Status Tracking</div>
            </div>
          </div>

          <a
            href={`tel:${view.supportPhone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#172C28]"
          >
            <Phone className="h-3.5 w-3.5 text-[#087A58]" /> Support
          </a>
        </div>

        {/* Invalid / Expired / Revoked States */}
        {(view.tokenState === 'invalid' ||
          view.tokenState === 'expired' ||
          view.tokenState === 'revoked') && (
          <div className="rounded-2xl border border-[#DBE5E0] bg-white p-6 text-center space-y-3 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
              {view.tokenState === 'expired' ? (
                <Clock className="h-6 w-6" />
              ) : view.tokenState === 'revoked' ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <XCircle className="h-6 w-6" />
              )}
            </div>
            <h1 className="text-lg font-bold text-[#172C28] capitalize">
              Tracking Link {view.tokenState}
            </h1>
            <p className="text-sm text-[#60716D]">{view.statusMessage}</p>
            <div className="pt-2 text-xs text-[#60716D]">
              Need help? Contact {view.businessName} Desk at{' '}
              <strong className="text-[#172C28]">{view.supportPhone}</strong>
            </div>
          </div>
        )}

        {/* Valid / Completed Public View */}
        {(view.tokenState === 'valid' || view.tokenState === 'completed') && (
          <div className="rounded-2xl border border-[#DBE5E0] bg-white p-5 space-y-5 shadow-xs">
            <div className="flex items-start justify-between gap-2 border-b border-[#DBE5E0] pb-4">
              <div>
                <div className="text-xs font-medium text-[#60716D]">Order Reference</div>
                <div className="text-xl font-bold text-[#172C28]">{view.orderRef}</div>
              </div>
              {view.punctuality && <PunctualityChip status={view.punctuality} />}
            </div>

            {/* Prominent Estimated Delivery Window */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
              <div className="text-xs font-medium text-[#15352D]">
                {view.tokenState === 'completed' ? 'Delivery Completed' : 'Estimated Delivery Window'}
              </div>
              <div className="text-2xl font-bold text-[#087A58]">{view.etaWindowLabel}</div>
              <div className="text-xs font-medium text-[#172C28]">
                Status: {view.statusLabel}
              </div>
              <div className="text-[11px] text-[#60716D]">
                Last updated: {view.lastUpdatedLabel}
              </div>
            </div>

            <p className="text-xs text-[#60716D]">{view.statusMessage}</p>

            {/* Safe Status Timeline */}
            <div className="space-y-3 pt-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#60716D]">
                Progress Timeline
              </div>
              <div className="space-y-3">
                {view.timeline?.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                        step.completed
                          ? 'bg-[#087A58] text-white'
                          : 'border border-[#DBE5E0] bg-[#F7F9F8] text-[#60716D]'
                      }`}
                    >
                      {step.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#60716D]" />
                      )}
                    </div>
                    <div className="flex-1 text-xs">
                      <div
                        className={
                          step.current
                            ? 'font-bold text-[#087A58]'
                            : step.completed
                              ? 'font-medium text-[#172C28]'
                              : 'text-[#60716D]'
                        }
                      >
                        {step.label}
                      </div>
                      {step.timestampLabel && (
                        <div className="text-[11px] text-[#60716D]">{step.timestampLabel}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[#DBE5E0] pt-3 text-xs text-[#60716D] flex items-center justify-between">
              <span>Business Support</span>
              <strong className="text-[#172C28]">{view.supportPhone}</strong>
            </div>
          </div>
        )}

        {/* Privacy & Demo Limitation Notice */}
        <div className="rounded-xl border border-[#DBE5E0] bg-white/80 p-3 text-[11px] text-[#60716D] flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706] mt-0.5" />
          <span>
            Privacy-safe public status view (addresses, shop bills, and personal contact numbers are excluded). Local browser demo: status updates sync across tabs on the same browser only.
          </span>
        </div>
      </div>
    </div>
  );
}
