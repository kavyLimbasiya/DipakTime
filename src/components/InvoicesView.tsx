import { useMemo, useState } from 'react';
import {
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  Search,
  Trash2,
} from 'lucide-react';
import { BusinessProfile, Invoice, PaymentRecord, PaymentStatus } from '../types';
import { formatDateIN, formatMoney } from '../lib/money';
import { getInvoicePaymentSummary } from '../lib/storage';
import { downloadMinimalInvoicePdf } from '../lib/pdf';
import { ConfirmDialog } from './ConfirmDialog';

interface InvoicesViewProps {
  profile: BusinessProfile;
  invoices: Invoice[];
  payments: PaymentRecord[];
  onCreateInvoice: () => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (invoiceId: string) => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  onRecordPayment: (invoice: Invoice) => void;
}

const STATUS_TABS: { value: 'all' | PaymentStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'overdue', label: 'Overdue' },
];

export function InvoicesView({
  profile,
  invoices,
  payments,
  onCreateInvoice,
  onEditInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onPreviewInvoice,
  onRecordPayment,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.createdAt.localeCompare(a.createdAt))
      .map((inv) => ({ inv, summary: getInvoicePaymentSummary(inv, payments) }))
      .filter(({ inv, summary }) => {
        if (statusFilter !== 'all' && summary.status !== statusFilter) return false;
        if (dateFrom && inv.invoiceDate < dateFrom) return false;
        if (dateTo && inv.invoiceDate > dateTo) return false;
        if (q) {
          const hay = [
            inv.invoiceNumber,
            inv.customer.name,
            inv.customer.phone,
            inv.customer.gstin,
            ...inv.items.map((it) => it.name),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [invoices, payments, search, statusFilter, dateFrom, dateTo]);

  function handleQuickDownload(inv: Invoice) {
    if (inv.template === 'dipak_cash_memo') {
      // Open preview modal so Gujarati font DOM renders sharply for html2canvas export
      onPreviewInvoice(inv);
    } else {
      downloadMinimalInvoicePdf(inv, 'white');
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Invoices
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {invoices.length} saved record{invoices.length === 1 ? '' : 's'} · Next auto number:{' '}
            <span className="font-mono font-medium">
              {profile.invoicePrefix}
              {profile.nextInvoiceNumber}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateInvoice}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#141414] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2a2a2a] dark:bg-slate-100 dark:text-slate-900"
        >
          <FilePlus2 className="h-4 w-4" />
          Create Invoice
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Search invoice no, customer, GSTIN, or item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <span>to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {(dateFrom || dateTo || search) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="ml-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800 sm:w-fit">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.value
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
            {invoices.length === 0
              ? 'No invoices created yet. Click "Create Invoice" to get started.'
              : 'No invoices match the current filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Invoice No</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Template</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="px-3 py-3 text-right font-medium">Balance</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map(({ inv, summary }) => {
                  const statusLabel =
                    summary.status === 'paid'
                      ? 'Paid'
                      : summary.status === 'partial'
                        ? 'Partially Paid'
                        : summary.status === 'overdue'
                          ? 'Overdue'
                          : 'Unpaid';
                  const statusClass =
                    summary.status === 'paid'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : summary.status === 'partial'
                        ? 'text-sky-700 dark:text-sky-400'
                        : summary.status === 'overdue'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400';

                  return (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        #{inv.invoiceNumber}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.customer.name}
                        </div>
                        {inv.customer.phone && (
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {inv.customer.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        <div>{formatDateIN(inv.invoiceDate)}</div>
                        <div className="text-[11px] text-slate-400">
                          Due {formatDateIN(inv.dueDate)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {inv.template === 'dipak_cash_memo' ? 'Cash Memo' : 'GST Invoice'}
                      </td>
                      <td className={`px-3 py-3 text-xs font-semibold ${statusClass}`}>
                        {statusLabel}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(inv.totals.grandTotalPaise, inv.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        {summary.balancePaise > 0
                          ? formatMoney(summary.balancePaise, inv.currency)
                          : '—'}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onPreviewInvoice(inv)}
                            title="Preview & Print"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickDownload(inv)}
                            title="Download PDF"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          {summary.balancePaise > 0 && (
                            <button
                              type="button"
                              onClick={() => onRecordPayment(inv)}
                              title="Record Payment"
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
                            >
                              <CreditCard className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditInvoice(inv)}
                            title="Edit"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateInvoice(inv)}
                            title="Duplicate"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(inv)}
                            title="Delete"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Invoice"
        message={
          deleteTarget
            ? `Delete invoice #${deleteTarget.invoiceNumber} for ${deleteTarget.customer.name}? Associated payment records will also be removed.`
            : ''
        }
        confirmLabel="Delete Invoice"
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteInvoice(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
