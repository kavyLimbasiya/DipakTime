import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eye, FilePlus2, IndianRupee } from 'lucide-react';
import { BusinessProfile, Invoice, PaymentRecord } from '../types';
import { formatDateIN, formatMoney, paiseToRupees } from '../lib/money';
import { getInvoicePaymentSummary } from '../lib/storage';

interface DashboardViewProps {
  profile: BusinessProfile;
  invoices: Invoice[];
  payments: PaymentRecord[];
  onCreateInvoice: () => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  onViewAllInvoices: () => void;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function DashboardView({
  profile,
  invoices,
  payments,
  onCreateInvoice,
  onPreviewInvoice,
  onViewAllInvoices,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    let totalRevenuePaise = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let partialCount = 0;
    let overdueCount = 0;
    let outstandingPaise = 0;

    const monthlyMap = new Map<string, number>();

    for (const inv of invoices) {
      const summary = getInvoicePaymentSummary(inv, payments);
      totalRevenuePaise += summary.paidPaise;
      outstandingPaise += summary.balancePaise;

      if (summary.status === 'paid') paidCount += 1;
      else if (summary.status === 'partial') partialCount += 1;
      else if (summary.status === 'overdue') overdueCount += 1;
      else unpaidCount += 1;

      const ym = (inv.invoiceDate || '').slice(0, 7);
      if (ym.length === 7) {
        monthlyMap.set(ym, (monthlyMap.get(ym) ?? 0) + inv.totals.grandTotalPaise);
      }
    }

    // Build last 6 months series based on current year/month
    const now = new Date();
    const monthlyData: { label: string; billed: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyData.push({
        label: `${MONTH_NAMES[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        billed: paiseToRupees(monthlyMap.get(key) ?? 0),
      });
    }

    const statusData = [
      { name: 'Paid', value: paidCount, color: '#15803d' },
      { name: 'Partially Paid', value: partialCount, color: '#0284c7' },
      { name: 'Unpaid', value: unpaidCount, color: '#d97706' },
      { name: 'Overdue', value: overdueCount, color: '#e11d48' },
    ].filter((s) => s.value > 0);

    return {
      totalRevenuePaise,
      outstandingPaise,
      totalInvoices: invoices.length,
      paidCount,
      unpaidCount: unpaidCount + partialCount,
      overdueCount,
      monthlyData,
      statusData,
    };
  }, [invoices, payments]);

  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [invoices]
  );

  const kpis = [
    {
      label: 'Total Revenue Collected',
      value: formatMoney(stats.totalRevenuePaise, profile.currency),
      sub:
        stats.outstandingPaise > 0
          ? `${formatMoney(stats.outstandingPaise, profile.currency)} outstanding`
          : 'No pending balance',
    },
    { label: 'Total Invoices', value: String(stats.totalInvoices), sub: 'All saved records' },
    { label: 'Paid Invoices', value: String(stats.paidCount), sub: 'Settled in full' },
    {
      label: 'Unpaid Invoices',
      value: String(stats.unpaidCount),
      sub: 'Awaiting or partial payment',
    },
    { label: 'Overdue Invoices', value: String(stats.overdueCount), sub: 'Past due date' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Live metrics calculated strictly from your saved invoices and payments.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateInvoice}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
        >
          <FilePlus2 className="h-4 w-4" />
          Create Invoice
        </button>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {kpi.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Empty state if zero invoices */}
      {invoices.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
            <IndianRupee className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Your workspace is ready
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Create your first GST tax invoice or Dipak Time Cash Memo. All revenue charts, payment
            statuses, and customer totals will update automatically from real records.
          </p>
          <button
            type="button"
            onClick={onCreateInvoice}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <FilePlus2 className="h-4 w-4" />
            Create First Invoice
          </button>
        </div>
      ) : (
        <>
          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Billed Revenue
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Total invoice value over the last 6 months ({profile.currency})
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.monthlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip
                      formatter={(val: unknown) => [
                        formatMoney(Math.round(Number(val) * 100), profile.currency),
                        'Billed',
                      ]}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="billed" fill="#15803d" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Payment Status Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Distribution across {stats.totalInvoices} invoice{stats.totalInvoices === 1 ? '' : 's'}
              </p>
              <div className="mt-3 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.statusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {stats.statusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5">
                {stats.statusData.map((s) => (
                  <div key={s.name} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Invoice Activity
              </h2>
              <button
                type="button"
                onClick={onViewAllInvoices}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                View all invoices
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">Invoice No</th>
                    <th className="px-3 py-3 font-medium">Customer</th>
                    <th className="px-3 py-3 font-medium">Date</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 text-right font-medium">Amount</th>
                    <th className="px-5 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {recentInvoices.map((inv) => {
                    const summary = getInvoicePaymentSummary(inv, payments);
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
                        <td className="px-3 py-3 text-slate-800 dark:text-slate-200">
                          {inv.customer.name}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatDateIN(inv.invoiceDate)}
                        </td>
                        <td className={`px-3 py-3 text-xs font-medium ${statusClass}`}>
                          {statusLabel}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatMoney(inv.totals.grandTotalPaise, inv.currency)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
