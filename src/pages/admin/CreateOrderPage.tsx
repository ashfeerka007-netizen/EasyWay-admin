import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Plus,
  Store,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  calculateOrderEstimate,
  computeDeliveryChargePaise,
  parseWhatsAppShoppingList,
  type DraftOrderItemInput,
} from '../../services/orderService';
import { useAppStore } from '../../store/useAppStore';
import type {
  DeliveryPricingRule,
  ItemUnit,
  SubstitutionPreference,
} from '../../types/domain';
import {
  addMinutesISO,
  formatINR,
  makeId,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../../utils/format';

export function CreateOrderPage() {
  const { state, createOrderAction, saveAttachmentAction } = useAppStore();
  const navigate = useNavigate();

  const defaultCustomer = state.customers[0];
  const defaultAddress = defaultCustomer?.addresses[0];

  const [customerId, setCustomerId] = useState(defaultCustomer?.id ?? '');
  const [addressId, setAddressId] = useState(defaultAddress?.id ?? '');
  const [source, setSource] = useState<'whatsapp' | 'telephone'>('whatsapp');
  const [sourceMessageText, setSourceMessageText] = useState('');
  const [sourceAttachmentId, setSourceAttachmentId] = useState<string | undefined>();
  const [sourceAttachmentName, setSourceAttachmentName] = useState<string>('');
  const [specialInstructions, setSpecialInstructions] = useState('');

  const [items, setItems] = useState<Array<DraftOrderItemInput & { key: string }>>([
    {
      key: makeId('row'),
      merchantId: state.merchants[0]?.id ?? '',
      name: '',
      quantity: 1,
      unit: 'kg',
      estimatedUnitRatePaise: 0,
      substitutionPreference: 'ask_customer',
      notes: '',
    },
  ]);

  const [collapsedMerchants, setCollapsedMerchants] = useState<Record<string, boolean>>({});
  const [deliveryRule, setDeliveryRule] = useState<DeliveryPricingRule>('zone');
  const [deliveryChargePaise, setDeliveryChargePaise] = useState(
    computeDeliveryChargePaise(state, defaultAddress?.zone ?? 'A', 'zone')
  );
  const [serviceChargePaise, setServiceChargePaise] = useState(
    state.settings.defaultServiceChargePaise
  );
  const [markupPaise, setMarkupPaise] = useState(0);
  const [discountPaise, setDiscountPaise] = useState(0);
  const [overrideReason, setOverrideReason] = useState('');
  const [windowStartOffsetMin, setWindowStartOffsetMin] = useState(30);
  const [windowEndOffsetMin, setWindowEndOffsetMin] = useState(75);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedCustomer = state.customers.find((c) => c.id === customerId);
  const selectedAddress =
    selectedCustomer?.addresses.find((a) => a.id === addressId) ?? selectedCustomer?.addresses[0];
  const activeZone = selectedAddress?.zone ?? 'A';

  const handleCustomerChange = (newCustId: string) => {
    setCustomerId(newCustId);
    const c = state.customers.find((x) => x.id === newCustId);
    const firstAddr = c?.addresses[0];
    setAddressId(firstAddr?.id ?? '');
    if (deliveryRule === 'zone' && firstAddr) {
      setDeliveryChargePaise(computeDeliveryChargePaise(state, firstAddr.zone, 'zone'));
    }
  };

  const handleRuleChange = (rule: DeliveryPricingRule) => {
    setDeliveryRule(rule);
    if (rule !== 'manual') {
      setDeliveryChargePaise(computeDeliveryChargePaise(state, activeZone, rule));
    }
  };

  const handleSuggestFromWhatsApp = () => {
    if (!sourceMessageText.trim()) return;
    const parsed = parseWhatsAppShoppingList(sourceMessageText);
    if (parsed.length === 0) return;

    const mapped = parsed.map((p) => {
      const matchedMerchant =
        state.merchants.find((m) => m.active && m.category === p.suggestedCategory) ??
        state.merchants[0];
      return {
        key: makeId('row'),
        merchantId: matchedMerchant?.id ?? '',
        name: p.name,
        quantity: p.quantity,
        unit: p.unit,
        estimatedUnitRatePaise: p.estimatedUnitRatePaise,
        substitutionPreference: 'ask_customer' as SubstitutionPreference,
        notes: 'Parsed suggestion — verify rate',
      };
    });
    setItems(mapped);
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const id = saveAttachmentAction({
        name: file.name,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        dataUrl,
        category: 'whatsapp_source',
      });
      setSourceAttachmentId(id);
      setSourceAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const charges = {
    deliveryRule,
    deliveryChargePaise,
    serviceChargePaise,
    markupPaise,
    discountPaise,
    overrideReason: overrideReason.trim() || undefined,
  };

  const summary = useMemo(() => calculateOrderEstimate(items, charges), [items, charges]);

  const groupedByMerchant = useMemo(() => {
    const map = new Map<string, Array<DraftOrderItemInput & { key: string }>>();
    for (const it of items) {
      const mId = it.merchantId || 'unassigned';
      const arr = map.get(mId) ?? [];
      arr.push(it);
      map.set(mId, arr);
    }
    return Array.from(map.entries());
  }, [items]);

  const missingDirectorySetup = state.customers.length === 0 || state.merchants.length === 0;

  const handleSubmit = (confirmImmediately: boolean) => {
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const nowISO = new Date().toISOString();
      const startISO = addMinutesISO(nowISO, windowStartOffsetMin);
      const endISO = addMinutesISO(nowISO, windowEndOffsetMin);
      const orderId = createOrderAction({
        customerId,
        addressId: selectedAddress?.id ?? '',
        source,
        sourceMessageText,
        sourceAttachmentId,
        specialInstructions,
        items: items.map(({ key: _k, ...rest }) => rest),
        charges,
        promisedWindowStartISO: startISO,
        promisedWindowEndISO: endISO,
        confirmImmediately,
      });
      navigate(`/admin/orders/${orderId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
        <h2 className="text-base font-semibold text-[#172C28]">
          Manual Order Intake &amp; Estimation
        </h2>
        <p className="text-xs text-[#60716D]">
          Enter customer request from WhatsApp/phone, assign each item line to one shop, and issue an estimate.
        </p>
      </div>

      {missingDirectorySetup && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-900">
          <div className="font-semibold text-sm">Directory Setup Needed Before Creating Orders</div>
          <p>
            Your workspace is fresh. Add at least one customer and one partner merchant to start taking orders.
          </p>
          <div className="flex flex-wrap gap-2">
            {state.customers.length === 0 && (
              <Link
                to="/admin/customers"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3 py-1.5 font-semibold text-white"
              >
                <Users className="h-3.5 w-3.5" /> Add Customer
              </Link>
            )}
            {state.merchants.length === 0 && (
              <Link
                to="/admin/merchants"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15352D] px-3 py-1.5 font-semibold text-white"
              >
                <Store className="h-3.5 w-3.5" /> Add Merchant
              </Link>
            )}
          </div>
        </div>
      )}

      {formError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Step 1: Customer & Source */}
          <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#DBE5E0] pb-2.5">
              <h3 className="text-sm font-semibold text-[#172C28]">
                1. Customer, Delivery Zone &amp; Source Request
              </h3>
              <span className="text-xs text-[#60716D]">No customer credit account</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Customer *</label>
                <select
                  value={customerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-sm"
                >
                  {state.customers.length === 0 && <option value="">No customers added yet</option>}
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">
                  Delivery Address / Zone *
                </label>
                <select
                  value={selectedAddress?.id ?? ''}
                  onChange={(e) => {
                    const aid = e.target.value;
                    setAddressId(aid);
                    const addr = selectedCustomer?.addresses.find((a) => a.id === aid);
                    if (addr && deliveryRule === 'zone') {
                      setDeliveryChargePaise(computeDeliveryChargePaise(state, addr.zone, 'zone'));
                    }
                  }}
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-sm"
                >
                  {(!selectedCustomer || selectedCustomer.addresses.length === 0) && (
                    <option value="">Select a customer first</option>
                  )}
                  {selectedCustomer?.addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      Zone {a.zone} — {a.line1} ({a.fictionalPin})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Intake Channel</label>
                <div className="flex gap-2">
                  {(['whatsapp', 'telephone'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setSource(ch)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium capitalize ${
                        source === ch
                          ? 'border-[#087A58] bg-[#087A58]/10 text-[#087A58]'
                          : 'border-[#DBE5E0] bg-white text-[#60716D]'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">
                  Optional WhatsApp Screenshot Attachment
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#DBE5E0] bg-[#F7F9F8] px-3 py-2 text-xs text-[#60716D] hover:border-[#087A58]">
                  <Upload className="h-4 w-4 text-[#087A58]" />
                  <span className="truncate">
                    {sourceAttachmentName || 'Upload image (saved in IndexedDB)'}
                  </span>
                  <input type="file" accept="image/*" onChange={handleAttachmentUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#172C28]">
                  Raw WhatsApp / Telephone Shopping List (Unicode Malayalam supported)
                </label>
                <button
                  type="button"
                  onClick={handleSuggestFromWhatsApp}
                  className="inline-flex items-center gap-1 rounded border border-[#DBE5E0] bg-[#F7F9F8] px-2 py-1 text-[11px] font-medium text-[#087A58] hover:bg-emerald-50"
                >
                  <FileText className="h-3 w-3" /> Suggest Lines from Text
                </button>
              </div>
              <textarea
                value={sourceMessageText}
                onChange={(e) => setSourceMessageText(e.target.value)}
                rows={3}
                placeholder="Paste customer's WhatsApp message, e.g.&#10;Matta Rice 5kg ₹285&#10;മത്തി (Sardine) 1kg ₹280"
                className="w-full rounded-lg border border-[#DBE5E0] p-2.5 text-sm"
              />
            </div>
          </section>

          {/* Step 2: Free-Text Items & Merchant Assignment */}
          <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE5E0] pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-[#172C28]">
                  2. Shopping List Items (One Merchant per Line)
                </h3>
                <p className="text-[11px] text-[#60716D]">
                  Free-text items only — no product catalogue or inventory stock tracking.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      key: makeId('row'),
                      merchantId: state.merchants[0]?.id ?? '',
                      name: '',
                      quantity: 1,
                      unit: 'kg',
                      estimatedUnitRatePaise: 0,
                      substitutionPreference: 'ask_customer',
                      notes: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#087A58] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066247]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-[#DBE5E0] bg-[#F7F9F8]/60 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-[#60716D]">
                    <span>Line #{idx + 1}</span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.key !== item.key))}
                        className="inline-flex items-center gap-1 text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Item Description *</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) => (x.key === item.key ? { ...x, name: e.target.value } : x))
                          )
                        }
                        placeholder="e.g., Fresh Mathi (മത്തി)"
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Merchant *</label>
                      <select
                        value={item.merchantId}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key ? { ...x, merchantId: e.target.value } : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm"
                      >
                        {state.merchants.length === 0 && <option value="">No merchants added</option>}
                        {state.merchants.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Z-{m.zone})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Substitution</label>
                      <select
                        value={item.substitutionPreference}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key
                                ? {
                                    ...x,
                                    substitutionPreference: e.target.value as SubstitutionPreference,
                                  }
                                : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="ask_customer">Ask customer</option>
                        <option value="allow_similar">Allow similar</option>
                        <option value="no_substitution">No substitution</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Qty *</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={item.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key
                                ? { ...x, quantity: Number.parseFloat(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Unit</label>
                      <select
                        value={item.unit}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key ? { ...x, unit: e.target.value as ItemUnit } : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="kg">kg</option>
                        <option value="g">g</option>
                        <option value="pcs">pcs</option>
                        <option value="pack">pack</option>
                        <option value="L">L</option>
                        <option value="custom">custom</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Est. Unit Rate (₹)</label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={paiseToRupeesInput(item.estimatedUnitRatePaise)}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key
                                ? { ...x, estimatedUnitRatePaise: rupeesToPaise(e.target.value) }
                                : x
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label className="mb-0.5 block text-[11px] text-[#60716D]">Item Notes</label>
                      <input
                        type="text"
                        value={item.notes ?? ''}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key ? { ...x, notes: e.target.value } : x
                            )
                          )
                        }
                        placeholder="e.g., Cleaned & cut, brand preference"
                        className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {state.merchants.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#DBE5E0]">
                <div className="text-xs font-semibold text-[#172C28]">
                  Merchant Pickup Split Preview ({groupedByMerchant.length} stop{groupedByMerchant.length > 1 ? 's' : ''})
                </div>
                {groupedByMerchant.map(([mId, mItems]) => {
                  const m = state.merchants.find((x) => x.id === mId);
                  const isCollapsed = collapsedMerchants[mId];
                  const sub = summary.merchantSubtotals[mId] ?? 0;
                  return (
                    <div key={mId} className="rounded-lg border border-[#DBE5E0] bg-white">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedMerchants((prev) => ({ ...prev, [mId]: !prev[mId] }))
                        }
                        className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium"
                      >
                        <span className="flex items-center gap-1.5">
                          {isCollapsed ? (
                            <ChevronRight className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          <Store className="h-3.5 w-3.5 text-[#087A58]" />
                          {m?.name ?? 'Select Shop'} ({mItems.length} item{mItems.length > 1 ? 's' : ''})
                        </span>
                        <span className="font-semibold tabular-nums">{formatINR(sub)}</span>
                      </button>
                      {!isCollapsed && (
                        <div className="border-t border-[#DBE5E0] px-3 py-2 text-xs text-[#60716D] space-y-1">
                          {mItems.map((it) => (
                            <div key={it.key} className="flex justify-between">
                              <span>
                                {it.name || 'Unnamed item'} ({it.quantity} {it.unit})
                              </span>
                              <span className="tabular-nums">
                                {formatINR(Math.round(it.quantity * it.estimatedUnitRatePaise))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 3: Charges & Delivery Window */}
          <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
            <h3 className="border-b border-[#DBE5E0] pb-2.5 text-sm font-semibold text-[#172C28]">
              3. Delivery Pricing, Adjustments &amp; Promised Window
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Delivery Rule</label>
                <select
                  value={deliveryRule}
                  onChange={(e) => handleRuleChange(e.target.value as DeliveryPricingRule)}
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-sm"
                >
                  <option value="zone">Zone-based (Zone {activeZone})</option>
                  <option value="fixed">Fixed Flat Fee</option>
                  <option value="distance">Distance-based</option>
                  <option value="manual">Manual Override</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Delivery Charge (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={paiseToRupeesInput(deliveryChargePaise)}
                  onChange={(e) => {
                    setDeliveryRule('manual');
                    setDeliveryChargePaise(rupeesToPaise(e.target.value));
                  }}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Service Charge (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={paiseToRupeesInput(serviceChargePaise)}
                  onChange={(e) => setServiceChargePaise(rupeesToPaise(e.target.value))}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Approved Markup (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={paiseToRupeesInput(markupPaise)}
                  onChange={(e) => setMarkupPaise(rupeesToPaise(e.target.value))}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Approved Discount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={paiseToRupeesInput(discountPaise)}
                  onChange={(e) => setDiscountPaise(rupeesToPaise(e.target.value))}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Override / Discount Reason</label>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Logged in estimate version"
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">
                  Promised Start (+min from now)
                </label>
                <input
                  type="number"
                  min="5"
                  value={windowStartOffsetMin}
                  onChange={(e) => setWindowStartOffsetMin(Number(e.target.value) || 15)}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">
                  Promised Deadline (+min from now)
                </label>
                <input
                  type="number"
                  min="15"
                  value={windowEndOffsetMin}
                  onChange={(e) => setWindowEndOffsetMin(Number(e.target.value) || 45)}
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#172C28]">Special Instructions</label>
                <input
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Gate instructions, cleaning notes"
                  className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Estimate Summary */}
        <div className="lg:col-span-1">
          <div className="sticky top-20 rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
            <div>
              <span className="inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                ESTIMATE ONLY — NO LEDGER POSTING
              </span>
              <h3 className="mt-2 text-base font-semibold text-[#172C28]">Estimate Summary</h3>
              <p className="text-xs text-[#60716D]">
                {selectedCustomer?.name ?? 'No customer selected'} • Zone {activeZone}
              </p>
            </div>

            <div className="space-y-2 border-y border-[#DBE5E0] py-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#60716D]">Estimated Items Subtotal</span>
                <span className="font-medium tabular-nums">{formatINR(summary.itemsSubtotalPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#60716D]">Delivery Charge ({deliveryRule})</span>
                <span className="font-medium tabular-nums">{formatINR(summary.deliveryChargePaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#60716D]">Service Charge</span>
                <span className="font-medium tabular-nums">{formatINR(summary.serviceChargePaise)}</span>
              </div>
              {summary.markupPaise > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#60716D]">Approved Markup</span>
                  <span className="font-medium tabular-nums">{formatINR(summary.markupPaise)}</span>
                </div>
              )}
              {summary.discountPaise > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Approved Discount</span>
                  <span className="font-medium tabular-nums">-{formatINR(summary.discountPaise)}</span>
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-[#172C28]">Estimated Customer Total</span>
              <span className="text-2xl font-bold tabular-nums text-[#087A58]">
                {formatINR(summary.totalPaise)}
              </span>
            </div>

            <p className="text-[11px] text-[#60716D]">
              Commission agreed separately with merchants is never added to the customer’s payable total.
            </p>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={submitting || missingDirectorySetup}
                onClick={() => handleSubmit(true)}
                className="w-full rounded-lg bg-[#087A58] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#066247] disabled:opacity-60"
              >
                Confirm Order &amp; Generate Requests
              </button>
              <button
                type="button"
                disabled={submitting || missingDirectorySetup}
                onClick={() => handleSubmit(false)}
                className="w-full rounded-lg border border-[#DBE5E0] bg-white px-4 py-2 text-sm font-medium text-[#172C28] hover:bg-[#F7F9F8] disabled:opacity-60"
              >
                Save as Draft
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
