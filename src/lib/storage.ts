import {
  BusinessProfile,
  Customer,
  Invoice,
  PaymentRecord,
  PaymentStatus,
  UserAccount,
  WorkspaceData,
} from '../types';
import { todayISO } from './money';

const ACCOUNTS_KEY = 'invoicepro_accounts_v1';
const SESSION_KEY = 'invoicepro_session_v1';
const LOGGED_OUT_KEY = 'invoicepro_logged_out_v1';
const THEME_KEY = 'invoicepro_theme_v1';
const WORKSPACE_PREFIX = 'invoicepro_ws_v1_';
const DRAFT_PREFIX = 'invoicepro_draft_v1_';

export const DIPAK_TIME_PRESET: BusinessProfile = {
  name: 'Dipak Time',
  gujaratiName: 'દિપક ટાઈમ',
  tagline: 'Authorised Watch & Wall Clock Dealer',
  dealerBrands: 'Ajanta · Orpat · Sonata · Titan',
  dealerBrandsGujarati: 'અજન્તા • ઓરપેટ • સોનાટા • ટાઈટન',
  jurisdiction: 'Subject to Rajkot Jurisdiction',
  logoDataUrl: '',
  address: 'Bedipara, Parevadi Chowk, Opposite Subhash Statue, Rajkot-3, Gujarat',
  gujaratiAddress: 'બેડીપરા, પારેવડી ચોક, સુભાષ સ્ટેચ્યુ સામે, રાજકોટ-૩.',
  phone: '98251 96533',
  email: '',
  gstin: '',
  stateCode: '24',
  stateName: 'Gujarat',
  invoicePrefix: '',
  nextInvoiceNumber: 1,
  defaultTaxRate: 0,
  defaultGstEnabled: true,
  defaultPaymentTerms: 'Due on Receipt',
  defaultTemplate: 'dipak_cash_memo',
  warrantyMonths: '12',
  notes: 'No waterproof guarantee',
  terms: 'Thank you for your business.',
  gujaratiTerms:
    '(૧) વોરંટી માસ __MONTHS__ અંદર કશી ભાંગતુટ અથવા પાણી વગર ક્લોક બંધ પડશે તો રીપેર કરી આપીશુ.\n(૨) ભુલચુક લેવીદેવી.',
  bankName: '',
  bankAccountName: 'Dipak Time',
  bankAccountNumber: '',
  bankIfsc: '',
  bankBranch: 'Rajkot',
  upiId: '',
  currency: 'INR',
  theme: 'light',
};

export const DEFAULT_PROFILE: BusinessProfile = {
  name: 'My Business',
  gujaratiName: '',
  tagline: '',
  dealerBrands: '',
  dealerBrandsGujarati: '',
  jurisdiction: 'Subject to local jurisdiction',
  logoDataUrl: '',
  address: '',
  gujaratiAddress: '',
  phone: '',
  email: '',
  gstin: '',
  stateCode: '24',
  stateName: 'Gujarat',
  invoicePrefix: '',
  nextInvoiceNumber: 1,
  defaultTaxRate: 18,
  defaultGstEnabled: true,
  defaultPaymentTerms: 'Net 15',
  defaultTemplate: 'gst_tax',
  warrantyMonths: '12',
  notes: 'Thank you for your business.',
  terms:
    '1. Payment is due by the due date stated on this invoice.\n2. Goods once sold will not be taken back without prior approval.\n3. Errors and omissions excepted (E.&O.E.).',
  gujaratiTerms: DIPAK_TIME_PRESET.gujaratiTerms,
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  bankIfsc: '',
  bankBranch: '',
  upiId: '',
  currency: 'INR',
  theme: 'light',
};

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    const hex = Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${prefix}_${hex}`;
  }
  throw new Error('Secure random generator is unavailable in this browser.');
}

const PBKDF2_PREFIX = 'pbkdf2$100000$';

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPasswordLegacySha256(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('WebCrypto API is required for secure password hashing.');
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = new TextEncoder().encode(salt);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  const hex = Array.from(new Uint8Array(derived))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${PBKDF2_PREFIX}${hex}`;
}

async function verifyPassword(
  password: string,
  salt: string,
  storedHash: string
): Promise<boolean> {
  if (storedHash.startsWith(PBKDF2_PREFIX)) {
    const candidate = await hashPassword(password, salt);
    return timingSafeEqualStr(candidate, storedHash);
  }
  // Backward-compatible verification for previously stored SHA-256 hashes
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const legacy = await hashPasswordLegacySha256(password, salt);
    return timingSafeEqualStr(legacy, storedHash);
  }
  return false;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Secure random generator is unavailable in this browser.');
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]): void {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function getSessionUser(): UserAccount | null {
  const id = getSessionUserId();
  if (!id) return null;
  return loadAccounts().find((a) => a.id === id) ?? null;
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function isExplicitlyLoggedOut(): boolean {
  try {
    return localStorage.getItem(LOGGED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setExplicitlyLoggedOut(loggedOut: boolean): void {
  try {
    if (loggedOut) {
      localStorage.setItem(LOGGED_OUT_KEY, '1');
    } else {
      localStorage.removeItem(LOGGED_OUT_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function signUpLocal(
  fullName: string,
  email: string,
  password: string,
  useDipakPreset = false
): Promise<UserAccount> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  const accounts = loadAccounts();
  if (accounts.some((a) => a.email === normalizedEmail)) {
    throw new Error('An account with this email already exists.');
  }
  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const account: UserAccount = {
    id: createId('usr'),
    email: normalizedEmail,
    fullName: fullName.trim() || normalizedEmail.split('@')[0],
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };
  accounts.push(account);
  saveAccounts(accounts);
  localStorage.setItem(SESSION_KEY, account.id);

  // Initialize isolated empty workspace (zero hardcoded statistics)
  const initialProfile: BusinessProfile = useDipakPreset
    ? { ...DIPAK_TIME_PRESET, email: normalizedEmail }
    : { ...DEFAULT_PROFILE, bankAccountName: account.fullName, email: normalizedEmail };

  saveWorkspace(account.id, {
    profile: initialProfile,
    customers: [],
    invoices: [],
    payments: [],
  });
  return account;
}

export async function loginLocal(email: string, password: string): Promise<UserAccount> {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = loadAccounts();
  const account = accounts.find((a) => a.email === normalizedEmail);
  if (!account) {
    throw new Error('Invalid email or password.');
  }
  const ok = await verifyPassword(password, account.salt, account.passwordHash);
  if (!ok) {
    throw new Error('Invalid email or password.');
  }
  // Transparently upgrade legacy SHA-256 hash to PBKDF2-SHA256 on successful login
  if (!account.passwordHash.startsWith(PBKDF2_PREFIX)) {
    const newSalt = generateSalt();
    const upgradedHash = await hashPassword(password, newSalt);
    const upgraded = accounts.map((a) =>
      a.id === account.id ? { ...a, salt: newSalt, passwordHash: upgradedHash } : a
    );
    saveAccounts(upgraded);
  }
  localStorage.setItem(SESSION_KEY, account.id);
  return account;
}

export async function resetPasswordLocal(
  email: string,
  newPassword: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }
  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => a.email === normalizedEmail);
  if (idx === -1) {
    throw new Error('No local account found with that email address.');
  }
  const salt = generateSalt();
  accounts[idx] = {
    ...accounts[idx],
    salt,
    passwordHash: await hashPassword(newPassword, salt),
  };
  saveAccounts(accounts);
}

/** Ensures quick-access local Dipak Time workspace exists without duplicating */
export async function openDipakLocalWorkspace(): Promise<UserAccount> {
  const email = 'dipaktime@local.invoicepro';
  const accounts = loadAccounts();
  const existing = accounts.find((a) => a.email === email);
  if (existing) {
    localStorage.setItem(SESSION_KEY, existing.id);
    return existing;
  }
  const salt = generateSalt();
  const randomSecret = generateSalt();
  const passwordHash = await hashPassword(randomSecret, salt);
  const account: UserAccount = {
    id: createId('usr'),
    email,
    fullName: 'Dipak Time',
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };
  accounts.push(account);
  saveAccounts(accounts);
  localStorage.setItem(SESSION_KEY, account.id);
  saveWorkspace(account.id, {
    profile: { ...DIPAK_TIME_PRESET },
    customers: [],
    invoices: [],
    payments: [],
  });
  return account;
}

export function loadWorkspace(userId: string): WorkspaceData {
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${userId}`);
    if (!raw) {
      return {
        profile: { ...DEFAULT_PROFILE },
        customers: [],
        invoices: [],
        payments: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    const invoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    const mergedProfile: BusinessProfile = { ...DEFAULT_PROFILE, ...(parsed.profile ?? {}) };
    // Migrate untouched legacy default INV-1001 to 0001 when no invoices have been created yet
    if (
      invoices.length === 0 &&
      mergedProfile.invoicePrefix === 'INV-' &&
      mergedProfile.nextInvoiceNumber === 1001
    ) {
      mergedProfile.invoicePrefix = '';
      mergedProfile.nextInvoiceNumber = 1;
    }
    return {
      profile: mergedProfile,
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      invoices,
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    };
  } catch {
    return {
      profile: { ...DEFAULT_PROFILE },
      customers: [],
      invoices: [],
      payments: [],
    };
  }
}

export function saveWorkspace(userId: string, data: WorkspaceData): void {
  localStorage.setItem(`${WORKSPACE_PREFIX}${userId}`, JSON.stringify(data));
}

export interface BuilderDraft {
  draftId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  items: WorkspaceData['invoices'][number]['items'];
  globalTaxPct: string;
  note: string;
  placeOfSupplyCode: string;
  warrantyMonths: string;
  fileNameInput: string;
}

export function loadBuilderDraft(userId: string): BuilderDraft | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = stripUnsafeKeys(JSON.parse(raw)) as Partial<BuilderDraft>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.invoiceNumber !== 'string') {
      return null;
    }
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
      return null;
    }
    return {
      draftId: typeof parsed.draftId === 'string' && parsed.draftId ? parsed.draftId : createId('inv'),
      invoiceNumber: parsed.invoiceNumber,
      invoiceDate: typeof parsed.invoiceDate === 'string' ? parsed.invoiceDate : todayISO(),
      dueDate: typeof parsed.dueDate === 'string' ? parsed.dueDate : todayISO(),
      customerId: typeof parsed.customerId === 'string' ? parsed.customerId : '',
      customerName: typeof parsed.customerName === 'string' ? parsed.customerName : '',
      customerPhone: typeof parsed.customerPhone === 'string' ? parsed.customerPhone : '',
      customerGstin: typeof parsed.customerGstin === 'string' ? parsed.customerGstin : '',
      items: parsed.items,
      globalTaxPct: typeof parsed.globalTaxPct === 'string' ? parsed.globalTaxPct : '0',
      note: typeof parsed.note === 'string' ? parsed.note : '',
      placeOfSupplyCode:
        typeof parsed.placeOfSupplyCode === 'string' ? parsed.placeOfSupplyCode : '24',
      warrantyMonths: typeof parsed.warrantyMonths === 'string' ? parsed.warrantyMonths : '12',
      fileNameInput: typeof parsed.fileNameInput === 'string' ? parsed.fileNameInput : '',
    };
  } catch {
    return null;
  }
}

export function saveBuilderDraft(userId: string, draft: BuilderDraft): void {
  try {
    localStorage.setItem(`${DRAFT_PREFIX}${userId}`, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

export function clearBuilderDraft(userId: string): void {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${userId}`);
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedTheme(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme);
}

/** Calculate paid amount, balance due, and derived status strictly from payments */
export function getInvoicePaymentSummary(
  invoice: Invoice,
  payments: PaymentRecord[],
  asOfDate = todayISO()
): {
  paidPaise: number;
  balancePaise: number;
  status: PaymentStatus;
} {
  const paidPaise = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amountPaise, 0);
  const grandTotal = invoice.totals.grandTotalPaise;
  const balancePaise = Math.max(0, grandTotal - paidPaise);

  let status: PaymentStatus;
  if (grandTotal > 0 && paidPaise >= grandTotal) {
    status = 'paid';
  } else if (invoice.dueDate && invoice.dueDate < asOfDate && balancePaise > 0) {
    status = 'overdue';
  } else if (paidPaise > 0) {
    status = 'partial';
  } else {
    status = 'unpaid';
  }
  return { paidPaise, balancePaise, status };
}

/** Generate a guaranteed unique invoice number based on prefix & existing records */
export function generateUniqueInvoiceNumber(
  profile: BusinessProfile,
  existingInvoices: Invoice[]
): { invoiceNumber: string; nextNumber: number } {
  const used = new Set(
    existingInvoices.map((inv) => inv.invoiceNumber.trim().toLowerCase())
  );
  let num = Math.max(1, Math.floor(profile.nextInvoiceNumber || 1));
  const prefix = profile.invoicePrefix ?? '';
  const formatNum = (n: number) => `${prefix}${String(n).padStart(4, '0')}`;
  let candidate = formatNum(num);
  let safety = 0;
  while (used.has(candidate.toLowerCase()) && safety < 10000) {
    num += 1;
    candidate = formatNum(num);
    safety += 1;
  }
  return { invoiceNumber: candidate, nextNumber: num + 1 };
}

function stripUnsafeKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripUnsafeKeys);
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = stripUnsafeKeys(val);
    }
    return clean;
  }
  return value;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Validates and sanitizes an imported JSON backup before saving it to localStorage. */
export function sanitizeImportedWorkspace(raw: unknown): WorkspaceData {
  const cleaned = stripUnsafeKeys(raw);
  if (!cleaned || typeof cleaned !== 'object') {
    throw new Error('Invalid backup structure.');
  }
  const candidate = cleaned as Partial<WorkspaceData>;
  if (!candidate.profile || typeof candidate.profile !== 'object') {
    throw new Error('Backup is missing business profile data.');
  }
  if (!Array.isArray(candidate.invoices) || !Array.isArray(candidate.customers)) {
    throw new Error('Backup is missing invoices or customers list.');
  }
  if (candidate.invoices.length > 10000 || candidate.customers.length > 10000) {
    throw new Error('Backup contains too many records.');
  }
  const payments = Array.isArray(candidate.payments) ? candidate.payments : [];
  if (payments.length > 50000) {
    throw new Error('Backup contains too many payment records.');
  }
  const safeLogo =
    typeof candidate.profile.logoDataUrl === 'string' &&
    SAFE_DATA_IMAGE_RE.test(candidate.profile.logoDataUrl)
      ? candidate.profile.logoDataUrl
      : '';
  const profile: BusinessProfile = {
    ...DEFAULT_PROFILE,
    ...candidate.profile,
    logoDataUrl: safeLogo,
    nextInvoiceNumber: Math.max(1, Math.floor(Number(candidate.profile.nextInvoiceNumber) || 1)),
  };
  const validInvoices = candidate.invoices.filter(
    (inv): inv is Invoice =>
      !!inv &&
      typeof inv === 'object' &&
      typeof inv.id === 'string' &&
      typeof inv.invoiceNumber === 'string' &&
      !!inv.totals &&
      typeof inv.totals === 'object' &&
      Array.isArray(inv.totals.items)
  );
  const validCustomers = candidate.customers.filter(
    (c): c is Customer =>
      !!c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string'
  );
  const validPayments = payments.filter(
    (p): p is PaymentRecord =>
      !!p &&
      typeof p === 'object' &&
      typeof p.id === 'string' &&
      typeof p.invoiceId === 'string' &&
      typeof p.amountPaise === 'number' &&
      Number.isFinite(p.amountPaise)
  );
  return {
    profile,
    customers: validCustomers,
    invoices: validInvoices,
    payments: validPayments,
  };
}

export function exportCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number): string => {
    let str = String(cell ?? '');
    if (str && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const safeFile =
    filename
      .trim()
      .replace(/\.csv$/i, '')
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .slice(0, 80) || 'report';
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\r\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFile}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getCustomerTotals(
  customer: Customer,
  invoices: Invoice[],
  payments: PaymentRecord[]
): { billedPaise: number; paidPaise: number; outstandingPaise: number; invoiceCount: number } {
  const related = invoices.filter(
    (inv) =>
      inv.customer.customerId === customer.id ||
      (inv.customer.name.trim().toLowerCase() === customer.name.trim().toLowerCase() &&
        !inv.customer.customerId)
  );
  let billedPaise = 0;
  let paidPaise = 0;
  for (const inv of related) {
    billedPaise += inv.totals.grandTotalPaise;
    paidPaise += payments
      .filter((p) => p.invoiceId === inv.id)
      .reduce((sum, p) => sum + p.amountPaise, 0);
  }
  return {
    billedPaise,
    paidPaise,
    outstandingPaise: Math.max(0, billedPaise - paidPaise),
    invoiceCount: related.length,
  };
}
