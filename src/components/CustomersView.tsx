import React, { useMemo, useState } from 'react';
import { Edit3, Eye, Plus, Search, Trash2, X } from 'lucide-react';
import { BusinessProfile, Customer, Invoice, PaymentRecord } from '../types';
import { getStateName, INDIAN_STATES, isValidGstin } from '../lib/gst';
import { formatDateIN, formatMoney } from '../lib/money';
import { createId, getCustomerTotals, getInvoicePaymentSummary } from '../lib/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface CustomersViewProps {
  profile: BusinessProfile;
  customers: Customer[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  onSaveCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customerId: string) => void;
  onPreviewInvoice: (invoice: Invoice) => void;
}

export function CustomersView({
  profile,
  customers,
  invoices,
  payments,
  onSaveCustomer,
  onDeleteCustomer,
  onPreviewInvoice,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState(profile.stateCode);
  const [error, setError] = useState('');

  function openNew() {
    setEditing(null);
    setName('');
    setBillingAddress('');
    setPhone('');
    setEmail('');
    setGstin('');
    setStateCode(profile.stateCode);
    setError('');
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setName(c.name);
    setBillingAddress(c.billingAddress);
    setPhone(c.phone);
    setEmail(c.email);
    setGstin(c.gstin);
    setStateCode(c.stateCode || profile.stateCode);
    setError('');
    setModalOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }
    if (gstin.trim() && !isValidGstin(gstin)) {
      setError('GSTIN format is invalid (expected 15-character Indian GSTIN).');
      return;
    }
    const now = new Date().toISOString();
    onSaveCustomer({
      id: editing?.id ?? createId('cust'),
      name: name.trim(),
      billingAddress: billingAddress.trim(),
      phone: phone.trim(),
      email: email.trim(),
      gstin: gstin.trim().toUpperCase(),
      stateCode,
      stateName: getStateName(stateCode),
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    });
    setModalOpen(false);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return [c.name, c.phone, c.email, c.gstin, c.billingAddress]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [customers, search]);

  const historyInvoices = useMemo(() => {
    if (!historyTarget) return [];
    return invoices
      .filter(
        (inv) =>
          inv.customer.customerId === historyTarget.id ||
          (!inv.customer.customerId &&
            inv.customer.name.trim().toLowerCase() === historyTarget.name.trim().toLowerCase())
      )
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  }, [historyTarget, invoices]);

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Customers
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Manage billing contacts, GSTIN details, invoice history, and outstanding balances.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search customers by name, phone, email, or GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
            {customers.length === 0
              ? 'No customers yet. Add your first customer or create an invoice to save one automatically.'
              : 'No customers match your search.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Contact</th>
                  <th className="px-3 py-3 font-medium">State / GSTIN</th>
                  <th className="px-3 py-3 text-right font-medium">Invoices</th>
                  <th className="px-3 py-3 text-right font-medium">Total Billed</th>
                  <th className="px-3 py-3 text-right font-medium">Outstanding</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((cust) => {
                  const totals = getCustomerTotals(cust, invoices, payments);
                  return (
                    <tr
                      key={cust.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {cust.name}
                        </div>
                        {cust.billingAddress && (
                          <div className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                            {cust.billingAddress}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        <div className="font-mono tabular-nums">{cust.phone || '—'}</div>
                        <div>{cust.email || ''}</div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                        <div>{cust.stateName || '—'}</div>
                        {cust.gstin && (
                          <div className="font-mono text-[11px] text-slate-500">{cust.gstin}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        {totals.invoiceCount}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(totals.billedPaise, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                        {totals.outstandingPaise > 0
                          ? formatMoney(totals.outstandingPaise, profile.currency)
                          : '—'}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryTarget(cust)}
                            title="Invoice History"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(cust)}
                            title="Edit"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cust)}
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

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {error && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="24AAAAA0000A1Z5"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    State
                  </label>
                  <select
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Invoice History Modal */}
      {historyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-fade-in">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {historyTarget.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Invoice history ({historyInvoices.length})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4">
              {historyInvoices.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No invoices recorded for this customer yet.
                </p>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 font-medium">Invoice No</th>
                      <th className="py-2 font-medium">Date</th>
                      <th className="py-2 font-medium">Status</th>
                      <th className="py-2 text-right font-medium">Total</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historyInvoices.map((inv) => {
                      const sum = getInvoicePaymentSummary(inv, payments);
                      return (
                        <tr key={inv.id}>
                          <td className="py-2.5 font-mono font-semibold tabular-nums">
                            #{inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 font-mono tabular-nums">
                            {formatDateIN(inv.invoiceDate)}
                          </td>
                          <td className="py-2.5 capitalize">{sum.status}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {formatMoney(inv.totals.grandTotalPaise, inv.currency)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {formatMoney(sum.balancePaise, inv.currency)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryTarget(null);
                                onPreviewInvoice(inv);
                              }}
                              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              Open
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from your customer directory? Existing invoices keep their customer snapshot.`
            : ''
        }
        confirmLabel="Delete Customer"
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteCustomer(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
