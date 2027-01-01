import { useMemo, useState } from 'react';
import { CreditCard, Trash2 } from 'lucide-react';
import { BusinessProfile, Invoice, PaymentRecord } from '../types';
import { formatDateIN, formatMoney } from '../lib/money';
import { getInvoicePaymentSummary } from '../lib/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface PaymentsViewProps {
  profile: BusinessProfile;
  invoices: Invoice[];
  payments: PaymentRecord[];
  onRecordPayment: (invoice: Invoice) => void;
  onDeletePayment: (paymentId: string) => void;
}

export function PaymentsView({
  profile,
  invoices,
  payments,
  onRecordPayment,
  onDeletePayment,
}: PaymentsViewProps) {
  const [deleteTarget, setDeleteTarget] = useState<PaymentRecord | null>(null);

  const openInvoices = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, summary: getInvoicePaymentSummary(inv, payments) }))
        .filter(({ summary }) => summary.balancePaise > 0)
        .sort((a, b) => a.inv.dueDate.localeCompare(b.inv.dueDate)),
    [invoices, payments]
  );

  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [payments]
  );

  const totalCollectedPaise = payments.reduce((s, p) => s + p.amountPaise, 0);
  const totalOutstandingPaise = openInvoices.reduce((s, x) => s + x.summary.balancePaise, 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Payments
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Record full or partial payments, track methods, and monitor outstanding balances.
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Collected
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatMoney(totalCollectedPaise, profile.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Outstanding
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatMoney(totalOutstandingPaise, profile.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open Invoices
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {openInvoices.length}
          </div>
        </div>
      </div>

      {/* Outstanding Invoices ready to pay */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Outstanding Balances
          </h2>
        </div>
        {openInvoices.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No pending invoice balances right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-2.5 font-medium">Invoice No</th>
                  <th className="px-3 py-2.5 font-medium">Customer</th>
                  <th className="px-3 py-2.5 font-medium">Due Date</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 text-right font-medium">Paid</th>
                  <th className="px-3 py-2.5 text-right font-medium">Balance Due</th>
                  <th className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {openInvoices.map(({ inv, summary }) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums">
                      #{inv.invoiceNumber}
                    </td>
                    <td className="px-3 py-3 text-slate-800 dark:text-slate-200">
                      {inv.customer.name}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateIN(inv.dueDate)}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-semibold ${
                        summary.status === 'overdue'
                          ? 'text-rose-700 dark:text-rose-400'
                          : summary.status === 'partial'
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {summary.status === 'overdue'
                        ? 'Overdue'
                        : summary.status === 'partial'
                          ? 'Partially Paid'
                          : 'Unpaid'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMoney(summary.paidPaise, inv.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                      {formatMoney(summary.balancePaise, inv.currency)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onRecordPayment(inv)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Record Payment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Payment Ledger History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Payment History
          </h2>
        </div>
        {sortedPayments.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No payments recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Invoice No</th>
                  <th className="px-3 py-2.5 font-medium">Customer</th>
                  <th className="px-3 py-2.5 font-medium">Method</th>
                  <th className="px-3 py-2.5 font-medium">Reference</th>
                  <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sortedPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatDateIN(pay.date)}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-semibold tabular-nums">
                      #{pay.invoiceNumber}
                    </td>
                    <td className="px-3 py-3 text-slate-800 dark:text-slate-200">
                      {pay.customerName}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {pay.method}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-500">
                      {pay.reference || '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMoney(pay.amountPaise, profile.currency)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pay)}
                        title="Delete payment"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Payment Record"
        message={
          deleteTarget
            ? `Delete payment of ${formatMoney(deleteTarget.amountPaise, profile.currency)} for invoice #${deleteTarget.invoiceNumber}? The invoice balance will be recalculated.`
            : ''
        }
        confirmLabel="Delete Payment"
        onConfirm={() => {
          if (deleteTarget) {
            onDeletePayment(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
