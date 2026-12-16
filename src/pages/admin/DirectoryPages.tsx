import { useMemo, useState } from 'react';
import { Copy, Edit2, Plus, Search, Store, Truck, Users } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { getMerchantPayableBalance, getStaffCustodyBalance } from '../../services/accountingService';
import { useAppStore } from '../../store/useAppStore';
import type { Merchant, MerchantCategory, Staff, ZoneId } from '../../types/domain';
import { formatINR } from '../../utils/format';

export function MerchantsPage() {
  const { state, upsertMerchantAction, addMerchantOfferNoteAction } = useAppStore();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Merchant | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<MerchantCategory>('groceries');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState<ZoneId>('A');
  const [openingHours, setOpeningHours] = useState('07:00 AM – 09:00 PM');
  const [creditAllowed, setCreditAllowed] = useState(false);
  const [dueDays, setDueDays] = useState(7);
  const [active, setActive] = useState(true);
  const [lastOfferNote, setLastOfferNote] = useState('');

  const [offerModalMerchant, setOfferModalMerchant] = useState<Merchant | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDetails, setOfferDetails] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.merchants.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [state.merchants, search, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('groceries');
    setPhone('');
    setAddress('');
    setZone('A');
    setOpeningHours('07:00 AM – 09:00 PM');
    setCreditAllowed(false);
    setDueDays(7);
    setActive(true);
    setLastOfferNote('');
    setModalOpen(true);
  };

  const openEdit = (m: Merchant) => {
    setEditing(m);
    setName(m.name);
    setCategory(m.category);
    setPhone(m.phone);
    setAddress(m.address);
    setZone(m.zone);
    setOpeningHours(m.openingHours);
    setCreditAllowed(m.terms.creditAllowed);
    setDueDays(m.terms.dueDays);
    setActive(m.active);
    setLastOfferNote(m.lastOfferNote ?? '');
    setModalOpen(true);
  };

  const handleSave = () => {
    upsertMerchantAction({
      id: editing?.id,
      name,
      category,
      phone,
      address,
      zone,
      openingHours,
      active,
      lastOfferNote: lastOfferNote || undefined,
      terms: {
        creditAllowed,
        dueDays: creditAllowed ? dueDays : 0,
        commissionRateBps: editing?.terms.commissionRateBps ?? 0,
        preferredPaymentMode: creditAllowed ? 'credit' : 'cash',
        notes: editing?.terms.notes ?? '',
      },
    });
    setModalOpen(false);
  };

  const handleCopyOffer = async (m: Merchant) => {
    const text = `*${m.name} (Zone ${m.zone})*\n${m.lastOfferNote ?? 'Contact for availability.'}\nVia Easy Way Desk: ${state.settings.supportPhone}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#60716D]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchants..."
              className="w-full rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-xs"
          >
            <option value="all">All Categories</option>
            <option value="groceries">Groceries</option>
            <option value="fish">Fish</option>
            <option value="meat">Meat</option>
            <option value="restaurant">Restaurant</option>
            <option value="bakery">Bakery</option>
            <option value="vegetables">Vegetables</option>
            <option value="other">Other</option>
          </select>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
        >
          <Plus className="h-4 w-4" /> Add Merchant
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE5E0] bg-white p-10 text-center space-y-2">
          <Store className="mx-auto h-8 w-8 text-[#60716D]" />
          <div className="text-sm font-semibold text-[#172C28]">No merchants added yet</div>
          <p className="text-xs text-[#60716D]">
            Click <strong>+ Add Merchant</strong> to register partner shops (groceries, fish, meat, bakery, etc.).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => {
            const payable = getMerchantPayableBalance(state, m.id);
            return (
              <div key={m.id} className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Store className="h-4 w-4 text-[#087A58]" />
                      <h3 className="font-semibold text-[#172C28]">{m.name}</h3>
                    </div>
                    <div className="mt-0.5 text-xs capitalize text-[#60716D]">
                      {m.category} • Zone {m.zone} • {m.active ? 'Active' : 'Inactive'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="rounded border border-[#DBE5E0] p-1.5 text-[#60716D] hover:text-[#172C28]"
                    aria-label="Edit merchant"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="text-xs text-[#60716D] space-y-1">
                  <div>{m.address}</div>
                  <div>
                    {m.phone} • {m.openingHours}
                  </div>
                  <div>
                    Terms:{' '}
                    <strong className="text-[#172C28]">
                      {m.terms.creditAllowed ? `Credit (${m.terms.dueDays}d)` : 'Cash/UPI on pickup'}
                    </strong>{' '}
                    • Payable: <strong className="text-[#B45309]">{formatINR(payable)}</strong>
                  </div>
                </div>

                {m.lastOfferNote && (
                  <div className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-2.5 text-xs text-[#172C28]">
                    <div className="text-[10px] font-semibold uppercase text-[#60716D]">
                      Reference Offer / Availability Note
                    </div>
                    <div className="mt-0.5">{m.lastOfferNote}</div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOfferModalMerchant(m);
                      setOfferTitle('');
                      setOfferDetails('');
                    }}
                    className="rounded-lg border border-[#DBE5E0] px-2.5 py-1 text-xs font-medium hover:bg-[#F7F9F8]"
                  >
                    + Update Offer Note
                  </button>
                  {m.lastOfferNote && (
                    <button
                      type="button"
                      onClick={() => handleCopyOffer(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] px-2.5 py-1 text-xs font-medium text-[#087A58] hover:bg-[#F7F9F8]"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === m.id ? 'Copied!' : 'Copy Offer Text'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Merchant Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Partner Merchant'}
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Shop Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MerchantCategory)}
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="groceries">Groceries</option>
                <option value="fish">Fish</option>
                <option value="meat">Meat</option>
                <option value="restaurant">Restaurant</option>
                <option value="bakery">Bakery</option>
                <option value="vegetables">Vegetables</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone *</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Zone</label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value as ZoneId)}
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                {(['A', 'B', 'C', 'D', 'E'] as ZoneId[]).map((z) => (
                  <option key={z} value={z}>Zone {z}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="mb-1 block text-xs font-medium">Opening Hours</label>
              <input
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium pt-4">
              <input
                type="checkbox"
                checked={creditAllowed}
                onChange={(e) => setCreditAllowed(e.target.checked)}
                className="accent-[#087A58]"
              />
              Credit Terms Allowed ({dueDays} days)
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Merchant
            </button>
          </div>
        </div>
      </Modal>

      {/* Offer Note Modal */}
      <Modal
        open={Boolean(offerModalMerchant)}
        onClose={() => setOfferModalMerchant(null)}
        title={`Add Offer Note — ${offerModalMerchant?.name ?? ''}`}
        subtitle="Reference note for external WhatsApp community sharing (no live inventory)"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <input
            type="text"
            value={offerTitle}
            onChange={(e) => setOfferTitle(e.target.value)}
            placeholder="Title (e.g., Fresh Morning Catch)"
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={offerDetails}
            onChange={(e) => setOfferDetails(e.target.value)}
            placeholder="Details (Unicode Malayalam supported)..."
            className="w-full rounded-lg border border-[#DBE5E0] p-2.5 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOfferModalMerchant(null)}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!offerModalMerchant) return;
                addMerchantOfferNoteAction(offerModalMerchant.id, offerTitle, offerDetails);
                setOfferModalMerchant(null);
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Note
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function CustomersPage() {
  const { state, upsertCustomerAction } = useAppStore();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cLine1, setCLine1] = useState('');
  const [cLandmark, setCLandmark] = useState('');
  const [cZone, setCZone] = useState<ZoneId>('A');
  const [cNotes, setCNotes] = useState('');

  const filtered = state.customers.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search)
  );

  const handleSave = () => {
    upsertCustomerAction({
      name: cName,
      phone: cPhone,
      internalNotes: cNotes,
      addresses: [
        {
          id: `adr_${Date.now()}`,
          label: 'Home',
          line1: cLine1,
          landmark: cLandmark,
          zone: cZone,
          fictionalPin: `PIN-${cZone}01`,
        },
      ],
    });
    setModalOpen(false);
    setCName('');
    setCPhone('');
    setCLine1('');
    setCLandmark('');
    setCNotes('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#60716D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers..."
            className="w-full rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#60716D]">No customer credit / BNPL facility</span>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Customer
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE5E0] bg-white p-10 text-center space-y-2">
          <Users className="mx-auto h-8 w-8 text-[#60716D]" />
          <div className="text-sm font-semibold text-[#172C28]">No customers added yet</div>
          <p className="text-xs text-[#60716D]">
            Click <strong>+ Add Customer</strong> to add customer contact details and delivery zones.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((c) => {
            const ordCount = state.orders.filter((o) => o.customerId === c.id).length;
            return (
              <div key={c.id} className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-[#172C28]">
                    <Users className="h-4 w-4 text-[#087A58]" />
                    {c.name}
                  </div>
                  <span className="rounded bg-[#F7F9F8] px-2 py-0.5 text-xs font-medium text-[#60716D]">
                    {ordCount} order{ordCount === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="text-xs text-[#60716D]">
                  {c.phone} • {c.whatsappName ?? c.name}
                </div>
                {c.addresses.map((a) => (
                  <div key={a.id} className="rounded border border-[#DBE5E0] bg-[#F7F9F8] px-2.5 py-1.5 text-xs">
                    <strong>Zone {a.zone}</strong>: {a.line1}, {a.landmark} ({a.fictionalPin})
                  </div>
                ))}
                {c.internalNotes && (
                  <div className="text-[11px] text-[#60716D]">Notes: {c.internalNotes}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Customer">
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Full Name *"
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
              placeholder="Phone (+91 ...) *"
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              type="text"
              value={cLine1}
              onChange={(e) => setCLine1(e.target.value)}
              placeholder="Address Line 1 *"
              className="col-span-2 rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
            <select
              value={cZone}
              onChange={(e) => setCZone(e.target.value as ZoneId)}
              className="rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
            >
              {(['A', 'B', 'C', 'D', 'E'] as ZoneId[]).map((z) => (
                <option key={z} value={z}>Zone {z}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={cLandmark}
            onChange={(e) => setCLandmark(e.target.value)}
            placeholder="Landmark"
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={cNotes}
            onChange={(e) => setCNotes(e.target.value)}
            placeholder="Internal dispatch notes"
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Customer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function StaffDirectoryPage() {
  const { state, upsertStaffAction, toggleStaffAvailabilityAction } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sVehicleType, setSVehicleType] = useState<Staff['vehicleType']>('Two-wheeler');
  const [sVehicleNum, setSVehicleNum] = useState('');
  const [sZone, setSZone] = useState<ZoneId>('A');
  const [sMaxOrders, setSMaxOrders] = useState(3);
  const [sAvailable, setSAvailable] = useState(true);

  const openCreate = () => {
    setEditing(null);
    setSName('');
    setSPhone('');
    setSVehicleType('Two-wheeler');
    setSVehicleNum('');
    setSZone('A');
    setSMaxOrders(3);
    setSAvailable(true);
    setModalOpen(true);
  };

  const openEdit = (st: Staff) => {
    setEditing(st);
    setSName(st.name);
    setSPhone(st.phone);
    setSVehicleType(st.vehicleType);
    setSVehicleNum(st.vehicleNumber);
    setSZone(st.zone);
    setSMaxOrders(st.maxActiveOrders);
    setSAvailable(st.available);
    setModalOpen(true);
  };

  const handleSave = () => {
    upsertStaffAction({
      id: editing?.id,
      name: sName,
      phone: sPhone,
      vehicleType: sVehicleType,
      vehicleNumber: sVehicleNum || 'N/A',
      zone: sZone,
      available: sAvailable,
      maxActiveOrders: Math.max(1, sMaxOrders),
      openingCustodyPaise: editing?.openingCustodyPaise ?? 0,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-[#172C28]">Delivery Staff Directory</h2>
          <p className="text-xs text-[#60716D]">
            Availability, vehicle capacity, active trip load, and current cash custody balances.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
        >
          <Plus className="h-4 w-4" /> Add Staff
        </button>
      </div>

      {state.staff.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE5E0] bg-white p-10 text-center space-y-2">
          <Truck className="mx-auto h-8 w-8 text-[#60716D]" />
          <div className="text-sm font-semibold text-[#172C28]">No delivery staff added yet</div>
          <p className="text-xs text-[#60716D]">
            Click <strong>+ Add Staff</strong> to add delivery executives for dispatch and mobile trip execution.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.staff.map((st) => {
            const activeOrders = state.trips
              .filter((t) => t.staffId === st.id && t.status !== 'Completed')
              .reduce((s, t) => s + t.orderIds.length, 0);
            const custody = getStaffCustodyBalance(state, st.id);

            return (
              <div key={st.id} className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#087A58]" />
                    <div>
                      <div className="font-semibold text-[#172C28]">{st.name}</div>
                      <div className="text-xs text-[#60716D]">
                        {st.vehicleType} ({st.vehicleNumber}) • Base Zone {st.zone}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(st)}
                      className="rounded border border-[#DBE5E0] p-1.5 text-[#60716D] hover:text-[#172C28]"
                      aria-label="Edit staff"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStaffAvailabilityAction(st.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        st.available
                          ? 'border-emerald-300 bg-emerald-50 text-[#15803D]'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {st.available ? 'Available' : 'Offline'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F7F9F8] p-2.5 text-xs">
                  <div>
                    <span className="text-[#60716D]">Active Load</span>
                    <div className="font-semibold">
                      {activeOrders} / {st.maxActiveOrders}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#60716D]">Cash Custody</span>
                    <div className="font-semibold text-[#087A58]">{formatINR(custody)}</div>
                  </div>
                  <div>
                    <span className="text-[#60716D]">Phone</span>
                    <div className="font-mono text-[11px]">{st.phone}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Delivery Staff'}
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name *</label>
              <input
                type="text"
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone *</label>
              <input
                type="text"
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Vehicle Type</label>
              <select
                value={sVehicleType}
                onChange={(e) => setSVehicleType(e.target.value as Staff['vehicleType'])}
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="Two-wheeler">Two-wheeler</option>
                <option value="EV Scooter">EV Scooter</option>
                <option value="Auto">Auto</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Vehicle Number</label>
              <input
                type="text"
                value={sVehicleNum}
                onChange={(e) => setSVehicleNum(e.target.value)}
                placeholder="KL-07-..."
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Base Zone</label>
              <select
                value={sZone}
                onChange={(e) => setSZone(e.target.value as ZoneId)}
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                {(['A', 'B', 'C', 'D', 'E'] as ZoneId[]).map((z) => (
                  <option key={z} value={z}>Zone {z}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Max Active Orders</label>
              <input
                type="number"
                min="1"
                max="10"
                value={sMaxOrders}
                onChange={(e) => setSMaxOrders(Number(e.target.value) || 3)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={sAvailable}
              onChange={(e) => setSAvailable(e.target.checked)}
              className="accent-[#087A58]"
            />
            Currently Available for Dispatch
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Staff
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
