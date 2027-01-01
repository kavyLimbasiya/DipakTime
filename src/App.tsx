import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CreditCard,
  Download,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
} from 'lucide-react';
import {
  AppRoute,
  BusinessProfile,
  Customer,
  Invoice,
  InvoiceTemplate,
  PaymentRecord,
  UserAccount,
  WorkspaceData,
} from './types';
import {
  clearSession,
  createId,
  generateUniqueInvoiceNumber,
  getSavedTheme,
  getSessionUser,
  isExplicitlyLoggedOut,
  loadWorkspace,
  openDipakLocalWorkspace,
  saveTheme,
  saveWorkspace,
  setExplicitlyLoggedOut,
} from './lib/storage';
import { addDaysISO, todayISO } from './lib/money';
import { AuthScreen } from './components/AuthScreen';
import { SplitInvoiceBuilder } from './components/SplitInvoiceBuilder';
import { DashboardView } from './components/DashboardView';
import { InvoicesView } from './components/InvoicesView';
import { CustomersView } from './components/CustomersView';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { InvoicePreviewModal } from './components/InvoicePreviewModal';
import { PaymentModal } from './components/PaymentModal';

type ViewMode = 'builder' | AppRoute;

const SAVED_TABS: { id: AppRoute; label: string; icon: typeof FileText }[] = [
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());
  const [user, setUser] = useState<UserAccount | null>(() => getSessionUser());
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(() => {
    const u = getSessionUser();
    return u ? loadWorkspace(u.id) : null;
  });

  // Main UI opens straight into the clean split-screen Invoice Builder matching the screenshot
  const [view, setView] = useState<ViewMode>('builder');
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [builderKey, setBuilderKey] = useState(0);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);

  const [loggedOut, setLoggedOut] = useState<boolean>(() => isExplicitlyLoggedOut());

  const downloadPdfRef = useRef<(() => Promise<void>) | null>(null);

  // Auto-open local Dipak Time workspace on first visit so user immediately sees the clean UI
  // (unless they explicitly clicked Log Out, in which case show the Sign In screen)
  useEffect(() => {
    if (!user && !loggedOut) {
      openDipakLocalWorkspace().then((account) => {
        setUser(account);
        setWorkspace(loadWorkspace(account.id));
      });
    }
  }, [user, loggedOut]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  function persistWorkspace(next: WorkspaceData) {
    setWorkspace(next);
    if (user) {
      saveWorkspace(user.id, next);
    }
  }

  function handleAuthenticated(account: UserAccount) {
    setExplicitlyLoggedOut(false);
    setLoggedOut(false);
    setUser(account);
    setWorkspace(loadWorkspace(account.id));
    setEditingInvoice(null);
    setBuilderKey((k) => k + 1);
    setView('builder');
  }

  function handleLogout() {
    if (user && workspace) {
      saveWorkspace(user.id, workspace);
    }
    clearSession();
    setExplicitlyLoggedOut(true);
    setLoggedOut(true);
    setPreviewInvoiceId(null);
    setPaymentTarget(null);
    setEditingInvoice(null);
    setUser(null);
    setWorkspace(null);
  }

  if (!user && loggedOut) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (!user || !workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#efece4] text-sm text-[#5f5d57]">
        Loading workspace...
      </div>
    );
  }

  const activeWs = workspace;
  const previewInvoice = previewInvoiceId
    ? activeWs.invoices.find((inv) => inv.id === previewInvoiceId) ?? null
    : null;

  function openBuilderForNew() {
    setEditingInvoice(null);
    setBuilderKey((k) => k + 1);
    setView('builder');
  }

  function openBuilderForEdit(invoice: Invoice) {
    setPreviewInvoiceId(null);
    setEditingInvoice(invoice);
    setBuilderKey((k) => k + 1);
    setView('builder');
  }

  function handleSaveInvoice(
    invoice: Invoice,
    newCustomer?: Customer,
    nextInvoiceNum?: number,
    profilePatch?: Partial<BusinessProfile>
  ) {
    setWorkspace((prev) => {
      if (!prev) return prev;
      const exists = prev.invoices.some((inv) => inv.id === invoice.id);
      const nextInvoices = exists
        ? prev.invoices.map((inv) => (inv.id === invoice.id ? invoice : inv))
        : [invoice, ...prev.invoices];

      const nextCustomers = newCustomer
        ? [...prev.customers, newCustomer]
        : prev.customers;

      const nextProfile: BusinessProfile = {
        ...prev.profile,
        ...(profilePatch ?? {}),
        nextInvoiceNumber: nextInvoiceNum
          ? Math.max(prev.profile.nextInvoiceNumber, nextInvoiceNum)
          : prev.profile.nextInvoiceNumber,
      };

      const nextWs: WorkspaceData = {
        ...prev,
        profile: nextProfile,
        customers: nextCustomers,
        invoices: nextInvoices,
      };
      if (user) {
        saveWorkspace(user.id, nextWs);
      }
      return nextWs;
    });
  }

  function handleDuplicateInvoice(source: Invoice) {
    const { invoiceNumber, nextNumber } = generateUniqueInvoiceNumber(
      activeWs.profile,
      activeWs.invoices
    );
    const today = todayISO();
    const copy: Invoice = {
      ...source,
      id: createId('inv'),
      invoiceNumber,
      invoiceDate: today,
      dueDate: addDaysISO(today, 15),
      items: source.items.map((it) => ({ ...it, id: createId('itm') })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistWorkspace({
      ...activeWs,
      profile: { ...activeWs.profile, nextInvoiceNumber: nextNumber },
      invoices: [copy, ...activeWs.invoices],
    });
    setPreviewInvoiceId(copy.id);
  }

  function handleDeleteInvoice(invoiceId: string) {
    persistWorkspace({
      ...activeWs,
      invoices: activeWs.invoices.filter((inv) => inv.id !== invoiceId),
      payments: activeWs.payments.filter((pay) => pay.invoiceId !== invoiceId),
    });
    if (previewInvoiceId === invoiceId) {
      setPreviewInvoiceId(null);
    }
  }

  function handleSwitchTemplate(invoiceId: string, template: InvoiceTemplate) {
    const nextInvoices = activeWs.invoices.map((inv) =>
      inv.id === invoiceId ? { ...inv, template, updatedAt: new Date().toISOString() } : inv
    );
    persistWorkspace({ ...activeWs, invoices: nextInvoices });
  }

  function handleSaveCustomer(customer: Customer) {
    const exists = activeWs.customers.some((c) => c.id === customer.id);
    const nextCustomers = exists
      ? activeWs.customers.map((c) => (c.id === customer.id ? customer : c))
      : [...activeWs.customers, customer];
    persistWorkspace({ ...activeWs, customers: nextCustomers });
  }

  function handleDeleteCustomer(customerId: string) {
    persistWorkspace({
      ...activeWs,
      customers: activeWs.customers.filter((c) => c.id !== customerId),
    });
  }

  function handleSavePayment(record: PaymentRecord) {
    persistWorkspace({
      ...activeWs,
      payments: [record, ...activeWs.payments],
    });
  }

  function handleDeletePayment(paymentId: string) {
    persistWorkspace({
      ...activeWs,
      payments: activeWs.payments.filter((p) => p.id !== paymentId),
    });
  }

  function handleSaveProfile(profile: BusinessProfile) {
    persistWorkspace({ ...activeWs, profile });
  }

  function handleImportBackup(data: WorkspaceData) {
    persistWorkspace(data);
  }

  return (
    <div className="min-h-screen bg-[#efece4] text-[#141414] dark:bg-slate-950 dark:text-slate-100">
      {/* Minimal Clean Top Header matching screenshot */}
      <header className="sticky top-0 z-30 flex h-[58px] items-center justify-between gap-4 border-b border-[#e5e1d8] bg-white px-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <button
          type="button"
          onClick={() => setView('builder')}
          className="font-display text-[17px] font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0 dark:text-white"
        >
          {activeWs.profile.name || 'Dipak Time'}
        </button>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Saved button (opens full InvoicePro workspace tabs) */}
          <button
            type="button"
            onClick={() => setView(view === 'builder' ? 'invoices' : 'builder')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e5e1d8] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] transition-colors hover:bg-[#f7f5f0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {view === 'builder' ? (
              <>
                <History className="h-3.5 w-3.5 text-[#5f5d57] dark:text-slate-300" />
                Saved
              </>
            ) : (
              <>
                <ArrowLeft className="h-3.5 w-3.5 text-[#5f5d57] dark:text-slate-300" />
                Builder
              </>
            )}
          </button>

          {/* Primary solid black Download PDF button */}
          <button
            type="button"
            onClick={() => {
              if (view !== 'builder') {
                setView('builder');
                setTimeout(() => {
                  downloadPdfRef.current?.();
                }, 60);
              } else {
                downloadPdfRef.current?.();
              }
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#141414] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2a2a2a] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
        </div>
      </header>

      {/* Main Content */}
      {view === 'builder' ? (
        <SplitInvoiceBuilder
          key={builderKey}
          userId={user.id}
          profile={activeWs.profile}
          customers={activeWs.customers}
          existingInvoices={activeWs.invoices}
          editingInvoice={editingInvoice}
          paperTone="white"
          onSaveInvoice={handleSaveInvoice}
          onResetEditing={() => setEditingInvoice(null)}
          triggerDownloadRef={downloadPdfRef}
        />
      ) : (
        <div className="mx-auto w-full max-w-[1220px] px-4 py-6 sm:px-6">
          {/* Clean Horizontal Sub-Navigation for Saved Workspace */}
          <nav className="mb-6 flex flex-wrap items-center gap-1 rounded-xl border border-[#e5e1d8] bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
            {SAVED_TABS.map(({ id, label, icon: Icon }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#141414] text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-[#5f5d57] hover:bg-[#f4f2ec] hover:text-[#141414] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </nav>

          {view === 'dashboard' && (
            <DashboardView
              profile={activeWs.profile}
              invoices={activeWs.invoices}
              payments={activeWs.payments}
              onCreateInvoice={openBuilderForNew}
              onPreviewInvoice={(inv) => setPreviewInvoiceId(inv.id)}
              onViewAllInvoices={() => setView('invoices')}
            />
          )}
          {view === 'invoices' && (
            <InvoicesView
              profile={activeWs.profile}
              invoices={activeWs.invoices}
              payments={activeWs.payments}
              onCreateInvoice={openBuilderForNew}
              onEditInvoice={openBuilderForEdit}
              onDuplicateInvoice={handleDuplicateInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onPreviewInvoice={(inv) => setPreviewInvoiceId(inv.id)}
              onRecordPayment={(inv) => setPaymentTarget(inv)}
            />
          )}
          {view === 'customers' && (
            <CustomersView
              profile={activeWs.profile}
              customers={activeWs.customers}
              invoices={activeWs.invoices}
              payments={activeWs.payments}
              onSaveCustomer={handleSaveCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onPreviewInvoice={(inv) => setPreviewInvoiceId(inv.id)}
            />
          )}
          {view === 'payments' && (
            <PaymentsView
              profile={activeWs.profile}
              invoices={activeWs.invoices}
              payments={activeWs.payments}
              onRecordPayment={(inv) => setPaymentTarget(inv)}
              onDeletePayment={handleDeletePayment}
            />
          )}
          {view === 'reports' && (
            <ReportsView
              profile={activeWs.profile}
              invoices={activeWs.invoices}
              payments={activeWs.payments}
            />
          )}
          {view === 'settings' && (
            <SettingsView
              profile={activeWs.profile}
              workspace={activeWs}
              theme={theme}
              onToggleTheme={toggleTheme}
              onSaveProfile={handleSaveProfile}
              onImportBackup={handleImportBackup}
            />
          )}
        </div>
      )}

      {/* Preview Modal */}
      <InvoicePreviewModal
        invoice={previewInvoice}
        payments={activeWs.payments}
        onClose={() => setPreviewInvoiceId(null)}
        onEdit={openBuilderForEdit}
        onDuplicate={handleDuplicateInvoice}
        onRecordPayment={(inv) => setPaymentTarget(inv)}
        onSwitchTemplate={handleSwitchTemplate}
      />

      {/* Record Payment Modal */}
      {paymentTarget && (
        <PaymentModal
          invoice={paymentTarget}
          payments={activeWs.payments}
          onClose={() => setPaymentTarget(null)}
          onSave={handleSavePayment}
        />
      )}
    </div>
  );
}
