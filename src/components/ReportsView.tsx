import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { BusinessProfile, Invoice, PaymentRecord } from '../types';
import { formatDateIN, formatMoney, formatPlainDecimal } from '../lib/money';
import { exportCsv, getInvoicePaymentSummary } from '../lib/storage';

interface ReportsViewProps {
  profile: BusinessProfile;
  invoices: Invoice[];
  payments: PaymentRecord[];
}

type ReportTab = 'monthly' | 'yearly' | 'paid' | 'outstanding' | 'gst' | 'customers';

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'monthly', label: 'Monthly Revenue' },
  { id: 'yearly', label: 'Yearly Revenue' },
  { id: 'paid', label: 'Paid Invoices' },
  { id: 'outstanding', label: 'Outstanding' },
  { id: 'gst', label: 'GST Summary' },
  { id: 'customers', label: 'Customer Sales' },
];

export function ReportsView({ profile, invoices, payments }: ReportsViewProps) {
  const [tab, setTab] = useState<ReportTab>('monthly');

  const monthlyRows = useMemo(() => {
    const map = new Map<string, { billed: number; collected: number; tax: number; count: number }>();
    for (const inv of invoices) {
      const key = inv.invoiceDate.slice(0, 7) || 'Unknown';
      const cur = map.get(key) ?? { billed: 0, collected: 0, tax: 0, count: 0 };
      const sum = getInvoicePaymentSummary(inv, payments);
      cur.billed += inv.totals.grandTotalPaise;
      cur.collected += sum.paidPaise;
      cur.tax += inv.totals.totalTaxPaise;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [invoices, payments]);

  const yearlyRows = useMemo(() => {
    const map = new Map<string, { billed: number; collected: number; tax: number; count: number }>();
    for (const inv of invoices) {
      const key = inv.invoiceDate.slice(0, 4) || 'Unknown';
      const cur = map.get(key) ?? { billed: 0, collected: 0, tax: 0, count: 0 };
      const sum = getInvoicePaymentSummary(inv, payments);
      cur.billed += inv.totals.grandTotalPaise;
      cur.collected += sum.paidPaise;
      cur.tax += inv.totals.totalTaxPaise;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [invoices, payments]);

  const paidRows = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, sum: getInvoicePaymentSummary(inv, payments) }))
        .filter(({ sum }) => sum.status === 'paid')
        .sort((a, b) => b.inv.invoiceDate.localeCompare(a.inv.invoiceDate)),
    [invoices, payments]
  );

  const outstandingRows = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, sum: getInvoicePaymentSummary(inv, payments) }))
        .filter(({ sum }) => sum.balancePaise > 0)
        .sort((a, b) => a.inv.dueDate.localeCompare(b.inv.dueDate)),
    [invoices, payments]
  );

  const gstRows = useMemo(() => {
    const map = new Map<
      string,
      { rate: string; taxable: number; cgst: number; sgst: number; igst: number; totalTax: number }
    >();
    for (const inv of invoices) {
      if (!inv.gstEnabled) continue;
      for (const hsn of inv.totals.hsnSummary) {
        const rateLabel = hsn.exempt ? 'Exempt' : `${hsn.taxRate}%`;
        const cur = map.get(rateLabel) ?? {
          rate: rateLabel,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
        };
        cur.taxable += hsn.taxablePaise;
        cur.cgst += hsn.cgstPaise;
        cur.sgst += hsn.sgstPaise;
        cur.igst += hsn.igstPaise;
        cur.totalTax += hsn.totalTaxPaise;
        map.set(rateLabel, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.rate.localeCompare(b.rate));
  }, [invoices]);

  const customerRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; billed: number; paid: number; outstanding: number }
    >();
    for (const inv of invoices) {
      const key = inv.customer.name.trim().toLowerCase() || 'unknown';
      const cur = map.get(key) ?? {
        name: inv.customer.name || 'Unknown',
        count: 0,
        billed: 0,
        paid: 0,
        outstanding: 0,
      };
      const sum = getInvoicePaymentSummary(inv, payments);
      cur.count += 1;
      cur.billed += inv.totals.grandTotalPaise;
      cur.paid += sum.paidPaise;
      cur.outstanding += sum.balancePaise;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.billed - a.billed);
  }, [invoices, payments]);

  function handleExportCsv() {
    switch (tab) {
      case 'monthly':
        exportCsv(
          'monthly_revenue_report.csv',
          ['Month', 'Invoices', 'Billed Amount', 'Collected Amount', 'GST Total'],
          monthlyRows.map(([m, d]) => [
            m,
            d.count,
            formatPlainDecimal(d.billed),
            formatPlainDecimal(d.collected),
            formatPlainDecimal(d.tax),
          ])
        );
        break;
      case 'yearly':
        exportCsv(
          'yearly_revenue_report.csv',
          ['Year', 'Invoices', 'Billed Amount', 'Collected Amount', 'GST Total'],
          yearlyRows.map(([y, d]) => [
            y,
            d.count,
            formatPlainDecimal(d.billed),
            formatPlainDecimal(d.collected),
            formatPlainDecimal(d.tax),
          ])
        );
        break;
      case 'paid':
        exportCsv(
          'paid_invoices_report.csv',
          ['Invoice No', 'Date', 'Customer', 'Total', 'Paid'],
          paidRows.map(({ inv, sum }) => [
            inv.invoiceNumber,
            inv.invoiceDate,
            inv.customer.name,
            formatPlainDecimal(inv.totals.grandTotalPaise),
            formatPlainDecimal(sum.paidPaise),
          ])
        );
        break;
      case 'outstanding':
        exportCsv(
          'outstanding_payments_report.csv',
          ['Invoice No', 'Due Date', 'Customer', 'Status', 'Total', 'Paid', 'Balance Due'],
          outstandingRows.map(({ inv, sum }) => [
            inv.invoiceNumber,
            inv.dueDate,
            inv.customer.name,
            sum.status,
            formatPlainDecimal(inv.totals.grandTotalPaise),
            formatPlainDecimal(sum.paidPaise),
            formatPlainDecimal(sum.balancePaise),
          ])
        );
        break;
      case 'gst':
        exportCsv(
          'gst_summary_report.csv',
          ['GST Rate', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total Tax'],
          gstRows.map((r) => [
            r.rate,
            formatPlainDecimal(r.taxable),
            formatPlainDecimal(r.cgst),
            formatPlainDecimal(r.sgst),
            formatPlainDecimal(r.igst),
            formatPlainDecimal(r.totalTax),
          ])
        );
        break;
      case 'customers':
        exportCsv(
          'customer_sales_report.csv',
          ['Customer', 'Invoices', 'Total Billed', 'Paid', 'Outstanding'],
          customerRows.map((r) => [
            r.name,
            r.count,
            formatPlainDecimal(r.billed),
            formatPlainDecimal(r.paid),
            formatPlainDecimal(r.outstanding),
          ])
        );
        break;
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Financial summaries generated from live records with one-click CSV export.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Report Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          {tab === 'monthly' && (
            <table className="w-full min-w-[600px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Month</th>
                  <th className="px-3 py-3 text-right font-medium">Invoices</th>
                  <th className="px-3 py-3 text-right font-medium">Total Billed</th>
                  <th className="px-3 py-3 text-right font-medium">Collected</th>
                  <th className="px-5 py-3 text-right font-medium">GST Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {monthlyRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                      No invoice records available yet.
                    </td>
                  </tr>
                ) : (
                  monthlyRows.map(([m, d]) => (
                    <tr key={m}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">{m}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{d.count}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatMoney(d.billed, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMoney(d.collected, profile.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(d.tax, profile.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'yearly' && (
            <table className="w-full min-w-[600px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Year</th>
                  <th className="px-3 py-3 text-right font-medium">Invoices</th>
                  <th className="px-3 py-3 text-right font-medium">Total Billed</th>
                  <th className="px-3 py-3 text-right font-medium">Collected</th>
                  <th className="px-5 py-3 text-right font-medium">GST Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {yearlyRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                      No invoice records available yet.
                    </td>
                  </tr>
                ) : (
                  yearlyRows.map(([y, d]) => (
                    <tr key={y}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">{y}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{d.count}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatMoney(d.billed, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMoney(d.collected, profile.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(d.tax, profile.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'paid' && (
            <table className="w-full min-w-[600px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Invoice No</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 text-right font-medium">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {paidRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-12 text-center text-slate-500">
                      No paid invoices yet.
                    </td>
                  </tr>
                ) : (
                  paidRows.map(({ inv, sum }) => (
                    <tr key={inv.id}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">#{inv.invoiceNumber}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatDateIN(inv.invoiceDate)}</td>
                      <td className="px-3 py-3">{inv.customer.name}</td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMoney(sum.paidPaise, inv.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'outstanding' && (
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Invoice No</th>
                  <th className="px-3 py-3 font-medium">Due Date</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="px-3 py-3 text-right font-medium">Paid</th>
                  <th className="px-5 py-3 text-right font-medium">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {outstandingRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                      No outstanding balances.
                    </td>
                  </tr>
                ) : (
                  outstandingRows.map(({ inv, sum }) => (
                    <tr key={inv.id}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">#{inv.invoiceNumber}</td>
                      <td className="px-3 py-3 font-mono text-xs">{formatDateIN(inv.dueDate)}</td>
                      <td className="px-3 py-3">{inv.customer.name}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(inv.totals.grandTotalPaise, inv.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(sum.paidPaise, inv.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                        {formatMoney(sum.balancePaise, inv.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'gst' && (
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">GST Rate</th>
                  <th className="px-3 py-3 text-right font-medium">Taxable Value</th>
                  <th className="px-3 py-3 text-right font-medium">CGST</th>
                  <th className="px-3 py-3 text-right font-medium">SGST</th>
                  <th className="px-3 py-3 text-right font-medium">IGST</th>
                  <th className="px-5 py-3 text-right font-medium">Total Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {gstRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                      No GST-enabled invoices recorded yet.
                    </td>
                  </tr>
                ) : (
                  gstRows.map((r) => (
                    <tr key={r.rate}>
                      <td className="px-5 py-3 font-mono text-xs font-semibold">{r.rate}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(r.taxable, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(r.cgst, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(r.sgst, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        {formatMoney(r.igst, profile.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatMoney(r.totalTax, profile.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'customers' && (
            <table className="w-full min-w-[600px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 text-right font-medium">Invoices</th>
                  <th className="px-3 py-3 text-right font-medium">Total Billed</th>
                  <th className="px-3 py-3 text-right font-medium">Paid</th>
                  <th className="px-5 py-3 text-right font-medium">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {customerRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                      No customer sales yet.
                    </td>
                  </tr>
                ) : (
                  customerRows.map((r) => (
                    <tr key={r.name}>
                      <td className="px-5 py-3 font-medium">{r.name}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">{r.count}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                        {formatMoney(r.billed, profile.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMoney(r.paid, profile.currency)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-rose-700 dark:text-rose-400 tabular-nums">
                        {formatMoney(r.outstanding, profile.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
