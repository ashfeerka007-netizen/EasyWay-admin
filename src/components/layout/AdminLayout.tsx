import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { computePunctuality } from '../../services/dispatchService';
import { useAppStore } from '../../store/useAppStore';
import type { Role } from '../../types/domain';
import { formatISTDateTime, formatISTTime } from '../../utils/format';
import { Modal } from '../ui/Modal';

export function EasyWayLogo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087A58] text-white shadow-xs">
        <MapPin className="h-5 w-5" />
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#D97706]" />
      </div>
      {!collapsed && (
        <div className="leading-tight">
          <div className="text-base font-bold tracking-tight text-[#172C28]">Easy Way</div>
          <div className="text-[11px] font-medium text-[#60716D]">Ops &amp; Accounts</div>
        </div>
      )}
    </div>
  );
}

export function AdminLayout() {
  const {
    state,
    lastError,
    clearError,
    switchRole,
    syncClockToNow,
    resetAllDataAction,
    clearTransactionsAction,
  } = useAppStore();

  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmMode, setResetConfirmMode] = useState<'none' | 'tx' | 'all'>('none');

  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const navGroups = useMemo(() => {
    const groups = [
      {
        label: 'Operations',
        items: [
          { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
          { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
          { to: '/admin/dispatch', label: 'Dispatch', icon: Truck },
          { to: '/admin/tracking', label: 'Tracking Links', icon: Compass },
        ],
      },
      {
        label: 'Directory',
        items: [
          { to: '/admin/merchants', label: 'Merchants', icon: Store },
          { to: '/admin/customers', label: 'Customers', icon: Users },
          { to: '/admin/staff', label: 'Staff', icon: Package },
        ],
      },
    ];

    if (canSeeFinance) {
      groups.push({
        label: 'Finance',
        items: [
          { to: '/admin/accounts', label: 'Accounts', icon: Wallet },
          { to: '/admin/reconciliation', label: 'Reconciliation', icon: Scale },
          { to: '/admin/reports', label: 'Reports', icon: BookOpen },
        ],
      });
    } else {
      groups.push({
        label: 'Operations Reports',
        items: [{ to: '/admin/reports', label: 'Reports', icon: BookOpen }],
      });
    }

    groups.push({
      label: 'Administration',
      items: [
        { to: '/admin/activity', label: 'Activity Log', icon: Activity },
        ...(state.activeRole === 'admin'
          ? [{ to: '/admin/settings', label: 'Settings', icon: Settings }]
          : []),
      ],
    });

    return groups;
  }, [canSeeFinance, state.activeRole]);

  const pageTitle = useMemo(() => {
    const p = location.pathname;
    if (p === '/admin') return 'Operations Control Center';
    if (p.startsWith('/admin/orders/new')) return 'Create Order';
    if (p.startsWith('/admin/orders/')) return 'Order Detail';
    if (p.startsWith('/admin/orders')) return 'Orders';
    if (p.startsWith('/admin/dispatch')) return 'Dispatch & Batch Planner';
    if (p.startsWith('/admin/tracking')) return 'Tracking & ETA Monitor';
    if (p.startsWith('/admin/merchants')) return 'Merchants Directory';
    if (p.startsWith('/admin/customers')) return 'Customers Directory';
    if (p.startsWith('/admin/staff')) return 'Delivery Staff Directory';
    if (p.startsWith('/admin/accounts')) return 'Double-Entry Accounts';
    if (p.startsWith('/admin/reconciliation')) return 'Cash & Merchant Reconciliation';
    if (p.startsWith('/admin/reports')) return 'Operational & Financial Reports';
    if (p.startsWith('/admin/activity')) return 'Audit & Activity Log';
    if (p.startsWith('/admin/settings')) return 'Workspace Settings';
    return 'Easy Way';
  }, [location.pathname]);

  const notifications = useMemo(() => {
    const items: Array<{ id: string; text: string; to: string; severity: 'warn' | 'info' }> = [];
    for (const o of state.orders) {
      const p = computePunctuality(o, state.virtualNowISO);
      if (
        !['Closed', 'Delivered', 'Cancelled'].includes(o.status) &&
        (p === 'Delayed' || p === 'At risk')
      ) {
        items.push({
          id: `p_${o.id}`,
          text: `${o.orderRef} is ${p}`,
          to: `/admin/orders/${o.id}`,
          severity: 'warn',
        });
      }
      if (o.status === 'Confirmed') {
        items.push({
          id: `u_${o.id}`,
          text: `${o.orderRef} awaiting dispatch assignment`,
          to: '/admin/dispatch',
          severity: 'info',
        });
      }
    }
    for (const r of state.receipts.filter((x) => x.status === 'pending_verification')) {
      const ord = state.orders.find((o) => o.id === r.orderId);
      items.push({
        id: `r_${r.id}`,
        text: `Pending external ${r.method.toUpperCase()} verification (${ord?.orderRef ?? r.receiptRef})`,
        to: ord ? `/admin/orders/${ord.id}` : '/admin/reconciliation',
        severity: 'warn',
      });
    }
    return items.slice(0, 8);
  }, [state.orders, state.receipts, state.virtualNowISO]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{ label: string; sub: string; to: string }> = [];
    for (const o of state.orders) {
      const c = state.customers.find((x) => x.id === o.customerId);
      if (
        o.orderRef.toLowerCase().includes(q) ||
        c?.name.toLowerCase().includes(q) ||
        o.sourceMessageText.toLowerCase().includes(q)
      ) {
        out.push({
          label: `${o.orderRef} — ${c?.name ?? 'Customer'}`,
          sub: `${o.status} • Zone ${o.zone}`,
          to: `/admin/orders/${o.id}`,
        });
      }
    }
    for (const m of state.merchants) {
      if (m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)) {
        out.push({
          label: m.name,
          sub: `Merchant (${m.category}) • Zone ${m.zone}`,
          to: '/admin/merchants',
        });
      }
    }
    return out.slice(0, 8);
  }, [searchQuery, state.orders, state.customers, state.merchants]);

  const handleRoleSwitch = (role: Role) => {
    switchRole(role);
    if (role === 'staff') {
      navigate('/staff');
    } else if (
      role === 'office' &&
      !state.settings.officeFinanceAccess &&
      (location.pathname.includes('accounts') ||
        location.pathname.includes('reconciliation') ||
        location.pathname.includes('settings'))
    ) {
      navigate('/admin');
    }
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#DBE5E0]">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[#DBE5E0] px-4">
          <Link to="/admin" onClick={() => isMobile && setMobileNavOpen(false)}>
            <EasyWayLogo collapsed={!isMobile && collapsed} />
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-[#60716D] hover:bg-[#F7F9F8] hover:text-[#172C28]"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="rounded-lg p-1.5 text-[#60716D]"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="space-y-5 p-3">
          {navGroups.map((group) => (
            <div key={group.label}>
              {(isMobile || !collapsed) && (
                <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#60716D]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => isMobile && setMobileNavOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[#087A58]/10 text-[#087A58]'
                            : 'text-[#172C28] hover:bg-[#F7F9F8]'
                        }`
                      }
                      title={collapsed && !isMobile ? item.label : undefined}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(isMobile || !collapsed) && <span>{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {(isMobile || !collapsed) && (
        <div className="border-t border-[#DBE5E0] p-3">
          <div className="rounded-lg bg-[#F7F9F8] p-2.5 text-[11px] text-[#60716D]">
            <div className="font-semibold text-[#172C28]">{state.settings.businessName}</div>
            <div className="mt-0.5">Local IndexedDB Storage • IST</div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F9F8] text-[#172C28]">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-150 ${
          collapsed ? 'w-[70px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 w-64 max-w-[85vw]">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-[#DBE5E0] bg-white/95 backdrop-blur-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg border border-[#DBE5E0] p-2 text-[#172C28] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="truncate text-lg font-semibold text-[#172C28]">{pageTitle}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Quick Search */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] px-2.5 py-1.5 text-xs text-[#60716D] hover:border-[#087A58] hover:text-[#172C28]"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Search orders, merchants...</span>
                <kbd className="hidden md:inline rounded border border-[#DBE5E0] bg-white px-1 text-[10px]">
                  ⌘K
                </kbd>
              </button>

              {/* IST Clock (click to sync to current time) */}
              <button
                type="button"
                onClick={() => syncClockToNow()}
                className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] px-2.5 py-1.5 text-xs font-medium text-[#172C28] hover:border-[#087A58]"
                title={`IST Time: ${formatISTDateTime(state.virtualNowISO)} (Click to sync to current time)`}
              >
                <Clock className="h-3.5 w-3.5 text-[#087A58]" />
                <span className="tabular-nums">{formatISTTime(state.virtualNowISO)} IST</span>
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative rounded-lg border border-[#DBE5E0] bg-white p-2 text-[#60716D] hover:bg-[#F7F9F8] hover:text-[#172C28]"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {notifications.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D97706] px-1 text-[10px] font-bold text-white">
                      {notifications.length}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#DBE5E0] bg-white p-3 shadow-xl z-40">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#172C28]">
                      <span>Operational Alerts ({notifications.length})</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[#60716D] hover:text-[#172C28]"
                      >
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#60716D]">No active alerts.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.to);
                            }}
                            className="flex w-full items-start gap-2 rounded-lg p-2 text-left text-xs hover:bg-[#F7F9F8]"
                          >
                            <AlertCircle
                              className={`h-4 w-4 shrink-0 mt-0.5 ${
                                n.severity === 'warn' ? 'text-[#D97706]' : 'text-[#2563EB]'
                              }`}
                            />
                            <span className="text-[#172C28]">{n.text}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Role Switcher */}
              <select
                aria-label="Workspace role selector"
                value={state.activeRole}
                onChange={(e) => handleRoleSwitch(e.target.value as Role)}
                className="rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172C28]"
              >
                <option value="admin">Role: Admin</option>
                <option value="office">Role: Office / Dispatcher</option>
                <option value="staff">Role: Delivery Staff (Mobile)</option>
              </select>

              {/* Compact Reset Data Button */}
              <button
                type="button"
                onClick={() => {
                  setResetConfirmMode('none');
                  setResetModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#60716D] hover:border-red-300 hover:text-red-700"
                title="Reset workspace data"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Data</span>
              </button>

              {/* Primary New Order CTA */}
              <Link
                to="/admin/orders/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#066247]"
              >
                <Plus className="h-4 w-4" />
                <span>New order</span>
              </Link>
            </div>
          </div>

          {lastError && (
            <div className="flex items-center justify-between border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800 lg:px-6">
              <span className="font-medium">{lastError}</span>
              <button type="button" onClick={clearError} className="underline">
                Dismiss
              </button>
            </div>
          )}
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick Search"
        subtitle="Search orders, customers, or merchants"
      >
        <div className="space-y-3">
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type order ref, customer name, Malayalam item, or merchant..."
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
          />
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {searchQuery.trim() && searchResults.length === 0 && (
              <p className="py-4 text-center text-xs text-[#60716D]">No matching records.</p>
            )}
            {searchResults.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                  navigate(r.to);
                }}
                className="flex w-full items-center justify-between rounded-lg border border-[#DBE5E0] p-2.5 text-left hover:bg-[#F7F9F8]"
              >
                <div>
                  <div className="text-sm font-medium text-[#172C28]">{r.label}</div>
                  <div className="text-xs text-[#60716D]">{r.sub}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#60716D]" />
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Data Reset Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => {
          setResetModalOpen(false);
          setResetConfirmMode('none');
        }}
        title="Data Reset Options"
        subtitle="Clear operational transactions or wipe everything for a completely fresh start"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Data reset permanently clears local browser storage (IndexedDB). This cannot be undone.</span>
          </div>

          {resetConfirmMode === 'none' && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setResetConfirmMode('tx')}
                className="w-full rounded-xl border border-[#DBE5E0] bg-white p-3.5 text-left hover:border-[#087A58]"
              >
                <div className="font-semibold text-[#172C28]">Clear Transactions Only</div>
                <div className="mt-0.5 text-[#60716D]">
                  Deletes orders, trips, receipts, vouchers, and activity logs. Keeps your Customers, Merchants, Staff, and Settings.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setResetConfirmMode('all')}
                className="w-full rounded-xl border border-red-200 bg-red-50/40 p-3.5 text-left hover:border-red-400"
              >
                <div className="flex items-center gap-1.5 font-semibold text-red-700">
                  <Trash2 className="h-3.5 w-3.5" /> Reset All Data (Fresh Empty Workspace)
                </div>
                <div className="mt-0.5 text-[#60716D]">
                  Deletes all records including Customers, Merchants, Staff, Orders, and Accounts, restoring factory defaults.
                </div>
              </button>
            </div>
          )}

          {resetConfirmMode !== 'none' && (
            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3.5">
              <div className="font-semibold text-red-800">
                {resetConfirmMode === 'all'
                  ? 'Confirm Factory Reset (Delete ALL Data)?'
                  : 'Confirm Clear Transactions (Keep Directory)?'}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetConfirmMode('none')}
                  className="rounded-lg border border-[#DBE5E0] bg-white px-3 py-1.5 font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (resetConfirmMode === 'all') {
                      await resetAllDataAction();
                    } else {
                      await clearTransactionsAction();
                    }
                    setResetModalOpen(false);
                    setResetConfirmMode('none');
                    navigate('/admin');
                  }}
                  className="rounded-lg bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700"
                >
                  Yes, Reset Now
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
