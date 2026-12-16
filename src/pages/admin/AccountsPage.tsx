import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  ACCOUNT_IDS,
  getAccountBalance,
  getActivePostedLines,
  getBalanceSheet,
  getProfitAndLoss,
  getTrialBalance,
} from '../../services/accountingService';
import { exportCsvDownload } from '../../services/reportsService';
import { useAppStore } from '../../store/useAppStore';
import type { VoucherType } from '../../types/domain';
import { formatINR, makeId, paiseToRupeesInput, rupeesToPaise } from '../../utils/format';

type AccountsTab =
  | 'coa'
  | 'vouchers'
  | 'ledger'
  | 'books'
  | 'trial_balance'
  | 'pnl'
  | 'balance_sheet';

export function AccountsPage() {
  const {
    state,
    createOrPostVoucherAction,
    postDraftVoucherAction,
    reverseVoucherAction,
  } = useAppStore();

  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;
  const [tab, setTab] = useState<AccountsTab>('trial_balance');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [coaSearch, setCoaSearch] = useState('');
  const [selectedLedgerAccId, setSelectedLedgerAccId] = useState<string>(ACCOUNT_IDS.OFFICE_CASH);
  const [bookFilter, setBookFilter] = useState<'day' | 'cash' | 'bank'>('day');

  // New Voucher Modal
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [vType, setVType] = useState<VoucherType>('journal');
  const [vNarration, setVNarration] = useState('');
  const [vLines, setVLines] = useState<
    Array<{ key: string; accountId: string; debitRupees: string; creditRupees: string }>
  >([
    { key: '1', accountId: ACCOUNT_IDS.OFFICE_EXPENSE, debitRupees: '100', creditRupees: '' },
    { key: '2', accountId: ACCOUNT_IDS.OFFICE_CASH, debitRupees: '', creditRupees: '100' },
  ]);
  const [vError, setVError] = useState<string | null>(null);

  // Reverse Modal
  const [reverseModal, setReverseModal] = useState<{
    open: boolean;
    voucherId: string;
    voucherRef: string;
    reason: string;
  }>({ open: false, voucherId: '', voucherRef: '', reason: '' });

  const dateRange = useMemo(
    () => ({
      from: dateFrom || undefined,
      to: dateTo || undefined,
    }),
    [dateFrom, dateTo]
  );

  const trialBalance = useMemo(() => getTrialBalance(state, dateRange), [state, dateRange]);
  const pnl = useMemo(() => getProfitAndLoss(state, dateRange), [state, dateRange]);
  const balanceSheet = useMemo(
    () => getBalanceSheet(state, dateTo || undefined),
    [state, dateTo]
  );

  const ledgerRows = useMemo(() => {
    const all = getActivePostedLines(state, dateRange);
    return all
      .filter((r) => r.line.accountId === selectedLedgerAccId)
      .reverse();
  }, [state, dateRange, selectedLedgerAccId]);

  const bookRows = useMemo(() => {
    const all = getActivePostedLines(state, dateRange);
    if (bookFilter === 'cash') {
      return all.filter((r) => r.line.accountId === ACCOUNT_IDS.OFFICE_CASH);
    }
    if (bookFilter === 'bank') {
      return all.filter((r) => r.line.accountId === ACCOUNT_IDS.BANK_UPI_CLEARING);
    }
    return all;
  }, [state, dateRange, bookFilter]);

  if (!canSeeFinance) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4" /> Finance Module Restricted
        </div>
        <p className="mt-1 text-xs">
          Office/Dispatcher role does not have accounting access unless explicitly granted in Admin &gt; Settings.
        </p>
      </div>
    );
  }

  const handleSaveVoucher = (asDraft: boolean) => {
    setVError(null);
    try {
      createOrPostVoucherAction({
        type: vType,
        status: asDraft ? 'draft' : 'posted',
        narration: vNarration,
        idempotencyKey: `manual_${makeId('v')}`,
        lines: vLines.map((l) => ({
          accountId: l.accountId,
          debitPaise: l.debitRupees ? rupeesToPaise(l.debitRupees) : 0,
          creditPaise: l.creditRupees ? rupeesToPaise(l.creditRupees) : 0,
        })),
      });
      setVoucherModalOpen(false);
      setVNarration('');
    } catch (err) {
      setVError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExportTrialBalance = () => {
    exportCsvDownload(
      'easyway-trial-balance.csv',
      ['Code', 'Account', 'Type', 'Debit Movement', 'Credit Movement', 'Closing Debit', 'Closing Credit'],
      trialBalance.rows.map((r) => [
        r.account.code,
        r.account.name,
        r.account.type,
        paiseToRupeesInput(r.debitPaise),
        paiseToRupeesInput(r.creditPaise),
        paiseToRupeesInput(r.closingDebitPaise),
        paiseToRupeesInput(r.closingCreditPaise),
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Policy Banner */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172C28]">
              Double-Entry Accounting &amp; General Ledger
            </h2>
            <p className="text-xs text-[#60716D]">
              All financial statements derive 100% from balanced integer-paise journal lines. Posted vouchers cannot be edited or deleted (reverse only).
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={handleExportTrialBalance}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
            >
              <Download className="h-3.5 w-3.5" /> Export TB CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setVError(null);
                setVoucherModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066247]"
            >
              <Plus className="h-4 w-4" /> New Voucher
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <strong>Illustrative Agency-Model Policy:</strong> {state.settings.accountingPolicyNote}{' '}
          <strong>Tax Status:</strong> {state.settings.taxConfigurationStatus}.
        </div>
      </div>

      {/* Tabs + Date Filters */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'trial_balance', label: 'Trial Balance' },
            { id: 'pnl', label: 'Profit & Loss' },
            { id: 'balance_sheet', label: 'Balance Sheet' },
            { id: 'vouchers', label: `Voucher Register (${state.vouchers.length})` },
            { id: 'ledger', label: 'General Ledger' },
            { id: 'books', label: 'Day / Cash / Bank Books' },
            { id: 'coa', label: 'Chart of Accounts' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AccountsTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-[#087A58] text-white'
                  : 'text-[#60716D] hover:bg-[#F7F9F8] hover:text-[#172C28]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="rounded border border-[#DBE5E0] px-2 py-1"
          />
          <span className="text-[#60716D]">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="rounded border border-[#DBE5E0] px-2 py-1"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-[#087A58] underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* TAB: TRIAL BALANCE */}
      {tab === 'trial_balance' && (
        <div className="rounded-xl border border-[#DBE5E0] bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#DBE5E0] px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[#172C28]">Trial Balance</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                trialBalance.isBalanced
                  ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {trialBalance.isBalanced ? 'Balanced (Dr = Cr)' : 'Unbalanced'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] text-xs font-semibold uppercase text-[#60716D]">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Account (Click to Drill Down)</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Debit Movement</th>
                  <th className="px-4 py-2.5 text-right">Credit Movement</th>
                  <th className="px-4 py-2.5 text-right">Closing Debit</th>
                  <th className="px-4 py-2.5 text-right">Closing Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E0]">
                {trialBalance.rows.map((r) => (
                  <tr key={r.account.id} className="hover:bg-[#F7F9F8]">
                    <td className="px-4 py-2.5 font-mono text-xs text-[#60716D]">{r.account.code}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLedgerAccId(r.account.id);
                          setTab('ledger');
                        }}
                        className="font-medium text-[#087A58] hover:underline text-left"
                      >
                        {r.account.name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-xs capitalize text-[#60716D]">{r.account.type}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-xs">{formatINR(r.debitPaise)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-xs">{formatINR(r.creditPaise)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                      {r.closingDebitPaise > 0 ? formatINR(r.closingDebitPaise) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                      {r.closingCreditPaise > 0 ? formatINR(r.closingCreditPaise) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-[#DBE5E0] bg-[#F7F9F8] font-bold text-sm">
                <tr>
                  <td colSpan={3} className="px-4 py-3">Totals</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR(trialBalance.totalDebitMovement)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatINR(trialBalance.totalCreditMovement)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#087A58]">
                    {formatINR(trialBalance.totalClosingDebit)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#087A58]">
                    {formatINR(trialBalance.totalClosingCredit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PROFIT & LOSS */}
      {tab === 'pnl' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="border-b border-[#DBE5E0] pb-2 text-sm font-semibold text-[#172C28]">
              Operating Income (Agency Fees &amp; Commissions)
            </h3>
            {pnl.incomeRows.length === 0 ? (
              <p className="text-xs text-[#60716D]">No income recognised yet.</p>
            ) : (
              pnl.incomeRows.map((r) => (
                <div key={r.account.id} className="flex justify-between text-sm">
                  <span>{r.account.code} {r.account.name}</span>
                  <span className="font-semibold tabular-nums">{formatINR(r.amountPaise)}</span>
                </div>
              ))
            )}
            <div className="flex justify-between border-t border-[#DBE5E0] pt-2 text-sm font-bold">
              <span>Total Revenue</span>
              <span className="tabular-nums text-[#087A58]">{formatINR(pnl.totalIncomePaise)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="border-b border-[#DBE5E0] pb-2 text-sm font-semibold text-[#172C28]">
              Expenses &amp; Approved Discounts
            </h3>
            {pnl.expenseRows.length === 0 ? (
              <p className="text-xs text-[#60716D]">No expenses or discounts posted.</p>
            ) : (
              pnl.expenseRows.map((r) => (
                <div key={r.account.id} className="flex justify-between text-sm">
                  <span>{r.account.code} {r.account.name}</span>
                  <span className="font-semibold tabular-nums">{formatINR(r.amountPaise)}</span>
                </div>
              ))
            )}
            <div className="flex justify-between border-t border-[#DBE5E0] pt-2 text-sm font-bold">
              <span>Total Expenses &amp; Allowances</span>
              <span className="tabular-nums">{formatINR(pnl.totalExpensePaise)}</span>
            </div>
            <div className="flex justify-between rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-base font-bold text-[#15352D]">
              <span>Illustrative Net Profit</span>
              <span className="tabular-nums text-[#087A58]">{formatINR(pnl.netProfitPaise)}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB: BALANCE SHEET */}
      {tab === 'balance_sheet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
              <h3 className="border-b border-[#DBE5E0] pb-2 text-sm font-semibold text-[#172C28]">
                Assets
              </h3>
              {balanceSheet.assetRows.map((r) => (
                <div key={r.account.id} className="flex justify-between text-sm">
                  <span>{r.account.code} {r.account.name}</span>
                  <span className="font-semibold tabular-nums">{formatINR(r.amountPaise)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t-2 border-[#DBE5E0] pt-2 text-base font-bold">
                <span>Total Assets</span>
                <span className="tabular-nums text-[#087A58]">{formatINR(balanceSheet.totalAssetsPaise)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="border-b border-[#DBE5E0] pb-2 text-sm font-semibold text-[#172C28]">
                  Liabilities
                </h3>
                {balanceSheet.liabilityRows.length === 0 ? (
                  <p className="text-xs text-[#60716D]">No outstanding liabilities.</p>
                ) : (
                  balanceSheet.liabilityRows.map((r) => (
                    <div key={r.account.id} className="flex justify-between text-sm">
                      <span>{r.account.code} {r.account.name}</span>
                      <span className="font-semibold tabular-nums">{formatINR(r.amountPaise)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between border-t border-[#DBE5E0] pt-2 text-sm font-bold">
                  <span>Total Liabilities</span>
                  <span className="tabular-nums">{formatINR(balanceSheet.totalLiabilitiesPaise)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="border-b border-[#DBE5E0] pb-2 text-sm font-semibold text-[#172C28]">
                  Equity &amp; Current Surplus
                </h3>
                {balanceSheet.equityRows.map((r) => (
                  <div key={r.account.id} className="flex justify-between text-sm">
                    <span>{r.account.code} {r.account.name}</span>
                    <span className="font-semibold tabular-nums">{formatINR(r.amountPaise)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-sm">
                  <span>Current Period Surplus / (Deficit)</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(balanceSheet.currentPeriodProfitPaise)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#DBE5E0] pt-2 text-sm font-bold">
                  <span>Total Equity</span>
                  <span className="tabular-nums">{formatINR(balanceSheet.totalEquityPaise)}</span>
                </div>
              </div>

              <div className="flex justify-between border-t-2 border-[#DBE5E0] pt-2 text-base font-bold">
                <span>Liabilities + Equity</span>
                <span className="tabular-nums text-[#087A58]">
                  {formatINR(balanceSheet.totalLiabilitiesPaise + balanceSheet.totalEquityPaise)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900">
            Accounting Equation Check: Assets ({formatINR(balanceSheet.totalAssetsPaise)}) = Liabilities ({formatINR(balanceSheet.totalLiabilitiesPaise)}) + Equity ({formatINR(balanceSheet.totalEquityPaise)}) — {balanceSheet.isBalanced ? 'EXACT MATCH' : 'MISMATCH'}
          </div>
        </div>
      )}

      {/* TAB: VOUCHER REGISTER */}
      {tab === 'vouchers' && (
        <div className="space-y-3">
          {state.vouchers.map((v) => {
            const totalDr = v.lines.reduce((s, l) => s + l.debitPaise, 0);
            return (
              <div key={v.id} className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#172C28]">{v.voucherRef}</span>
                    <span className="rounded border border-[#DBE5E0] bg-[#F7F9F8] px-2 py-0.5 text-[11px] uppercase">
                      {v.type}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        v.status === 'posted'
                          ? 'bg-emerald-50 text-[#15803D]'
                          : v.status === 'draft'
                            ? 'bg-amber-50 text-[#B45309]'
                            : 'bg-slate-100 text-slate-600 line-through'
                      }`}
                    >
                      {v.status}
                    </span>
                    <span className="text-xs text-[#60716D]">{v.postingDate}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums text-[#172C28]">{formatINR(totalDr)}</span>
                    {v.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => postDraftVoucherAction(v.id)}
                        className="rounded bg-[#087A58] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Post Draft
                      </button>
                    )}
                    {v.status === 'posted' && !v.reversedByVoucherId && (
                      <button
                        type="button"
                        onClick={() =>
                          setReverseModal({
                            open: true,
                            voucherId: v.id,
                            voucherRef: v.voucherRef,
                            reason: '',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <RotateCcw className="h-3 w-3" /> Reverse
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-xs text-[#172C28]">{v.narration}</div>

                <div className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-2.5 space-y-1 text-xs">
                  {v.lines.map((l) => {
                    const acc = state.accounts.find((a) => a.id === l.accountId);
                    return (
                      <div key={l.id} className="flex justify-between">
                        <span>
                          {acc?.code} {acc?.name}
                        </span>
                        <span className="tabular-nums font-medium">
                          {l.debitPaise > 0 ? `Dr ${formatINR(l.debitPaise)}` : `Cr ${formatINR(l.creditPaise)}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: GENERAL LEDGER */}
      {tab === 'ledger' && (
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={selectedLedgerAccId}
              onChange={(e) => setSelectedLedgerAccId(e.target.value)}
              className="rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-sm font-medium"
            >
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name} ({a.type})
                </option>
              ))}
            </select>
            <div className="text-sm font-semibold">
              Current Balance:{' '}
              <span className="text-[#087A58] tabular-nums">
                {formatINR(getAccountBalance(state, selectedLedgerAccId))}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Voucher</th>
                  <th className="px-3 py-2">Narration</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E0]">
                {ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#60716D]">
                      No posted movements for this account.
                    </td>
                  </tr>
                ) : (
                  ledgerRows.map(({ voucher, line }) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2">{voucher.postingDate}</td>
                      <td className="px-3 py-2 font-semibold text-[#087A58]">{voucher.voucherRef}</td>
                      <td className="px-3 py-2">{voucher.narration}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {line.debitPaise > 0 ? formatINR(line.debitPaise) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {line.creditPaise > 0 ? formatINR(line.creditPaise) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DAY / CASH / BANK BOOKS */}
      {tab === 'books' && (
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
          <div className="flex gap-2">
            {[
              { id: 'day', label: 'Day Book (All)' },
              { id: 'cash', label: 'Office Cash Book' },
              { id: 'bank', label: 'Bank / UPI Book' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBookFilter(b.id as 'day' | 'cash' | 'bank')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  bookFilter === b.id
                    ? 'border-[#087A58] bg-[#087A58]/10 text-[#087A58]'
                    : 'border-[#DBE5E0] text-[#60716D]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Voucher</th>
                  <th className="px-3 py-2">Account</th>
                  <th className="px-3 py-2">Narration</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E0]">
                {bookRows.map(({ voucher, line }) => {
                  const acc = state.accounts.find((a) => a.id === line.accountId);
                  return (
                    <tr key={line.id}>
                      <td className="px-3 py-2">{voucher.postingDate}</td>
                      <td className="px-3 py-2 font-semibold">{voucher.voucherRef}</td>
                      <td className="px-3 py-2">{acc?.code} {acc?.name}</td>
                      <td className="px-3 py-2">{voucher.narration}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {line.debitPaise > 0 ? formatINR(line.debitPaise) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {line.creditPaise > 0 ? formatINR(line.creditPaise) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: CHART OF ACCOUNTS */}
      {tab === 'coa' && (
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#60716D]" />
            <input
              type="text"
              value={coaSearch}
              onChange={(e) => setCoaSearch(e.target.value)}
              placeholder="Search account code, name, or type..."
              className="w-full rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Account Name</th>
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2">Normal</th>
                  <th className="px-3 py-2 text-right">Current Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E0]">
                {state.accounts
                  .filter(
                    (a) =>
                      !coaSearch.trim() ||
                      a.name.toLowerCase().includes(coaSearch.toLowerCase()) ||
                      a.code.includes(coaSearch) ||
                      a.type.includes(coaSearch.toLowerCase())
                  )
                  .map((a) => (
                    <tr key={a.id} className="hover:bg-[#F7F9F8]">
                      <td className="px-3 py-2 font-mono">{a.code}</td>
                      <td className="px-3 py-2 font-medium text-[#172C28]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLedgerAccId(a.id);
                            setTab('ledger');
                          }}
                          className="text-[#087A58] hover:underline"
                        >
                          {a.name}
                        </button>
                        <div className="text-[11px] text-[#60716D]">{a.description}</div>
                      </td>
                      <td className="px-3 py-2 capitalize">{a.type}</td>
                      <td className="px-3 py-2 capitalize">{a.normalBalance}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatINR(getAccountBalance(state, a.id))}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Balanced Voucher Modal */}
      <Modal
        open={voucherModalOpen}
        onClose={() => setVoucherModalOpen(false)}
        title="Create Manual Double-Entry Voucher"
        subtitle="Debits and credits must match exactly in paise"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-sm">
          {vError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {vError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Voucher Type</label>
              <select
                value={vType}
                onChange={(e) => setVType(e.target.value as VoucherType)}
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="journal">Journal</option>
                <option value="payment">Payment</option>
                <option value="receipt">Receipt</option>
                <option value="contra">Contra</option>
                <option value="adjustment">Adjustment</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Narration *</label>
              <input
                type="text"
                value={vNarration}
                onChange={(e) => setVNarration(e.target.value)}
                placeholder="e.g., Petrol conveyance reimbursement for Arun"
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            {vLines.map((ln) => (
              <div key={ln.key} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={ln.accountId}
                  onChange={(e) =>
                    setVLines((prev) =>
                      prev.map((x) => (x.key === ln.key ? { ...x, accountId: e.target.value } : x))
                    )
                  }
                  className="col-span-6 rounded-lg border border-[#DBE5E0] px-2 py-1.5 text-xs"
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} {a.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Dr ₹"
                  value={ln.debitRupees}
                  onChange={(e) =>
                    setVLines((prev) =>
                      prev.map((x) =>
                        x.key === ln.key ? { ...x, debitRupees: e.target.value, creditRupees: '' } : x
                      )
                    )
                  }
                  className="col-span-3 rounded-lg border border-[#DBE5E0] px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="Cr ₹"
                  value={ln.creditRupees}
                  onChange={(e) =>
                    setVLines((prev) =>
                      prev.map((x) =>
                        x.key === ln.key ? { ...x, creditRupees: e.target.value, debitRupees: '' } : x
                      )
                    )
                  }
                  className="col-span-3 rounded-lg border border-[#DBE5E0] px-2 py-1.5 text-xs"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setVLines((prev) => [
                  ...prev,
                  { key: makeId('ln'), accountId: ACCOUNT_IDS.OFFICE_CASH, debitRupees: '', creditRupees: '' },
                ])
              }
              className="text-xs font-medium text-[#087A58] hover:underline"
            >
              + Add Line
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DBE5E0]">
            <button
              type="button"
              onClick={() => handleSaveVoucher(true)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-xs font-medium"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSaveVoucher(false)}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Post Voucher
            </button>
          </div>
        </div>
      </Modal>

      {/* Reverse Voucher Modal */}
      <Modal
        open={reverseModal.open}
        onClose={() => setReverseModal((m) => ({ ...m, open: false }))}
        title={`Reverse Posted Voucher ${reverseModal.voucherRef}`}
        subtitle="Creates a linked reversal entry; original voucher remains in audit history"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Posted vouchers cannot be deleted or edited directly.</span>
          </div>
          <input
            type="text"
            value={reverseModal.reason}
            onChange={(e) => setReverseModal((m) => ({ ...m, reason: e.target.value }))}
            placeholder="Reason for reversal *"
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReverseModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!reverseModal.reason.trim()}
              onClick={() => {
                reverseVoucherAction(reverseModal.voucherId, reverseModal.reason);
                setReverseModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Post Reversal
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
