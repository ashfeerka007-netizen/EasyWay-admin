import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Clock, ListChecks, MapPin, User, Wallet } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { formatISTTime } from '../../utils/format';

export function StaffMobileLayout() {
  const {
    state,
    lastError,
    clearError,
    switchRole,
    switchStaff,
    toggleStaffAvailabilityAction,
  } = useAppStore();
  const navigate = useNavigate();

  const staff = state.staff.find((s) => s.id === state.activeStaffId) ?? state.staff[0];
  const activeTripCount = state.trips.filter(
    (t) => t.staffId === staff?.id && t.status !== 'Completed'
  ).length;

  return (
    <div className="min-h-screen bg-[#E9EFEA] flex justify-center">
      <div className="flex min-h-screen w-full max-w-md flex-col bg-[#F7F9F8] shadow-xl border-x border-[#DBE5E0]">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 border-b border-[#DBE5E0] bg-white px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#087A58] text-white">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[#172C28]">
                  {staff?.name ?? 'No Staff Configured'}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#60716D]">
                  <span>{staff ? `Zone ${staff.zone}` : 'Add staff in Admin'}</span>
                  <span>•</span>
                  <span>{activeTripCount} active trip{activeTripCount === 1 ? '' : 's'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {staff && (
                <button
                  type="button"
                  onClick={() => toggleStaffAvailabilityAction(staff.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${
                    staff.available
                      ? 'border-emerald-300 bg-emerald-50 text-[#15803D]'
                      : 'border-slate-300 bg-slate-100 text-slate-700'
                  }`}
                >
                  {staff.available ? 'Available' : 'Offline'}
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#60716D] border-t border-[#DBE5E0] pt-2">
            <span className="inline-flex items-center gap-1 font-medium text-[#172C28]">
              <Clock className="h-3 w-3 text-[#087A58]" /> {formatISTTime(state.virtualNowISO)} IST
            </span>

            <div className="flex items-center gap-2">
              <select
                aria-label="Switch staff"
                value={staff?.id ?? ''}
                onChange={(e) => e.target.value && switchStaff(e.target.value)}
                className="rounded border border-[#DBE5E0] bg-[#F7F9F8] px-1.5 py-0.5 text-[11px]"
              >
                {state.staff.length === 0 && <option value="">No staff</option>}
                {state.staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  switchRole('admin');
                  navigate('/admin');
                }}
                className="inline-flex items-center gap-1 rounded border border-[#DBE5E0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#087A58]"
              >
                <ArrowLeftRight className="h-3 w-3" /> Admin
              </button>
            </div>
          </div>

          {lastError && (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
              <span>{lastError}</span>
              <button type="button" onClick={clearError} className="underline ml-2">
                OK
              </button>
            </div>
          )}
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 pb-24">
          <Outlet />
        </main>

        {/* Bottom Navigation */}
        <nav className="safe-bottom fixed bottom-0 z-30 w-full max-w-md border-t border-[#DBE5E0] bg-white px-2 pt-2">
          <div className="grid grid-cols-4 gap-1">
            {[
              { to: '/staff', label: 'Today', icon: ListChecks, end: true },
              { to: '/staff/trips', label: 'Trips', icon: MapPin },
              { to: '/staff/cash', label: 'Cash', icon: Wallet },
              { to: '/staff/profile', label: 'Profile', icon: User },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `flex min-h-11 flex-col items-center justify-center rounded-lg text-[11px] font-medium transition ${
                      isActive ? 'text-[#087A58] bg-[#087A58]/10' : 'text-[#60716D]'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 mb-0.5" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
