import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  BusinessProfile,
  Customer,
  DiscountType,
  Invoice,
  InvoiceItemInput,
  InvoiceTemplate,
} from '../types';
import {
  calculateInvoiceTotals,
  COMMON_UNITS,
  getStateName,
  INDIAN_STATES,
  isValidGstin,
  VALID_GST_RATES,
} from '../lib/gst';
import {
  addDaysISO,
  amountInWords,
  formatMoney,
  formatPlainDecimal,
  todayISO,
} from '../lib/money';
import { createId, generateUniqueInvoiceNumber } from '../lib/storage';

interface InvoiceFormModalProps {
  profile: BusinessProfile;
  customers: Customer[];
  existingInvoices: Invoice[];
  editingInvoice: Invoice | null;
  onClose: () => void;
  onSave: (invoice: Invoice, newCustomer?: Customer, nextInvoiceNum?: number) => void;
}

function emptyItem(defaultTaxRate: number): InvoiceItemInput {
  return {
    id: createId('itm'),
    name: '',
    description: '',
    hsnSac: '',
    quantity: '1',
    unit: 'Nos',
    rate: '',
    discountType: 'percent',
    discountValue: '0',
    taxRate: defaultTaxRate,
    exempt: false,
  };
}

export function InvoiceFormModal({
  profile,
  customers,
  existingInvoices,
  editingInvoice,
  onClose,
  onSave,
}: InvoiceFormModalProps) {
  const autoNum = useMemo(
    () => generateUniqueInvoiceNumber(profile, existingInvoices),
    [profile, existingInvoices]
  );

  const [template, setTemplate] = useState<InvoiceTemplate>(
    editingInvoice?.template ?? profile.defaultTemplate
  );
  const [gstEnabled, setGstEnabled] = useState<boolean>(
    editingInvoice?.gstEnabled ?? profile.defaultGstEnabled
  );

  // Invoice Meta
  const [invoiceNumber, setInvoiceNumber] = useState(
    editingInvoice?.invoiceNumber ?? autoNum.invoiceNumber
  );
  const [invoiceDate, setInvoiceDate] = useState(editingInvoice?.invoiceDate ?? todayISO());
  const [dueDate, setDueDate] = useState(
    editingInvoice?.dueDate ?? addDaysISO(todayISO(), profile.defaultPaymentTerms === 'Net 30' ? 30 : profile.defaultPaymentTerms === 'Net 15' ? 15 : 0)
  );
  const [paymentTerms, setPaymentTerms] = useState(
    editingInvoice?.paymentTerms ?? profile.defaultPaymentTerms
  );
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState(
    editingInvoice?.placeOfSupplyCode ?? profile.stateCode
  );
  const [warrantyMonths, setWarrantyMonths] = useState(
    editingInvoice?.warrantyMonths ?? profile.warrantyMonths ?? '12'
  );

  // Business Info Snapshot
  const [bizName, setBizName] = useState(editingInvoice?.business.name ?? profile.name);
  const [bizAddress, setBizAddress] = useState(
    editingInvoice?.business.address ?? profile.address
  );
  const [bizPhone, setBizPhone] = useState(editingInvoice?.business.phone ?? profile.phone);
  const [bizEmail, setBizEmail] = useState(editingInvoice?.business.email ?? profile.email);
  const [bizGstin, setBizGstin] = useState(editingInvoice?.business.gstin ?? profile.gstin);
  const [bizStateCode, setBizStateCode] = useState(
    editingInvoice?.business.stateCode ?? profile.stateCode
  );

  // Customer Info
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    editingInvoice?.customer.customerId ?? ''
  );
  const [custName, setCustName] = useState(editingInvoice?.customer.name ?? '');
  const [custAddress, setCustAddress] = useState(
    editingInvoice?.customer.billingAddress ?? ''
  );
  const [custPhone, setCustPhone] = useState(editingInvoice?.customer.phone ?? '');
  const [custEmail, setCustEmail] = useState(editingInvoice?.customer.email ?? '');
  const [custGstin, setCustGstin] = useState(editingInvoice?.customer.gstin ?? '');
  const [saveCustomerToBook, setSaveCustomerToBook] = useState(!editingInvoice);

  // Items
  const [items, setItems] = useState<InvoiceItemInput[]>(
    editingInvoice?.items.length
      ? editingInvoice.items
      : [emptyItem(profile.defaultTaxRate)]
  );

  // Notes & Terms
  const [notes, setNotes] = useState(editingInvoice?.notes ?? profile.notes);
  const [terms, setTerms] = useState(editingInvoice?.terms ?? profile.terms);
  const [gujaratiTerms, setGujaratiTerms] = useState(
    editingInvoice?.gujaratiTerms ?? profile.gujaratiTerms
  );
  const [error, setError] = useState('');

  const totals = useMemo(
    () => calculateInvoiceTotals(items, bizStateCode, placeOfSupplyCode, gstEnabled),
    [items, bizStateCode, placeOfSupplyCode, gstEnabled]
  );

  function handleCustomerSelect(id: string) {
    setSelectedCustomerId(id);
    if (!id) return;
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustName(found.name);
      setCustAddress(found.billingAddress);
      setCustPhone(found.phone);
      setCustEmail(found.email);
      setCustGstin(found.gstin);
      if (found.stateCode) {
        setPlaceOfSupplyCode(found.stateCode);
      }
      setSaveCustomerToBook(false);
    }
  }

  function updateItem(index: number, patch: Partial<InvoiceItemInput>) {
    setItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  }

  function removeItem(index: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const trimmedNo = invoiceNumber.trim();
    if (!trimmedNo) {
      setError('Invoice number is required.');
      return;
    }

    const duplicate = existingInvoices.some(
      (inv) =>
        inv.id !== editingInvoice?.id &&
        inv.invoiceNumber.trim().toLowerCase() === trimmedNo.toLowerCase()
    );
    if (duplicate) {
      setError(`Invoice number "${trimmedNo}" already exists. Please use a unique number.`);
      return;
    }

    if (!custName.trim()) {
      setError('Customer name is required.');
      return;
    }

    if (bizGstin.trim() && !isValidGstin(bizGstin)) {
      setError('Business GSTIN format is invalid (expected 15-character GSTIN).');
      return;
    }

    if (custGstin.trim() && !isValidGstin(custGstin)) {
      setError('Customer GSTIN format is invalid (expected 15-character GSTIN).');
      return;
    }

    if (items.some((it) => !it.name.trim())) {
      setError('Every item row must have a product or service name.');
      return;
    }

    if (items.some((it) => Number(it.quantity) <= 0 || Number.isNaN(Number(it.quantity)))) {
      setError('Every item quantity must be greater than zero.');
      return;
    }

    if (items.some((it) => Number(it.rate) < 0 || it.rate.trim() === '')) {
      setError('Every item must have a valid price per unit.');
      return;
    }

    let customerId = selectedCustomerId;
    let newCustomer: Customer | undefined;
    if (!customerId && saveCustomerToBook) {
      customerId = createId('cust');
      newCustomer = {
        id: customerId,
        name: custName.trim(),
        billingAddress: custAddress.trim(),
        phone: custPhone.trim(),
        email: custEmail.trim(),
        gstin: custGstin.trim().toUpperCase(),
        stateCode: placeOfSupplyCode,
        stateName: getStateName(placeOfSupplyCode),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const now = new Date().toISOString();
    const invoice: Invoice = {
      id: editingInvoice?.id ?? createId('inv'),
      invoiceNumber: trimmedNo,
      invoiceDate,
      dueDate: dueDate || invoiceDate,
      placeOfSupplyCode,
      placeOfSupplyName: getStateName(placeOfSupplyCode),
      paymentTerms: paymentTerms.trim(),
      template,
      gstEnabled,
      currency: profile.currency,
      warrantyMonths: warrantyMonths.trim(),
      business: {
        name: bizName.trim(),
        gujaratiName: profile.gujaratiName,
        dealerBrands: profile.dealerBrands,
        dealerBrandsGujarati: profile.dealerBrandsGujarati,
        jurisdiction: profile.jurisdiction,
        logoDataUrl: profile.logoDataUrl,
        address: bizAddress.trim(),
        gujaratiAddress: profile.gujaratiAddress,
        phone: bizPhone.trim(),
        email: bizEmail.trim(),
        gstin: bizGstin.trim().toUpperCase(),
        stateCode: bizStateCode,
        stateName: getStateName(bizStateCode),
        bankName: profile.bankName,
        bankAccountName: profile.bankAccountName,
        bankAccountNumber: profile.bankAccountNumber,
        bankIfsc: profile.bankIfsc,
        bankBranch: profile.bankBranch,
        upiId: profile.upiId,
      },
      customer: {
        customerId,
        name: custName.trim(),
        billingAddress: custAddress.trim(),
        phone: custPhone.trim(),
        email: custEmail.trim(),
        gstin: custGstin.trim().toUpperCase(),
        stateCode: placeOfSupplyCode,
        stateName: getStateName(placeOfSupplyCode),
      },
      items,
      totals,
      notes: notes.trim(),
      terms: terms.trim(),
      gujaratiTerms: gujaratiTerms.trim(),
      createdAt: editingInvoice?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(invoice, newCustomer, editingInvoice ? undefined : autoNum.nextNumber);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <form onSubmit={handleSubmit} className="flex h-full flex-col bg-slate-50 dark:bg-slate-950">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {editingInvoice ? `Edit Invoice #${editingInvoice.invoiceNumber}` : 'Create Invoice'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {gstEnabled
                ? totals.supplyType === 'intra'
                  ? 'Intra-state supply · CGST + SGST applied automatically'
                  : 'Inter-state supply · IGST applied automatically'
                : 'Non-GST Cash Memo mode (0% tax)'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              {editingInvoice ? 'Update Invoice' : 'Save Invoice'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-6xl space-y-6">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}

            {/* Template & Tax Mode Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Template:
                </span>
                <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setTemplate('gst_tax')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      template === 'gst_tax'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Standard GST Tax Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplate('dipak_cash_memo')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      template === 'dipak_cash_memo'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Dipak Time Cash Memo (Gujarati)
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={gstEnabled}
                  onChange={(e) => setGstEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                />
                <span>Enable Indian GST Calculation (CGST/SGST/IGST)</span>
              </label>
            </div>

            {/* Invoice Information */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Invoice Information
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Invoice Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Place of Supply
                  </label>
                  <select
                    value={placeOfSupplyCode}
                    onChange={(e) => setPlaceOfSupplyCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Payment Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="Due on Receipt">Due on Receipt</option>
                    <option value="Net 7">Net 7</option>
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 45">Net 45</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Business & Customer side-by-side */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Business Information
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Business Name
                    </label>
                    <input
                      type="text"
                      value={bizName}
                      onChange={(e) => setBizName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Address
                    </label>
                    <input
                      type="text"
                      value={bizAddress}
                      onChange={(e) => setBizAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={bizPhone}
                      onChange={(e) => setBizPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Email
                    </label>
                    <input
                      type="email"
                      value={bizEmail}
                      onChange={(e) => setBizEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={bizGstin}
                      onChange={(e) => setBizGstin(e.target.value.toUpperCase())}
                      placeholder="24AAAAA0000A1Z5"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Business State
                    </label>
                    <select
                      value={bizStateCode}
                      onChange={(e) => setBizStateCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {INDIAN_STATES.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} - {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Customer Information
                  </h3>
                  {customers.length > 0 && (
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => handleCustomerSelect(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <option value="">Select saved customer...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      placeholder="e.g. Maheshbhai Joshi"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Billing Address
                    </label>
                    <input
                      type="text"
                      value={custAddress}
                      onChange={(e) => setCustAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={custPhone}
                      onChange={(e) => setCustPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Email
                    </label>
                    <input
                      type="email"
                      value={custEmail}
                      onChange={(e) => setCustEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Customer GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={custGstin}
                      onChange={(e) => setCustGstin(e.target.value.toUpperCase())}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  {!selectedCustomerId && (
                    <div className="flex items-end">
                      <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs text-slate-600 dark:text-slate-400">
                        <input
                          type="checkbox"
                          checked={saveCustomerToBook}
                          onChange={(e) => setSaveCustomerToBook(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                        />
                        <span>Save to customers</span>
                      </label>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Line Items Table */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Products & Services
                </h3>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, emptyItem(profile.defaultTaxRate)])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="pb-2.5 pr-2 font-medium">Item Name & Description</th>
                      <th className="w-24 pb-2.5 px-1.5 font-medium">HSN/SAC</th>
                      <th className="w-20 pb-2.5 px-1.5 font-medium">Qty</th>
                      <th className="w-24 pb-2.5 px-1.5 font-medium">Unit</th>
                      <th className="w-28 pb-2.5 px-1.5 font-medium">Price / Unit</th>
                      <th className="w-32 pb-2.5 px-1.5 font-medium">Discount</th>
                      {gstEnabled && <th className="w-28 pb-2.5 px-1.5 font-medium">GST Rate</th>}
                      <th className="w-28 pb-2.5 pl-2 text-right font-medium">Total</th>
                      <th className="w-9 pb-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {items.map((item, idx) => {
                      const computed = totals.items[idx];
                      return (
                        <tr key={item.id} className="align-top">
                          <td className="py-2.5 pr-2">
                            <input
                              type="text"
                              required
                              placeholder="Item or service name"
                              value={item.name}
                              onChange={(e) => updateItem(idx, { name: e.target.value })}
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <input
                              type="text"
                              placeholder="Description (optional)"
                              value={item.description}
                              onChange={(e) => updateItem(idx, { description: e.target.value })}
                              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 focus:border-emerald-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                            />
                          </td>
                          <td className="px-1.5 py-2.5">
                            <input
                              type="text"
                              placeholder="9105"
                              value={item.hsnSac}
                              onChange={(e) => updateItem(idx, { hsnSac: e.target.value })}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </td>
                          <td className="px-1.5 py-2.5">
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              required
                              value={item.quantity}
                              onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </td>
                          <td className="px-1.5 py-2.5">
                            <select
                              value={item.unit}
                              onChange={(e) => updateItem(idx, { unit: e.target.value })}
                              className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              {COMMON_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-1.5 py-2.5">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              placeholder="0.00"
                              value={item.rate}
                              onChange={(e) => updateItem(idx, { rate: e.target.value })}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </td>
                          <td className="px-1.5 py-2.5">
                            <div className="flex">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={item.discountValue}
                                onChange={(e) => updateItem(idx, { discountValue: e.target.value })}
                                className="w-full rounded-l-md border border-r-0 border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                              <select
                                value={item.discountType}
                                onChange={(e) =>
                                  updateItem(idx, {
                                    discountType: e.target.value as DiscountType,
                                  })
                                }
                                className="rounded-r-md border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                <option value="percent">%</option>
                                <option value="flat">₹</option>
                              </select>
                            </div>
                          </td>
                          {gstEnabled && (
                            <td className="px-1.5 py-2.5">
                              <select
                                value={item.exempt ? 'exempt' : String(item.taxRate)}
                                onChange={(e) => {
                                  if (e.target.value === 'exempt') {
                                    updateItem(idx, { exempt: true, taxRate: 0 });
                                  } else {
                                    updateItem(idx, {
                                      exempt: false,
                                      taxRate: Number(e.target.value),
                                    });
                                  }
                                }}
                                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                <option value="exempt">Exempt</option>
                                {VALID_GST_RATES.map((rate) => (
                                  <option key={rate} value={rate}>
                                    {rate}%
                                  </option>
                                ))}
                              </select>
                            </td>
                          )}
                          <td className="py-2.5 pl-2 pt-4 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatPlainDecimal(computed?.lineTotalPaise ?? 0)}
                          </td>
                          <td className="py-2.5 pl-1 pt-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              disabled={items.length <= 1}
                              aria-label="Remove item"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Summary & Terms */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
                {template === 'dipak_cash_memo' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Warranty Months (વોરંટી માસ)
                      </label>
                      <input
                        type="text"
                        value={warrantyMonths}
                        onChange={(e) => setWarrantyMonths(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Gujarati Cash Memo Terms
                      </label>
                      <textarea
                        rows={2}
                        value={gujaratiTerms}
                        onChange={(e) => setGujaratiTerms(e.target.value)}
                        className="font-gujarati w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Terms & Conditions (GST PDF)
                  </label>
                  <textarea
                    rows={3}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Calculation Summary
                </h3>
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Gross Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(totals.grossSubtotalPaise, profile.currency)}
                    </span>
                  </div>
                  {totals.totalDiscountPaise > 0 && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Discount</span>
                      <span className="font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                        -{formatMoney(totals.totalDiscountPaise, profile.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Taxable Amount</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(totals.taxableSubtotalPaise, profile.currency)}
                    </span>
                  </div>
                  {totals.exemptSubtotalPaise > 0 && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Exempt Amount</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(totals.exemptSubtotalPaise, profile.currency)}
                      </span>
                    </div>
                  )}
                  {gstEnabled && totals.supplyType === 'intra' && (
                    <>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>CGST</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(totals.cgstTotalPaise, profile.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>SGST</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(totals.sgstTotalPaise, profile.currency)}
                        </span>
                      </div>
                    </>
                  )}
                  {gstEnabled && totals.supplyType === 'inter' && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>IGST</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(totals.igstTotalPaise, profile.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Round Off</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(totals.roundOffPaise, profile.currency)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                    <span>Final Invoice Total</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(totals.grandTotalPaise, profile.currency)}
                    </span>
                  </div>
                  <p className="pt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {amountInWords(totals.grandTotalPaise, profile.currency)}
                  </p>
                </div>
              </section>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
