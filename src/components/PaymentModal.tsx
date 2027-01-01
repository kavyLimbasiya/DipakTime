import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Invoice, PaymentMethod, PaymentRecord } from '../types';
import { formatMoney, formatPlainDecimal, todayISO, toPaise } from '../lib/money';
import { createId, getInvoicePaymentSummary } from '../lib/storage';

interface PaymentModalProps {
  invoice: Invoice | null;
  payments: PaymentRecord[];
  onClose: () => void;
  onSave: (record: PaymentRecord) => void;
}

const METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque'];

export function PaymentModal({ invoice, payments, onClose, onSave }: PaymentModalProps) {
  const summary = invoice ? getInvoicePaymentSummary(invoice, payments) : null;
  const [amount, setAmount] = useState(() =>
    summary ? formatPlainDecimal(summary.balancePaise) : ''
  );
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  if (!invoice || !summary) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice || !summary) return;
    setError('');
    const paise = toPaise(amount);
    if (paise <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }
    if (paise > summary.balancePaise) {
      setError(
        `Amount cannot exceed outstanding balance of ${formatMoney(summary.balancePaise, invoice.currency)}.`
      );
      return;
    }
    onSave({
      id: createId('pay'),
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customer.name,
      amountPaise: paise,
      date,
      method,
      reference: reference.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-fade-in">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Record Payment
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Invoice #{invoice.invoiceNumber} · {invoice.customer.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Invoice Total</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMoney(invoice.totals.grandTotalPaise, invoice.currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Paid</div>
            <div className="mt-0.5 font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatMoney(summary.paidPaise, invoice.currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Balance Due</div>
            <div className="mt-0.5 font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
              {formatMoney(summary.balancePaise, invoice.currency)}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount Received
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reference / UTR No.
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment note"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
