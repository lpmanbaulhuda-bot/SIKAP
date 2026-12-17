import {
  AuditLog,
  DiscountApplication,
  DiscountStage,
  EducationUnit,
  Expense,
  FeeTariff,
  Invoice,
  JournalEntry,
  ModuleKey,
  NotificationItem,
  Payment,
  PaymentMethodType,
  RoleAssignmentContext,
  RoleKey,
  SavingsAccount,
  SavingsAccountType,
  SavingsRequest,
  SavingsTransaction,
  SikapState,
  Student,
  UnitCashRemittance,
} from './types';
import { generateDocNumber, generateId, ParsedStudentImportRow } from './formatters';

export type EngineResult<T = SikapState> =
  | { ok: true; state: SikapState; data?: T }
  | { ok: false; error: string };

// --- 1. RBAC & Scoping Matrix (SRS Section 3.1 & 3.2) ---

const ROLE_MODULES: Record<RoleKey, ModuleKey[]> = {
  administrator: [
    'dashboard',
    'master_yayasan',
    'master_siswa',
    'tarif_tagihan',
    'pembayaran',
    'diskon',
    'tabungan',
    'kas_setoran',
    'laporan',
    'audit_pengaturan',
  ],
  bendahara_yayasan: [
    'dashboard',
    'master_siswa',
    'tarif_tagihan',
    'pembayaran',
    'verifikasi_online',
    'diskon',
    'tabungan',
    'kas_setoran',
    'pengeluaran_jurnal',
    'laporan',
    'audit_pengaturan',
  ],
  kepala_unit: [
    'dashboard',
    'master_siswa',
    'tarif_tagihan',
    'pembayaran',
    'diskon',
    'tabungan',
    'kas_setoran',
    'laporan',
    'audit_pengaturan',
  ],
  bendahara_unit: [
    'dashboard',
    'master_siswa',
    'tarif_tagihan',
    'pembayaran',
    'diskon',
    'tabungan',
    'kas_setoran',
    'laporan',
    'audit_pengaturan',
  ],
  wali_kelas: ['dashboard', 'master_siswa', 'tarif_tagihan', 'pembayaran', 'laporan'],
  orang_tua: ['dashboard', 'tarif_tagihan', 'pembayaran', 'diskon', 'tabungan', 'laporan'],
};

export function getAllowedModules(role: RoleKey): ModuleKey[] {
  return ROLE_MODULES[role] ?? ['dashboard'];
}

export function canAccessModule(role: RoleKey, mod: ModuleKey): boolean {
  return getAllowedModules(role).includes(mod);
}

export function getParentChildStudentIds(state: SikapState, parentId?: string): string[] {
  if (!parentId) return [];
  return state.studentGuardians.filter((sg) => sg.parentId === parentId).map((sg) => sg.studentId);
}

export function canAccessStudent(state: SikapState, ctx: RoleAssignmentContext, student: Student): boolean {
  if (ctx.role === 'administrator' || ctx.role === 'bendahara_yayasan') return true;
  if (ctx.role === 'kepala_unit' || ctx.role === 'bendahara_unit') {
    return student.unitId === ctx.unitId;
  }
  if (ctx.role === 'wali_kelas') {
    return student.unitId === ctx.unitId && student.classId === ctx.classId;
  }
  if (ctx.role === 'orang_tua') {
    return getParentChildStudentIds(state, ctx.parentId).includes(student.id);
  }
  return false;
}

export function getScopedUnits(state: SikapState, ctx: RoleAssignmentContext): EducationUnit[] {
  if (ctx.role === 'administrator' || ctx.role === 'bendahara_yayasan') {
    return state.units;
  }
  if (ctx.role === 'orang_tua') {
    const childUnitIds = new Set(getScopedStudents(state, ctx).map((s) => s.unitId));
    return state.units.filter((u) => childUnitIds.has(u.id));
  }
  return state.units.filter((u) => u.id === ctx.unitId);
}

export function getScopedStudents(state: SikapState, ctx: RoleAssignmentContext): Student[] {
  return state.students.filter((s) => canAccessStudent(state, ctx, s));
}

export function getScopedInvoices(state: SikapState, ctx: RoleAssignmentContext): Invoice[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.invoices.filter((inv) => allowedIds.has(inv.studentId));
}

export function getScopedPayments(state: SikapState, ctx: RoleAssignmentContext): Payment[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.payments.filter((p) => allowedIds.has(p.studentId));
}

export function getScopedDiscountApplications(
  state: SikapState,
  ctx: RoleAssignmentContext
): DiscountApplication[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.discountApplications.filter((d) => allowedIds.has(d.studentId));
}

export function getScopedSavingsAccounts(state: SikapState, ctx: RoleAssignmentContext): SavingsAccount[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.savingsAccounts.filter((sa) => allowedIds.has(sa.studentId));
}

export function getScopedSavingsTransactions(
  state: SikapState,
  ctx: RoleAssignmentContext
): SavingsTransaction[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.savingsTransactions.filter((tx) => allowedIds.has(tx.studentId));
}

export function getScopedSavingsRequests(state: SikapState, ctx: RoleAssignmentContext): SavingsRequest[] {
  const allowedIds = new Set(getScopedStudents(state, ctx).map((s) => s.id));
  return state.savingsRequests.filter((sr) => allowedIds.has(sr.studentId));
}

// --- Helper: Audit Log & Journal Builders ---

function appendAudit(
  state: SikapState,
  ctx: RoleAssignmentContext,
  params: Omit<AuditLog, 'id' | 'foundationId' | 'actorName' | 'actorRole' | 'correlationId' | 'timestamp'>
): AuditLog {
  return {
    id: generateId('aud'),
    foundationId: state.foundation.id,
    actorName: ctx.displayName,
    actorRole: ctx.role,
    correlationId: generateId('CORR').toUpperCase(),
    timestamp: new Date().toISOString(),
    ...params,
  };
}

function toIntRupiah(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

// --- 2. Master Data Operations ---

export function createEducationUnit(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { unitCode: string; unitName: string; address: string; phone: string; principalName: string }
): EngineResult<EducationUnit> {
  if (ctx.role !== 'administrator') {
    return { ok: false, error: 'Hanya Administrator yang dapat menambah unit pendidikan.' };
  }
  const code = input.unitCode.trim().toUpperCase();
  const name = input.unitName.trim();
  if (!code || !name) {
    return { ok: false, error: 'Kode unit dan nama unit wajib diisi.' };
  }
  if (state.units.some((u) => u.unitCode.toUpperCase() === code)) {
    return { ok: false, error: `Kode unit "${code}" sudah terdaftar.` };
  }
  const newUnit: EducationUnit = {
    id: `unit-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36).slice(-3)}`,
    foundationId: state.foundation.id,
    unitCode: code,
    unitName: name,
    address: input.address.trim() || '-',
    phone: input.phone.trim() || '-',
    principalName: input.principalName.trim() || '-',
    status: 'active',
  };

  const newCounterAccount = {
    id: `acc-loket-${code.toLowerCase()}`,
    foundationId: state.foundation.id,
    unitId: newUnit.id,
    accountCode: `111${state.financialAccounts.length + 1}`,
    accountName: `Kas Loket ${name}`,
    accountType: 'cash_unit_counter' as const,
    balance: 0,
  };

  const newSavingsFund = {
    id: `sfa-${code.toLowerCase()}`,
    foundationId: state.foundation.id,
    unitId: newUnit.id,
    accountName: `Kas Dana Tabungan ${name}`,
    cashBalance: 0,
  };

  const audit = appendAudit(state, ctx, {
    action: 'CREATE_UNIT',
    entityType: 'education_unit',
    entityId: newUnit.id,
    unitId: newUnit.id,
    afterSummary: `${newUnit.unitCode} — ${newUnit.unitName}`,
  });

  return {
    ok: true,
    data: newUnit,
    state: {
      ...state,
      units: [...state.units, newUnit],
      financialAccounts: [...state.financialAccounts, newCounterAccount],
      savingsFundAccounts: [...state.savingsFundAccounts, newSavingsFund],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function createStudent(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    nis: string;
    nisn?: string;
    fullName: string;
    gender: 'L' | 'P';
    unitId: string;
    classId: string;
    parentId?: string;
    relationship?: 'Ayah' | 'Ibu' | 'Wali';
  }
): EngineResult<Student> {
  if (ctx.role !== 'administrator') {
    return { ok: false, error: 'Hanya Administrator yang dapat menambah master siswa.' };
  }
  const nis = input.nis.trim();
  const fullName = input.fullName.trim();
  if (!nis || !fullName || !input.unitId || !input.classId) {
    return { ok: false, error: 'NIS, nama lengkap, unit, dan kelas wajib diisi.' };
  }
  if (state.students.some((s) => s.nis.toLowerCase() === nis.toLowerCase())) {
    return { ok: false, error: `NIS ${nis} sudah terdaftar.` };
  }
  const cls = state.classes.find((c) => c.id === input.classId && c.unitId === input.unitId);
  if (!cls) {
    return { ok: false, error: 'Kelas tidak ditemukan pada unit yang dipilih.' };
  }
  const activeYear = state.academicYears.find((y) => y.isActive) ?? state.academicYears[0];
  const student: Student = {
    id: generateId('stu'),
    foundationId: state.foundation.id,
    nis,
    nisn: input.nisn?.trim() || undefined,
    fullName,
    gender: input.gender,
    birthDate: '2017-01-01',
    address: '-',
    entryDate: new Date().toISOString().slice(0, 10),
    unitId: input.unitId,
    levelId: cls.levelId,
    classId: cls.id,
    academicYearId: activeYear.id,
    status: 'active',
  };

  const guardians = [...state.studentGuardians];
  if (input.parentId) {
    guardians.push({
      id: generateId('sg'),
      studentId: student.id,
      parentId: input.parentId,
      relationship: input.relationship ?? 'Wali',
      isPrimary: true,
    });
  }

  const audit = appendAudit(state, ctx, {
    action: 'CREATE_STUDENT',
    entityType: 'student',
    entityId: student.id,
    unitId: student.unitId,
    afterSummary: `${student.nis} — ${student.fullName}`,
  });

  return {
    ok: true,
    data: student,
    state: {
      ...state,
      students: [...state.students, student],
      studentGuardians: guardians,
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function importStudentsBatch(
  state: SikapState,
  ctx: RoleAssignmentContext,
  rows: ParsedStudentImportRow[]
): EngineResult<{ importedCount: number; skippedErrors: string[] }> {
  if (ctx.role !== 'administrator') {
    return { ok: false, error: 'Hanya Administrator yang dapat mengimpor data siswa.' };
  }
  const existingNis = new Set(state.students.map((s) => s.nis.toLowerCase()));
  const activeYear = state.academicYears.find((y) => y.isActive) ?? state.academicYears[0];
  const newStudents: Student[] = [];
  const skippedErrors: string[] = [];

  for (const row of rows) {
    if (existingNis.has(row.nis.toLowerCase())) {
      skippedErrors.push(`NIS ${row.nis} (${row.fullName}) sudah terdaftar dan dilewati.`);
      continue;
    }
    const unit = state.units.find((u) => u.unitCode.toUpperCase() === row.unitCode.toUpperCase());
    if (!unit) {
      skippedErrors.push(`Kode unit ${row.unitCode} untuk ${row.fullName} tidak ditemukan.`);
      continue;
    }
    const cls =
      state.classes.find((c) => c.unitId === unit.id && c.className.toLowerCase() === row.className.toLowerCase()) ??
      state.classes.find((c) => c.unitId === unit.id);
    if (!cls) {
      skippedErrors.push(`Unit ${unit.unitCode} belum memiliki kelas untuk ${row.fullName}.`);
      continue;
    }
    existingNis.add(row.nis.toLowerCase());
    newStudents.push({
      id: generateId('stu'),
      foundationId: state.foundation.id,
      nis: row.nis,
      nisn: row.nisn,
      fullName: row.fullName,
      gender: row.gender,
      birthDate: '2017-01-01',
      address: '-',
      entryDate: new Date().toISOString().slice(0, 10),
      unitId: unit.id,
      levelId: cls.levelId,
      classId: cls.id,
      academicYearId: activeYear.id,
      status: 'active',
    });
  }

  if (newStudents.length === 0) {
    return {
      ok: false,
      error: skippedErrors[0] ?? 'Tidak ada baris siswa valid untuk diimpor.',
    };
  }

  const audit = appendAudit(state, ctx, {
    action: 'IMPORT_STUDENTS_CSV',
    entityType: 'student',
    entityId: 'batch',
    afterSummary: `${newStudents.length} siswa diimpor (${skippedErrors.length} dilewati)`,
  });

  return {
    ok: true,
    data: { importedCount: newStudents.length, skippedErrors },
    state: {
      ...state,
      students: [...state.students, ...newStudents],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function createFeeTariff(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    unitId: string;
    levelId: string;
    componentId: string;
    amount: number;
    billingPeriod: FeeTariff['billingPeriod'];
    dueDay: number;
  }
): EngineResult<FeeTariff> {
  if (ctx.role !== 'administrator' && ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Administrator atau Bendahara Yayasan yang dapat mengatur tarif.' };
  }
  const amount = toIntRupiah(input.amount);
  if (amount <= 0) {
    return { ok: false, error: 'Nominal tarif harus lebih dari Rp 0.' };
  }
  const activeYear = state.academicYears.find((y) => y.isActive) ?? state.academicYears[0];
  const tariff: FeeTariff = {
    id: generateId('trf'),
    unitId: input.unitId,
    levelId: input.levelId,
    componentId: input.componentId,
    academicYearId: activeYear.id,
    amount,
    billingPeriod: input.billingPeriod,
    dueDay: Math.min(28, Math.max(1, Math.round(input.dueDay || 10))),
    effectiveFrom: '2026-07-01',
    effectiveUntil: '2027-06-30',
    isActive: true,
  };
  const audit = appendAudit(state, ctx, {
    action: 'CREATE_FEE_TARIFF',
    entityType: 'fee_tariff',
    entityId: tariff.id,
    unitId: tariff.unitId,
    afterSummary: `Tarif Rp ${amount} (${tariff.billingPeriod})`,
  });
  return {
    ok: true,
    data: tariff,
    state: {
      ...state,
      feeTariffs: [...state.feeTariffs, tariff],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function generateInvoicesForScope(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    unitId: string;
    classId?: string;
    studentId?: string;
    tariffIds: string[];
    periodLabel: string;
    dueDate: string;
  }
): EngineResult<Invoice[]> {
  if (ctx.role !== 'bendahara_yayasan' && ctx.role !== 'administrator') {
    return { ok: false, error: 'Pembuatan tagihan terpusat dilakukan oleh Bendahara Yayasan atau Administrator.' };
  }
  if (!input.tariffIds.length || !input.periodLabel.trim()) {
    return { ok: false, error: 'Pilih minimal satu komponen tarif dan isi label periode tagihan.' };
  }
  const targetStudents = state.students.filter((s) => {
    if (s.status !== 'active') return false;
    if (input.studentId) return s.id === input.studentId;
    if (input.classId) return s.unitId === input.unitId && s.classId === input.classId;
    return s.unitId === input.unitId;
  });

  if (targetStudents.length === 0) {
    return { ok: false, error: 'Tidak ada siswa aktif yang sesuai dengan cakupan tersebut.' };
  }

  const tariffs = state.feeTariffs.filter((t) => input.tariffIds.includes(t.id) && t.isActive);
  if (tariffs.length === 0) {
    return { ok: false, error: 'Tarif yang dipilih tidak aktif atau tidak ditemukan.' };
  }

  const created: Invoice[] = [];
  let seq = state.invoices.length + 1;
  const activeYear = state.academicYears.find((y) => y.isActive) ?? state.academicYears[0];
  const today = new Date().toISOString().slice(0, 10);

  for (const stu of targetStudents) {
    // Prevent duplicate invoice for same student & periodLabel
    const alreadyExists = state.invoices.some(
      (inv) =>
        inv.studentId === stu.id &&
        inv.periodLabel.toLowerCase() === input.periodLabel.trim().toLowerCase() &&
        inv.status !== 'cancelled'
    );
    if (alreadyExists) continue;

    const invId = generateId('inv');
    const items = tariffs.map((t) => {
      const comp = state.feeComponents.find((c) => c.id === t.componentId);
      return {
        id: generateId('ii'),
        invoiceId: invId,
        tariffId: t.id,
        componentName: comp?.componentName ?? 'Komponen Biaya',
        amount: toIntRupiah(t.amount),
      };
    });
    const gross = items.reduce((sum, it) => sum + it.amount, 0);
    created.push({
      id: invId,
      foundationId: state.foundation.id,
      invoiceNumber: generateDocNumber('INV', seq++),
      studentId: stu.id,
      unitId: stu.unitId,
      classId: stu.classId,
      academicYearId: activeYear.id,
      periodLabel: input.periodLabel.trim(),
      invoiceDate: today,
      dueDate: input.dueDate || today,
      grossAmount: gross,
      discountAmount: 0,
      netAmount: gross,
      paidAmount: 0,
      outstandingAmount: gross,
      status: 'issued',
      items,
    });
  }

  if (created.length === 0) {
    return { ok: false, error: `Tagihan periode "${input.periodLabel}" untuk siswa terpilih sudah pernah diterbitkan.` };
  }

  const audit = appendAudit(state, ctx, {
    action: 'GENERATE_INVOICES',
    entityType: 'invoice',
    entityId: created[0].id,
    unitId: input.unitId,
    afterSummary: `${created.length} tagihan diterbitkan (${input.periodLabel})`,
  });

  return {
    ok: true,
    data: created,
    state: {
      ...state,
      invoices: [...created, ...state.invoices],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

// --- 3. Payments, Idempotency & Reversals (SRS 5.1, 5.2, 6.2, 6.4) ---

export function recalculateInvoice(inv: Invoice): Invoice {
  const net = Math.max(0, toIntRupiah(inv.grossAmount) - toIntRupiah(inv.discountAmount));
  const paid = Math.min(net, Math.max(0, toIntRupiah(inv.paidAmount)));
  const outstanding = Math.max(0, net - paid);
  let status = inv.status;
  if (status !== 'cancelled' && status !== 'draft') {
    if (outstanding === 0 && net > 0) status = 'paid';
    else if (paid > 0) status = 'partial';
    else status = inv.status === 'overdue' ? 'overdue' : 'issued';
  }
  return {
    ...inv,
    netAmount: net,
    paidAmount: paid,
    outstandingAmount: outstanding,
    status,
  };
}

export function recordCashPaymentAtCounter(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    studentId: string;
    invoiceAllocations: { invoiceId: string; amount: number }[];
    idempotencyKey?: string;
  }
): EngineResult<Payment> {
  if (ctx.role !== 'bendahara_unit' && ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Bendahara Unit atau Bendahara Yayasan yang berwenang mencatat pembayaran tunai.' };
  }
  const student = state.students.find((s) => s.id === input.studentId);
  if (!student) return { ok: false, error: 'Siswa tidak ditemukan.' };
  if (ctx.role === 'bendahara_unit' && student.unitId !== ctx.unitId) {
    return { ok: false, error: 'Bendahara Unit hanya dapat memproses siswa pada unit sendiri.' };
  }

  const idemKey = input.idempotencyKey?.trim() || generateId('idem-cash');
  const existingDup = state.payments.find((p) => p.idempotencyKey === idemKey);
  if (existingDup) {
    return { ok: false, error: `Transaksi duplikat terdeteksi (Idempotency Key: ${idemKey}).` };
  }

  if (!input.invoiceAllocations.length) {
    return { ok: false, error: 'Pilih minimal satu tagihan untuk dialokasikan.' };
  }

  let totalAmount = 0;
  for (const alloc of input.invoiceAllocations) {
    const amt = toIntRupiah(alloc.amount);
    if (amt <= 0) return { ok: false, error: 'Nominal alokasi pembayaran harus lebih dari Rp 0.' };
    const inv = state.invoices.find((i) => i.id === alloc.invoiceId && i.studentId === student.id);
    if (!inv) return { ok: false, error: 'Tagihan siswa tidak valid.' };
    if (amt > inv.outstandingAmount) {
      return {
        ok: false,
        error: `Alokasi Rp ${amt} melebihi sisa tagihan ${inv.invoiceNumber} (Rp ${inv.outstandingAmount}).`,
      };
    }
    totalAmount += amt;
  }

  // Locate unit cash counter account (or central cash if Bendahara Yayasan)
  const targetAccount =
    ctx.role === 'bendahara_unit'
      ? state.financialAccounts.find((a) => a.unitId === student.unitId && a.accountType === 'cash_unit_counter')
      : state.financialAccounts.find((a) => a.accountType === 'cash_central');

  if (!targetAccount) {
    return { ok: false, error: 'Akun kas loket unit atau kas pusat tidak ditemukan.' };
  }

  const paymentId = generateId('pay');
  const payment: Payment = {
    id: paymentId,
    foundationId: state.foundation.id,
    paymentNumber: generateDocNumber('PAY', state.payments.length + 1),
    idempotencyKey: idemKey,
    studentId: student.id,
    unitId: student.unitId,
    classId: student.classId,
    collectionUnitId: ctx.role === 'bendahara_unit' ? student.unitId : undefined,
    financialAccountId: targetAccount.id,
    paymentMethod: 'cash_counter',
    amount: totalAmount,
    paymentDate: new Date().toISOString(),
    verificationStatus: 'posted',
    receivedBy: ctx.displayName,
    allocations: input.invoiceAllocations.map((a) => ({
      id: generateId('pa'),
      paymentId,
      invoiceId: a.invoiceId,
      allocatedAmount: toIntRupiah(a.amount),
    })),
  };

  const nextInvoices = state.invoices.map((inv) => {
    const match = payment.allocations.find((a) => a.invoiceId === inv.id);
    if (!match) return inv;
    return recalculateInvoice({
      ...inv,
      paidAmount: inv.paidAmount + match.allocatedAmount,
    });
  });

  const nextAccounts = state.financialAccounts.map((acc) =>
    acc.id === targetAccount.id ? { ...acc, balance: acc.balance + totalAmount } : acc
  );

  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: payment.paymentDate.slice(0, 10),
    unitId: student.unitId,
    sourceType: 'payment',
    sourceId: payment.id,
    description: `Pembayaran tunai ${payment.paymentNumber} a.n. ${student.fullName}`,
    lines: [
      { id: generateId('jl'), accountCode: targetAccount.accountCode, accountName: targetAccount.accountName, debit: totalAmount, credit: 0 },
      { id: generateId('jl'), accountCode: '1201', accountName: 'Piutang Tagihan Siswa', debit: 0, credit: totalAmount },
    ],
  };

  const audit = appendAudit(state, ctx, {
    action: 'RECORD_CASH_PAYMENT',
    entityType: 'payment',
    entityId: payment.id,
    unitId: student.unitId,
    afterSummary: `${payment.paymentNumber} sebesar Rp ${totalAmount} masuk ${targetAccount.accountName}`,
  });

  return {
    ok: true,
    data: payment,
    state: {
      ...state,
      invoices: nextInvoices,
      financialAccounts: nextAccounts,
      payments: [payment, ...state.payments],
      journalEntries: [journal, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function submitOnlinePayment(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    studentId: string;
    invoiceAllocations: { invoiceId: string; amount: number }[];
    paymentMethod: Extract<PaymentMethodType, 'bank_transfer' | 'qris' | 'virtual_account'>;
    referenceNumber: string;
    evidenceNote: string;
    idempotencyKey: string;
    isGatewayCallbackVerified?: boolean;
  }
): EngineResult<Payment> {
  const student = state.students.find((s) => s.id === input.studentId);
  if (!student) return { ok: false, error: 'Siswa tidak ditemukan.' };
  if (!canAccessStudent(state, ctx, student)) {
    return { ok: false, error: 'Akses ditolak: siswa tidak terhubung dengan akun Anda.' };
  }

  const idemKey = input.idempotencyKey.trim();
  if (!idemKey) return { ok: false, error: 'Idempotency key transaksi wajib disertakan.' };

  // TC-08: Prevent duplicate payment when gateway callback or user submission repeats
  const existingDup = state.payments.find((p) => p.idempotencyKey === idemKey);
  if (existingDup) {
    return {
      ok: false,
      error: `Pembayaran dengan referensi idempotensi "${idemKey}" sudah tercatat (${existingDup.paymentNumber}); tidak dibukukan dua kali.`,
    };
  }

  let totalAmount = 0;
  for (const alloc of input.invoiceAllocations) {
    const amt = toIntRupiah(alloc.amount);
    if (amt <= 0) return { ok: false, error: 'Nominal pembayaran harus lebih dari Rp 0.' };
    const inv = state.invoices.find((i) => i.id === alloc.invoiceId && i.studentId === student.id);
    if (!inv) return { ok: false, error: 'Tagihan tidak ditemukan untuk siswa tersebut.' };
    if (amt > inv.outstandingAmount) {
      return { ok: false, error: `Nominal melebihi sisa tagihan ${inv.invoiceNumber}.` };
    }
    totalAmount += amt;
  }

  const bankAccount =
    state.financialAccounts.find((a) => a.accountType === 'bank_central') ?? state.financialAccounts[0];

  const isAutoPosted = Boolean(input.isGatewayCallbackVerified);
  const paymentId = generateId('pay');
  const payment: Payment = {
    id: paymentId,
    foundationId: state.foundation.id,
    paymentNumber: generateDocNumber('PAY', state.payments.length + 1),
    idempotencyKey: idemKey,
    studentId: student.id,
    unitId: student.unitId,
    classId: student.classId,
    payerParentId: ctx.parentId,
    financialAccountId: bankAccount.id,
    paymentMethod: input.paymentMethod,
    amount: totalAmount,
    paymentDate: new Date().toISOString(),
    verificationStatus: isAutoPosted ? 'posted' : 'pending',
    receivedBy: ctx.displayName,
    verifiedBy: isAutoPosted ? 'Callback Payment Gateway Terverifikasi' : undefined,
    referenceNumber: input.referenceNumber.trim() || undefined,
    evidenceNote: input.evidenceNote.trim() || 'Unggahan bukti transfer portal orang tua',
    allocations: input.invoiceAllocations.map((a) => ({
      id: generateId('pa'),
      paymentId,
      invoiceId: a.invoiceId,
      allocatedAmount: toIntRupiah(a.amount),
    })),
  };

  let nextInvoices = state.invoices;
  let nextAccounts = state.financialAccounts;
  let nextJournals = state.journalEntries;

  if (isAutoPosted) {
    nextInvoices = state.invoices.map((inv) => {
      const match = payment.allocations.find((a) => a.invoiceId === inv.id);
      if (!match) return inv;
      return recalculateInvoice({ ...inv, paidAmount: inv.paidAmount + match.allocatedAmount });
    });
    nextAccounts = state.financialAccounts.map((acc) =>
      acc.id === bankAccount.id ? { ...acc, balance: acc.balance + totalAmount } : acc
    );
    nextJournals = [
      {
        id: generateId('jrn'),
        foundationId: state.foundation.id,
        entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
        entryDate: payment.paymentDate.slice(0, 10),
        unitId: student.unitId,
        sourceType: 'payment',
        sourceId: payment.id,
        description: `Pembayaran gateway ${payment.paymentNumber} a.n. ${student.fullName}`,
        lines: [
          { id: generateId('jl'), accountCode: bankAccount.accountCode, accountName: bankAccount.accountName, debit: totalAmount, credit: 0 },
          { id: generateId('jl'), accountCode: '1201', accountName: 'Piutang Tagihan Siswa', debit: 0, credit: totalAmount },
        ],
      },
      ...state.journalEntries,
    ];
  }

  const notif: NotificationItem = {
    id: generateId('not'),
    foundationId: state.foundation.id,
    targetRole: 'bendahara_yayasan',
    title: isAutoPosted ? 'Pembayaran Gateway Berhasil' : 'Bukti Transfer Baru Menunggu Verifikasi',
    message: `${payment.paymentNumber} sebesar Rp ${totalAmount} untuk ${student.fullName}.`,
    channel: 'dashboard',
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  const audit = appendAudit(state, ctx, {
    action: isAutoPosted ? 'GATEWAY_PAYMENT_POSTED' : 'UPLOAD_PAYMENT_EVIDENCE',
    entityType: 'payment',
    entityId: payment.id,
    unitId: student.unitId,
    afterSummary: `${payment.paymentNumber} (${payment.verificationStatus}) Rp ${totalAmount}`,
  });

  return {
    ok: true,
    data: payment,
    state: {
      ...state,
      invoices: nextInvoices,
      financialAccounts: nextAccounts,
      payments: [payment, ...state.payments],
      journalEntries: nextJournals,
      notifications: [notif, ...state.notifications],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function verifyOnlinePayment(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { paymentId: string; decision: 'approve' | 'reject'; rejectionReason?: string }
): EngineResult<Payment> {
  if (ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Bendahara Yayasan yang berwenang memverifikasi pembayaran online.' };
  }
  const payment = state.payments.find((p) => p.id === input.paymentId);
  if (!payment) return { ok: false, error: 'Transaksi pembayaran tidak ditemukan.' };
  if (payment.verificationStatus !== 'pending') {
    return { ok: false, error: 'Transaksi ini sudah diproses dan tidak berstatus menunggu verifikasi.' };
  }
  if (input.decision === 'reject' && !input.rejectionReason?.trim()) {
    return { ok: false, error: 'Alasan penolakan wajib diisi.' };
  }

  const student = state.students.find((s) => s.id === payment.studentId);

  if (input.decision === 'reject') {
    const updated: Payment = {
      ...payment,
      verificationStatus: 'rejected',
      verifiedBy: ctx.displayName,
      rejectionReason: input.rejectionReason?.trim(),
    };
    const notif: NotificationItem = {
      id: generateId('not'),
      foundationId: state.foundation.id,
      targetRole: 'orang_tua',
      targetParentId: payment.payerParentId,
      title: 'Bukti Transfer Ditolak',
      message: `${payment.paymentNumber} ditolak: ${updated.rejectionReason}`,
      channel: 'whatsapp_queued',
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    const audit = appendAudit(state, ctx, {
      action: 'REJECT_ONLINE_PAYMENT',
      entityType: 'payment',
      entityId: payment.id,
      unitId: payment.unitId,
      beforeSummary: 'pending',
      afterSummary: 'rejected',
      reason: updated.rejectionReason,
    });
    return {
      ok: true,
      data: updated,
      state: {
        ...state,
        payments: state.payments.map((p) => (p.id === payment.id ? updated : p)),
        notifications: [notif, ...state.notifications],
        auditLogs: [audit, ...state.auditLogs],
      },
    };
  }

  // Approve -> validate outstanding amounts first
  for (const alloc of payment.allocations) {
    const inv = state.invoices.find((i) => i.id === alloc.invoiceId);
    if (!inv || alloc.allocatedAmount > inv.outstandingAmount) {
      return {
        ok: false,
        error: `Alokasi pada ${inv?.invoiceNumber ?? alloc.invoiceId} melebihi sisa tagihan saat ini.`,
      };
    }
  }

  const updatedPayment: Payment = {
    ...payment,
    verificationStatus: 'posted',
    verifiedBy: ctx.displayName,
  };

  const nextInvoices = state.invoices.map((inv) => {
    const alloc = payment.allocations.find((a) => a.invoiceId === inv.id);
    if (!alloc) return inv;
    return recalculateInvoice({ ...inv, paidAmount: inv.paidAmount + alloc.allocatedAmount });
  });

  const nextAccounts = state.financialAccounts.map((acc) =>
    acc.id === payment.financialAccountId ? { ...acc, balance: acc.balance + payment.amount } : acc
  );

  const bankAcc = state.financialAccounts.find((a) => a.id === payment.financialAccountId);
  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: new Date().toISOString().slice(0, 10),
    unitId: payment.unitId,
    sourceType: 'payment',
    sourceId: payment.id,
    description: `Verifikasi transfer ${payment.paymentNumber} a.n. ${student?.fullName ?? payment.studentId}`,
    lines: [
      { id: generateId('jl'), accountCode: bankAcc?.accountCode ?? '1102', accountName: bankAcc?.accountName ?? 'Bank Yayasan', debit: payment.amount, credit: 0 },
      { id: generateId('jl'), accountCode: '1201', accountName: 'Piutang Tagihan Siswa', debit: 0, credit: payment.amount },
    ],
  };

  const notif: NotificationItem = {
    id: generateId('not'),
    foundationId: state.foundation.id,
    targetRole: 'orang_tua',
    targetParentId: payment.payerParentId,
    title: 'Pembayaran Terverifikasi',
    message: `${payment.paymentNumber} sebesar Rp ${payment.amount} telah dibukukan dan kuitansi tersedia.`,
    channel: 'whatsapp_queued',
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  const audit = appendAudit(state, ctx, {
    action: 'APPROVE_ONLINE_PAYMENT',
    entityType: 'payment',
    entityId: payment.id,
    unitId: payment.unitId,
    beforeSummary: 'pending',
    afterSummary: 'posted',
  });

  return {
    ok: true,
    data: updatedPayment,
    state: {
      ...state,
      invoices: nextInvoices,
      financialAccounts: nextAccounts,
      payments: state.payments.map((p) => (p.id === payment.id ? updatedPayment : p)),
      journalEntries: [journal, ...state.journalEntries],
      notifications: [notif, ...state.notifications],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function reversePostedPayment(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { paymentId: string; reason: string }
): EngineResult<Payment> {
  // SRS 3.2: Administrator cannot bypass financial controls to alter posted transactions
  if (ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Bendahara Yayasan yang berwenang melakukan reversal transaksi posted.' };
  }
  const reason = input.reason.trim();
  if (!reason) {
    return { ok: false, error: 'Alasan reversal wajib diisi untuk jejak audit.' };
  }
  const original = state.payments.find((p) => p.id === input.paymentId);
  if (!original) return { ok: false, error: 'Transaksi asal tidak ditemukan.' };
  if (original.verificationStatus !== 'posted') {
    return { ok: false, error: 'Hanya transaksi berstatus posted yang dapat dilakukan reversal.' };
  }
  if (original.remittanceId) {
    return { ok: false, error: 'Transaksi yang sudah masuk daftar setoran kas unit tidak dapat direversal langsung.' };
  }

  // Original record stays intact, marked reversed; create a reversing payment reference (TC-15)
  const markedOriginal: Payment = {
    ...original,
    verificationStatus: 'reversed',
    reversalReason: reason,
  };

  const reversalEntry: Payment = {
    id: generateId('pay-rev'),
    foundationId: state.foundation.id,
    paymentNumber: `REV-${original.paymentNumber}`,
    idempotencyKey: `rev-${original.id}`,
    studentId: original.studentId,
    unitId: original.unitId,
    classId: original.classId,
    financialAccountId: original.financialAccountId,
    paymentMethod: original.paymentMethod,
    amount: -original.amount,
    paymentDate: new Date().toISOString(),
    verificationStatus: 'posted',
    receivedBy: ctx.displayName,
    reversalOfId: original.id,
    reversalReason: reason,
    allocations: original.allocations.map((a) => ({
      id: generateId('pa'),
      paymentId: `rev-${original.id}`,
      invoiceId: a.invoiceId,
      allocatedAmount: -a.allocatedAmount,
    })),
  };

  const nextInvoices = state.invoices.map((inv) => {
    const alloc = original.allocations.find((a) => a.invoiceId === inv.id);
    if (!alloc) return inv;
    return recalculateInvoice({
      ...inv,
      paidAmount: Math.max(0, inv.paidAmount - alloc.allocatedAmount),
    });
  });

  const nextAccounts = state.financialAccounts.map((acc) =>
    acc.id === original.financialAccountId ? { ...acc, balance: acc.balance - original.amount } : acc
  );

  const acc = state.financialAccounts.find((a) => a.id === original.financialAccountId);
  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: new Date().toISOString().slice(0, 10),
    unitId: original.unitId,
    sourceType: 'reversal',
    sourceId: reversalEntry.id,
    description: `Reversal ${original.paymentNumber}: ${reason}`,
    lines: [
      { id: generateId('jl'), accountCode: '1201', accountName: 'Piutang Tagihan Siswa', debit: original.amount, credit: 0 },
      { id: generateId('jl'), accountCode: acc?.accountCode ?? '1101', accountName: acc?.accountName ?? 'Kas/Bank', debit: 0, credit: original.amount },
    ],
  };

  const audit = appendAudit(state, ctx, {
    action: 'REVERSE_POSTED_PAYMENT',
    entityType: 'payment',
    entityId: original.id,
    unitId: original.unitId,
    beforeSummary: `posted Rp ${original.amount}`,
    afterSummary: `reversed (${reversalEntry.paymentNumber})`,
    reason,
  });

  return {
    ok: true,
    data: reversalEntry,
    state: {
      ...state,
      invoices: nextInvoices,
      financialAccounts: nextAccounts,
      payments: [reversalEntry, ...state.payments.map((p) => (p.id === original.id ? markedOriginal : p))],
      journalEntries: [journal, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

// --- 4. Unit Cash Remittance to Foundation (SRS 5.5 & TC-05) ---

export function createUnitCashRemittance(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { unitId: string; paymentIds: string[]; toAccountId: string; notes?: string }
): EngineResult<UnitCashRemittance> {
  if (ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Hanya Bendahara Unit yang dapat membuat setoran kas loket ke Yayasan.' };
  }
  if (input.unitId !== ctx.unitId) {
    return { ok: false, error: 'Akses ditolak: tidak dapat menyetor kas unit lain.' };
  }
  if (!input.paymentIds.length) {
    return { ok: false, error: 'Pilih minimal satu transaksi tunai loket untuk disetorkan.' };
  }
  const fromAcc = state.financialAccounts.find(
    (a) => a.unitId === input.unitId && a.accountType === 'cash_unit_counter'
  );
  const toAcc = state.financialAccounts.find(
    (a) => a.id === input.toAccountId && (a.accountType === 'cash_central' || a.accountType === 'bank_central')
  );
  if (!fromAcc || !toAcc) {
    return { ok: false, error: 'Akun kas asal atau tujuan pusat tidak valid.' };
  }

  const eligiblePayments = state.payments.filter(
    (p) =>
      input.paymentIds.includes(p.id) &&
      p.unitId === input.unitId &&
      p.paymentMethod === 'cash_counter' &&
      p.verificationStatus === 'posted' &&
      !p.remittanceId &&
      p.amount > 0
  );
  if (eligiblePayments.length !== input.paymentIds.length) {
    return { ok: false, error: 'Sebagian transaksi tidak valid atau sudah disetorkan sebelumnya.' };
  }

  const amount = eligiblePayments.reduce((s, p) => s + p.amount, 0);
  if (amount > fromAcc.balance) {
    return { ok: false, error: 'Nominal setoran melebihi saldo kas loket unit.' };
  }

  const remittance: UnitCashRemittance = {
    id: generateId('rem'),
    foundationId: state.foundation.id,
    remittanceNumber: generateDocNumber('SET', state.remittances.length + 1),
    unitId: input.unitId,
    fromAccountId: fromAcc.id,
    toAccountId: toAcc.id,
    amount,
    paymentIds: eligiblePayments.map((p) => p.id),
    submittedBy: ctx.displayName,
    submittedAt: new Date().toISOString(),
    status: 'pending',
    notes: input.notes?.trim(),
  };

  const nextPayments = state.payments.map((p) =>
    remittance.paymentIds.includes(p.id) ? { ...p, remittanceId: remittance.id } : p
  );

  const notif: NotificationItem = {
    id: generateId('not'),
    foundationId: state.foundation.id,
    targetRole: 'bendahara_yayasan',
    title: 'Setoran Kas Unit Menunggu Rekonsiliasi',
    message: `${remittance.remittanceNumber} sebesar Rp ${amount} dari unit ${input.unitId}.`,
    channel: 'dashboard',
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  const audit = appendAudit(state, ctx, {
    action: 'SUBMIT_UNIT_REMITTANCE',
    entityType: 'unit_cash_remittance',
    entityId: remittance.id,
    unitId: input.unitId,
    afterSummary: `${remittance.remittanceNumber} Rp ${amount} (${remittance.paymentIds.length} transaksi)`,
  });

  return {
    ok: true,
    data: remittance,
    state: {
      ...state,
      payments: nextPayments,
      remittances: [remittance, ...state.remittances],
      notifications: [notif, ...state.notifications],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function verifyUnitCashRemittance(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { remittanceId: string; decision: 'verify' | 'reject'; notes?: string }
): EngineResult<UnitCashRemittance> {
  if (ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Bendahara Yayasan yang dapat memverifikasi setoran kas unit.' };
  }
  const rem = state.remittances.find((r) => r.id === input.remittanceId);
  if (!rem) return { ok: false, error: 'Data setoran tidak ditemukan.' };
  if (rem.status !== 'pending') {
    return { ok: false, error: 'Setoran kas ini sudah diproses.' };
  }

  if (input.decision === 'reject') {
    const updated: UnitCashRemittance = {
      ...rem,
      status: 'rejected',
      verifiedBy: ctx.displayName,
      verifiedAt: new Date().toISOString(),
      notes: input.notes?.trim() || rem.notes,
    };
    const nextPayments = state.payments.map((p) =>
      p.remittanceId === rem.id ? { ...p, remittanceId: undefined } : p
    );
    const audit = appendAudit(state, ctx, {
      action: 'REJECT_UNIT_REMITTANCE',
      entityType: 'unit_cash_remittance',
      entityId: rem.id,
      unitId: rem.unitId,
      beforeSummary: 'pending',
      afterSummary: 'rejected',
      reason: input.notes,
    });
    return {
      ok: true,
      data: updated,
      state: {
        ...state,
        payments: nextPayments,
        remittances: state.remittances.map((r) => (r.id === rem.id ? updated : r)),
        auditLogs: [audit, ...state.auditLogs],
      },
    };
  }

  // Verify transfer between cash accounts — revenue does NOT increase (TC-05!)
  const updated: UnitCashRemittance = {
    ...rem,
    status: 'verified',
    verifiedBy: ctx.displayName,
    verifiedAt: new Date().toISOString(),
    notes: input.notes?.trim() || rem.notes,
  };

  const fromAcc = state.financialAccounts.find((a) => a.id === rem.fromAccountId);
  const toAcc = state.financialAccounts.find((a) => a.id === rem.toAccountId);

  const nextAccounts = state.financialAccounts.map((acc) => {
    if (acc.id === rem.fromAccountId) return { ...acc, balance: Math.max(0, acc.balance - rem.amount) };
    if (acc.id === rem.toAccountId) return { ...acc, balance: acc.balance + rem.amount };
    return acc;
  });

  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: new Date().toISOString().slice(0, 10),
    unitId: rem.unitId,
    sourceType: 'remittance',
    sourceId: rem.id,
    description: `Setoran kas unit ${rem.remittanceNumber} ke ${toAcc?.accountName ?? 'Kas Pusat'}`,
    lines: [
      { id: generateId('jl'), accountCode: toAcc?.accountCode ?? '1101', accountName: toAcc?.accountName ?? 'Kas Pusat', debit: rem.amount, credit: 0 },
      { id: generateId('jl'), accountCode: fromAcc?.accountCode ?? '1111', accountName: fromAcc?.accountName ?? 'Kas Loket Unit', debit: 0, credit: rem.amount },
    ],
  };

  const audit = appendAudit(state, ctx, {
    action: 'VERIFY_UNIT_REMITTANCE',
    entityType: 'unit_cash_remittance',
    entityId: rem.id,
    unitId: rem.unitId,
    beforeSummary: 'pending',
    afterSummary: `verified Rp ${rem.amount} (perpindahan kas)`,
  });

  return {
    ok: true,
    data: updated,
    state: {
      ...state,
      financialAccounts: nextAccounts,
      remittances: state.remittances.map((r) => (r.id === rem.id ? updated : r)),
      journalEntries: [journal, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

// --- 5. Three-Level Sequential Discount Approvals (SRS 5.3, 6.3, TC-10, TC-11) ---

export function submitDiscountApplication(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    studentId: string;
    invoiceId: string;
    discountTypeId: string;
    reason: string;
    supportingDocNote?: string;
  }
): EngineResult<DiscountApplication> {
  if (ctx.role !== 'orang_tua' && ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Pengajuan diskon dilakukan oleh Orang Tua atau Bendahara Unit.' };
  }
  const student = state.students.find((s) => s.id === input.studentId);
  const inv = state.invoices.find((i) => i.id === input.invoiceId && i.studentId === input.studentId);
  const dtype = state.discountTypes.find((d) => d.id === input.discountTypeId && d.isActive);
  if (!student || !inv || !dtype) {
    return { ok: false, error: 'Siswa, tagihan, atau jenis diskon tidak valid.' };
  }
  if (!canAccessStudent(state, ctx, student)) {
    return { ok: false, error: 'Akses ditolak untuk siswa ini.' };
  }
  if (inv.outstandingAmount <= 0 || inv.status === 'paid') {
    return { ok: false, error: 'Diskon tidak dapat mengubah tagihan yang sudah lunas.' };
  }
  if (dtype.applicableUnitIds.length > 0 && !dtype.applicableUnitIds.includes(student.unitId)) {
    return { ok: false, error: `Diskon "${dtype.name}" tidak berlaku untuk unit ini.` };
  }
  if (!input.reason.trim()) {
    return { ok: false, error: 'Alasan pengajuan diskon wajib diisi.' };
  }

  // SRS 6.3: Mutually exclusive check against approved or active applications on same invoice
  if (dtype.mutuallyExclusiveGroup) {
    const conflict = state.discountApplications.find((app) => {
      if (app.invoiceId !== inv.id || app.stage === 'rejected') return false;
      const appType = state.discountTypes.find((dt) => dt.id === app.discountTypeId);
      return appType?.mutuallyExclusiveGroup === dtype.mutuallyExclusiveGroup;
    });
    if (conflict) {
      return {
        ok: false,
        error: `Tagihan ini sudah memiliki pengajuan/diskon aktif dalam grup eksklusif yang sama (${conflict.applicationNumber}).`,
      };
    }
  }

  const rawDiscount =
    dtype.calcType === 'percentage'
      ? Math.round((inv.grossAmount * dtype.value) / 100)
      : toIntRupiah(dtype.value);
  const computedDiscountAmount = Math.min(inv.outstandingAmount, rawDiscount);

  const application: DiscountApplication = {
    id: generateId('da'),
    foundationId: state.foundation.id,
    applicationNumber: generateDocNumber('DSC', state.discountApplications.length + 1),
    studentId: student.id,
    unitId: student.unitId,
    invoiceId: inv.id,
    discountTypeId: dtype.id,
    computedDiscountAmount,
    applicantName: ctx.displayName,
    reason: input.reason.trim(),
    supportingDocNote: input.supportingDocNote?.trim(),
    stage: 'pending_unit_treasurer',
    approvals: [],
    createdAt: new Date().toISOString(),
  };

  const audit = appendAudit(state, ctx, {
    action: 'SUBMIT_DISCOUNT_APPLICATION',
    entityType: 'discount_application',
    entityId: application.id,
    unitId: student.unitId,
    afterSummary: `${application.applicationNumber} (${dtype.name}) Rp ${computedDiscountAmount}`,
  });

  return {
    ok: true,
    data: application,
    state: {
      ...state,
      discountApplications: [application, ...state.discountApplications],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function advanceDiscountApproval(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { applicationId: string; decision: 'approved' | 'rejected'; notes: string }
): EngineResult<DiscountApplication> {
  const app = state.discountApplications.find((a) => a.id === input.applicationId);
  if (!app) return { ok: false, error: 'Pengajuan diskon tidak ditemukan.' };
  if (app.stage === 'approved' || app.stage === 'rejected') {
    return { ok: false, error: 'Pengajuan diskon sudah selesai diproses.' };
  }
  const notes = input.notes.trim();
  if (input.decision === 'rejected' && !notes) {
    return { ok: false, error: 'Setiap penolakan diskon wajib mencantumkan alasan (TC-11).' };
  }

  // Enforce strict 3-level sequential stages — cannot skip stages (TC-10)
  let currentStageKey: 'unit_treasurer' | 'unit_head' | 'foundation_treasurer';
  let nextStageIfApproved: DiscountStage;

  if (app.stage === 'pending_unit_treasurer') {
    if (ctx.role !== 'bendahara_unit' || ctx.unitId !== app.unitId) {
      return { ok: false, error: 'Tahap 1 wajib diperiksa oleh Bendahara Unit terkait (tidak dapat melompati tahap).' };
    }
    currentStageKey = 'unit_treasurer';
    nextStageIfApproved = 'pending_unit_head';
  } else if (app.stage === 'pending_unit_head') {
    if (ctx.role !== 'kepala_unit' || ctx.unitId !== app.unitId) {
      return { ok: false, error: 'Tahap 2 wajib disetujui oleh Kepala Unit terkait.' };
    }
    currentStageKey = 'unit_head';
    nextStageIfApproved = 'pending_foundation_treasurer';
  } else {
    if (ctx.role !== 'bendahara_yayasan') {
      return { ok: false, error: 'Tahap 3 (Persetujuan Akhir) hanya dapat diputuskan oleh Bendahara Yayasan.' };
    }
    currentStageKey = 'foundation_treasurer';
    nextStageIfApproved = 'approved';
  }

  const nextStage: DiscountStage = input.decision === 'rejected' ? 'rejected' : nextStageIfApproved;

  const updatedApp: DiscountApplication = {
    ...app,
    stage: nextStage,
    approvals: [
      ...app.approvals,
      {
        id: generateId('dap'),
        stage: currentStageKey,
        approverName: ctx.displayName,
        decision: input.decision,
        notes: notes || 'Disetujui sesuai ketentuan',
        decidedAt: new Date().toISOString(),
      },
    ],
  };

  let nextInvoices = state.invoices;
  if (nextStage === 'approved') {
    nextInvoices = state.invoices.map((inv) => {
      if (inv.id !== app.invoiceId) return inv;
      const maxAllowedDiscount = Math.max(0, inv.grossAmount - inv.paidAmount);
      const nextDiscount = Math.min(maxAllowedDiscount, inv.discountAmount + app.computedDiscountAmount);
      return recalculateInvoice({
        ...inv,
        discountAmount: nextDiscount,
      });
    });
  }

  const audit = appendAudit(state, ctx, {
    action: input.decision === 'approved' ? `APPROVE_DISCOUNT_${currentStageKey.toUpperCase()}` : 'REJECT_DISCOUNT',
    entityType: 'discount_application',
    entityId: app.id,
    unitId: app.unitId,
    beforeSummary: app.stage,
    afterSummary: nextStage,
    reason: notes || undefined,
  });

  return {
    ok: true,
    data: updatedApp,
    state: {
      ...state,
      invoices: nextInvoices,
      discountApplications: state.discountApplications.map((d) => (d.id === app.id ? updatedApp : d)),
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

// --- 6. Unit-Managed Student Savings & Reconciliation (SRS 4.6, 5.4, 5.6, TC-12..14, TC-19) ---

export function computeSavingsAccountLedgerBalance(state: SikapState, accountId: string): number {
  return state.savingsTransactions
    .filter((tx) => tx.accountId === accountId && tx.status === 'posted')
    .reduce((sum, tx) => {
      if (tx.transactionType === 'deposit') return sum + tx.amount;
      if (tx.transactionType === 'withdrawal') return sum - tx.amount;
      return sum + tx.amount; // signed reversal if any
    }, 0);
}

export function openSavingsAccount(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { studentId: string; accountType: SavingsAccountType }
): EngineResult<SavingsAccount> {
  if (ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Hanya Bendahara Unit yang dapat membuka rekening tabungan siswa.' };
  }
  const student = state.students.find((s) => s.id === input.studentId);
  if (!student || student.unitId !== ctx.unitId) {
    return { ok: false, error: 'Siswa tidak ditemukan pada unit Anda.' };
  }
  const exists = state.savingsAccounts.find(
    (sa) => sa.studentId === student.id && sa.accountType === input.accountType
  );
  if (exists) {
    return { ok: false, error: `Rekening tabungan jenis ${input.accountType} untuk siswa ini sudah ada.` };
  }
  const unit = state.units.find((u) => u.id === student.unitId);
  const account: SavingsAccount = {
    id: generateId('sav'),
    foundationId: state.foundation.id,
    accountNumber: `TAB-${unit?.unitCode ?? 'UNIT'}-${String(state.savingsAccounts.length + 1).padStart(4, '0')}`,
    studentId: student.id,
    unitId: student.unitId,
    classId: student.classId,
    accountType: input.accountType,
    cachedBalance: 0,
    status: 'active',
  };
  return {
    ok: true,
    data: account,
    state: {
      ...state,
      savingsAccounts: [...state.savingsAccounts, account],
    },
  };
}

export function recordSavingsDeposit(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { accountId: string; amount: number; notes: string }
): EngineResult<SavingsTransaction> {
  if (ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Setoran tabungan dicatat oleh Bendahara Unit pengelola rekening.' };
  }
  const account = state.savingsAccounts.find((a) => a.id === input.accountId);
  if (!account || account.unitId !== ctx.unitId) {
    return { ok: false, error: 'Rekening tabungan tidak ditemukan pada unit Anda.' };
  }
  const amount = toIntRupiah(input.amount);
  if (amount <= 0) return { ok: false, error: 'Nominal setoran harus lebih dari Rp 0.' };

  const student = state.students.find((s) => s.id === account.studentId);
  const tx: SavingsTransaction = {
    id: generateId('stx'),
    foundationId: state.foundation.id,
    accountId: account.id,
    studentId: account.studentId,
    unitId: account.unitId,
    transactionNumber: generateDocNumber('STX', state.savingsTransactions.length + 1),
    transactionType: 'deposit',
    amount,
    status: 'posted',
    notes: input.notes.trim() || 'Setoran tabungan siswa',
    createdBy: ctx.displayName,
    createdAt: new Date().toISOString(),
  };

  const nextAccounts = state.savingsAccounts.map((a) =>
    a.id === account.id ? { ...a, cachedBalance: a.cachedBalance + amount } : a
  );
  const nextFunds = state.savingsFundAccounts.map((f) =>
    f.unitId === account.unitId ? { ...f, cashBalance: f.cashBalance + amount } : f
  );

  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: tx.createdAt.slice(0, 10),
    unitId: account.unitId,
    sourceType: 'savings_deposit',
    sourceId: tx.id,
    description: `Setoran tabungan ${tx.transactionNumber} a.n. ${student?.fullName ?? account.studentId}`,
    lines: [
      { id: generateId('jl'), accountCode: '1120', accountName: `Kas Tabungan ${account.unitId}`, debit: amount, credit: 0 },
      { id: generateId('jl'), accountCode: '2101', accountName: 'Kewajiban Tabungan Siswa', debit: 0, credit: amount },
    ],
  };

  const audit = appendAudit(state, ctx, {
    action: 'SAVINGS_DEPOSIT',
    entityType: 'savings_transaction',
    entityId: tx.id,
    unitId: account.unitId,
    afterSummary: `${tx.transactionNumber} +Rp ${amount}`,
  });

  return {
    ok: true,
    data: tx,
    state: {
      ...state,
      savingsAccounts: nextAccounts,
      savingsTransactions: [tx, ...state.savingsTransactions],
      savingsFundAccounts: nextFunds,
      journalEntries: [journal, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function requestSavingsWithdrawal(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: {
    accountId: string;
    requestType: 'withdrawal' | 'pay_invoice';
    targetInvoiceId?: string;
    amount: number;
    reason: string;
  }
): EngineResult<SavingsRequest> {
  if (ctx.role !== 'orang_tua' && ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Permohonan penarikan diajukan oleh Orang Tua atau Bendahara Unit.' };
  }
  const account = state.savingsAccounts.find((a) => a.id === input.accountId);
  if (!account) return { ok: false, error: 'Rekening tabungan tidak ditemukan.' };

  const student = state.students.find((s) => s.id === account.studentId);
  if (!student || !canAccessStudent(state, ctx, student)) {
    return { ok: false, error: 'Akses ditolak untuk rekening siswa ini.' };
  }

  const amount = toIntRupiah(input.amount);
  if (amount <= 0) return { ok: false, error: 'Nominal penarikan harus lebih dari Rp 0.' };

  const ledgerBalance = computeSavingsAccountLedgerBalance(state, account.id);
  if (amount > ledgerBalance) {
    return {
      ok: false,
      error: `Saldo tabungan tidak mencukupi (Saldo ledger: Rp ${ledgerBalance}, diminta: Rp ${amount}).`,
    };
  }

  if (input.requestType === 'pay_invoice') {
    const inv = state.invoices.find((i) => i.id === input.targetInvoiceId && i.studentId === student.id);
    if (!inv) return { ok: false, error: 'Tagihan tujuan pemindahan tabungan tidak valid.' };
    if (amount > inv.outstandingAmount) {
      return { ok: false, error: `Nominal melebihi sisa tagihan ${inv.invoiceNumber}.` };
    }
  }

  const req: SavingsRequest = {
    id: generateId('sreq'),
    foundationId: state.foundation.id,
    requestNumber: generateDocNumber('REQ-TAB', state.savingsRequests.length + 1),
    accountId: account.id,
    studentId: student.id,
    unitId: account.unitId,
    requestType: input.requestType,
    targetInvoiceId: input.targetInvoiceId,
    amount,
    reason: input.reason.trim() || (input.requestType === 'pay_invoice' ? 'Bayar tagihan pendidikan' : 'Penarikan tabungan'),
    requestedBy: ctx.displayName,
    status: 'pending_approval',
    createdAt: new Date().toISOString(),
  };

  const notif: NotificationItem = {
    id: generateId('not'),
    foundationId: state.foundation.id,
    targetRole: 'kepala_unit',
    targetUnitId: account.unitId,
    title: 'Permohonan Penarikan Tabungan Baru',
    message: `${req.requestNumber} sebesar Rp ${amount} a.n. ${student.fullName} menunggu persetujuan Kepala Unit.`,
    channel: 'dashboard',
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  const audit = appendAudit(state, ctx, {
    action: 'REQUEST_SAVINGS_WITHDRAWAL',
    entityType: 'savings_request',
    entityId: req.id,
    unitId: account.unitId,
    afterSummary: `${req.requestNumber} (${req.requestType}) Rp ${amount}`,
  });

  return {
    ok: true,
    data: req,
    state: {
      ...state,
      savingsRequests: [req, ...state.savingsRequests],
      notifications: [notif, ...state.notifications],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function decideSavingsRequest(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { requestId: string; decision: 'approve' | 'reject'; rejectionReason?: string }
): EngineResult<SavingsRequest> {
  if (ctx.role !== 'kepala_unit') {
    return { ok: false, error: 'Persetujuan penarikan tabungan menjadi kewenangan Kepala Unit.' };
  }
  const req = state.savingsRequests.find((r) => r.id === input.requestId);
  if (!req || req.unitId !== ctx.unitId) {
    return { ok: false, error: 'Permohonan tabungan tidak ditemukan pada unit Anda.' };
  }
  if (req.status !== 'pending_approval') {
    return { ok: false, error: 'Permohonan ini sudah diproses.' };
  }
  if (input.decision === 'reject' && !input.rejectionReason?.trim()) {
    return { ok: false, error: 'Alasan penolakan wajib diisi.' };
  }

  const updated: SavingsRequest = {
    ...req,
    status: input.decision === 'approve' ? 'approved' : 'rejected',
    approvedBy: ctx.displayName,
    rejectionReason: input.decision === 'reject' ? input.rejectionReason?.trim() : undefined,
  };

  const audit = appendAudit(state, ctx, {
    action: input.decision === 'approve' ? 'APPROVE_SAVINGS_REQUEST' : 'REJECT_SAVINGS_REQUEST',
    entityType: 'savings_request',
    entityId: req.id,
    unitId: req.unitId,
    beforeSummary: 'pending_approval',
    afterSummary: updated.status,
    reason: updated.rejectionReason,
  });

  return {
    ok: true,
    data: updated,
    state: {
      ...state,
      savingsRequests: state.savingsRequests.map((r) => (r.id === req.id ? updated : r)),
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function disburseSavingsRequest(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { requestId: string }
): EngineResult<SavingsRequest> {
  if (ctx.role !== 'bendahara_unit') {
    return { ok: false, error: 'Pencairan tabungan diproses oleh Bendahara Unit.' };
  }
  const req = state.savingsRequests.find((r) => r.id === input.requestId);
  if (!req || req.unitId !== ctx.unitId) {
    return { ok: false, error: 'Permohonan tabungan tidak ditemukan pada unit Anda.' };
  }
  // TC-14: Cannot disburse unapproved savings request
  if (req.status !== 'approved') {
    return { ok: false, error: 'Dana tidak dapat dicairkan sebelum disetujui Kepala Unit.' };
  }

  const account = state.savingsAccounts.find((a) => a.id === req.accountId);
  if (!account) return { ok: false, error: 'Rekening tabungan tidak ditemukan.' };
  const ledgerBalance = computeSavingsAccountLedgerBalance(state, account.id);
  if (req.amount > ledgerBalance) {
    return { ok: false, error: `Saldo rekening (Rp ${ledgerBalance}) tidak mencukupi saat pencairan.` };
  }

  const student = state.students.find((s) => s.id === req.studentId);
  const withdrawalTx: SavingsTransaction = {
    id: generateId('stx'),
    foundationId: state.foundation.id,
    accountId: account.id,
    studentId: req.studentId,
    unitId: req.unitId,
    transactionNumber: generateDocNumber('STX', state.savingsTransactions.length + 1),
    transactionType: 'withdrawal',
    amount: req.amount,
    status: 'posted',
    notes: req.requestType === 'pay_invoice' ? `Pemindahan ke pembayaran tagihan (${req.requestNumber})` : `Pencairan ${req.requestNumber}`,
    createdBy: ctx.displayName,
    approvedBy: req.approvedBy,
    createdAt: new Date().toISOString(),
  };

  const nextAccounts = state.savingsAccounts.map((a) =>
    a.id === account.id ? { ...a, cachedBalance: a.cachedBalance - req.amount } : a
  );
  const nextFunds = state.savingsFundAccounts.map((f) =>
    f.unitId === account.unitId ? { ...f, cashBalance: Math.max(0, f.cashBalance - req.amount) } : f
  );

  let nextInvoices = state.invoices;
  let nextPayments = state.payments;
  let nextFinancialAccounts = state.financialAccounts;
  const newJournals: JournalEntry[] = [
    {
      id: generateId('jrn'),
      foundationId: state.foundation.id,
      entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
      entryDate: new Date().toISOString().slice(0, 10),
      unitId: req.unitId,
      sourceType: 'savings_withdrawal',
      sourceId: withdrawalTx.id,
      description: `Penarikan tabungan ${withdrawalTx.transactionNumber} a.n. ${student?.fullName ?? req.studentId}`,
      lines: [
        { id: generateId('jl'), accountCode: '2101', accountName: 'Kewajiban Tabungan Siswa', debit: req.amount, credit: 0 },
        { id: generateId('jl'), accountCode: '1120', accountName: `Kas Tabungan ${req.unitId}`, debit: 0, credit: req.amount },
      ],
    },
  ];

  // SRS 5.6: Two-transaction flow when transferring savings to pay education invoice
  if (req.requestType === 'pay_invoice' && req.targetInvoiceId) {
    const inv = state.invoices.find((i) => i.id === req.targetInvoiceId);
    if (!inv || req.amount > inv.outstandingAmount) {
      return { ok: false, error: 'Tagihan tujuan tidak valid atau nominal melebihi sisa tagihan.' };
    }
    const centralAcc =
      state.financialAccounts.find((a) => a.accountType === 'cash_central') ?? state.financialAccounts[0];
    const payId = generateId('pay');
    const eduPayment: Payment = {
      id: payId,
      foundationId: state.foundation.id,
      paymentNumber: generateDocNumber('PAY', state.payments.length + 1),
      idempotencyKey: `sav-pay-${req.id}`,
      studentId: req.studentId,
      unitId: req.unitId,
      classId: student?.classId ?? inv.classId,
      financialAccountId: centralAcc.id,
      paymentMethod: 'savings_transfer',
      amount: req.amount,
      paymentDate: new Date().toISOString(),
      verificationStatus: 'posted',
      receivedBy: ctx.displayName,
      verifiedBy: req.approvedBy,
      referenceNumber: withdrawalTx.transactionNumber,
      allocations: [{ id: generateId('pa'), paymentId: payId, invoiceId: inv.id, allocatedAmount: req.amount }],
    };

    nextInvoices = state.invoices.map((i) =>
      i.id === inv.id ? recalculateInvoice({ ...i, paidAmount: i.paidAmount + req.amount }) : i
    );
    nextPayments = [eduPayment, ...state.payments];
    nextFinancialAccounts = state.financialAccounts.map((a) =>
      a.id === centralAcc.id ? { ...a, balance: a.balance + req.amount } : a
    );
    newJournals.unshift({
      id: generateId('jrn'),
      foundationId: state.foundation.id,
      entryNumber: generateDocNumber('JRN', state.journalEntries.length + 2),
      entryDate: new Date().toISOString().slice(0, 10),
      unitId: req.unitId,
      sourceType: 'payment',
      sourceId: eduPayment.id,
      description: `Pembayaran tagihan ${inv.invoiceNumber} dari pemindahan tabungan (${eduPayment.paymentNumber})`,
      lines: [
        { id: generateId('jl'), accountCode: centralAcc.accountCode, accountName: centralAcc.accountName, debit: req.amount, credit: 0 },
        { id: generateId('jl'), accountCode: '1201', accountName: 'Piutang Tagihan Siswa', debit: 0, credit: req.amount },
      ],
    });
  }

  const updatedReq: SavingsRequest = {
    ...req,
    status: 'disbursed',
    disbursedBy: ctx.displayName,
  };

  const audit = appendAudit(state, ctx, {
    action: 'DISBURSE_SAVINGS_REQUEST',
    entityType: 'savings_request',
    entityId: req.id,
    unitId: req.unitId,
    beforeSummary: 'approved',
    afterSummary: `disbursed Rp ${req.amount} (${req.requestType})`,
  });

  return {
    ok: true,
    data: updatedReq,
    state: {
      ...state,
      invoices: nextInvoices,
      payments: nextPayments,
      financialAccounts: nextFinancialAccounts,
      savingsAccounts: nextAccounts,
      savingsTransactions: [withdrawalTx, ...state.savingsTransactions],
      savingsRequests: state.savingsRequests.map((r) => (r.id === req.id ? updatedReq : r)),
      savingsFundAccounts: nextFunds,
      journalEntries: [...newJournals, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export interface UnitSavingsReconciliationRow {
  unitId: string;
  unitName: string;
  ledgerSum: number;
  cachedBalanceSum: number;
  fundCashBalance: number;
  isMatched: boolean;
}

export function reconcileSavingsPerUnit(state: SikapState): UnitSavingsReconciliationRow[] {
  return state.units.map((u) => {
    const unitAccounts = state.savingsAccounts.filter((a) => a.unitId === u.id);
    const ledgerSum = unitAccounts.reduce((s, a) => s + computeSavingsAccountLedgerBalance(state, a.id), 0);
    const cachedBalanceSum = unitAccounts.reduce((s, a) => s + a.cachedBalance, 0);
    const fund = state.savingsFundAccounts.find((f) => f.unitId === u.id);
    const fundCashBalance = fund?.cashBalance ?? 0;
    return {
      unitId: u.id,
      unitName: u.unitName,
      ledgerSum,
      cachedBalanceSum,
      fundCashBalance,
      isMatched: ledgerSum === cachedBalanceSum && ledgerSum === fundCashBalance,
    };
  });
}

// --- 7. Expenses, Reminders & Backup/Restore (SRS 4.7, 4.8, 11.3, TC-20) ---

export function createAndApproveExpense(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { financialAccountId: string; categoryName: string; description: string; amount: number; proofNote: string }
): EngineResult<Expense> {
  if (ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Hanya Bendahara Yayasan yang dapat membukukan pengeluaran kas/bank pusat.' };
  }
  const amount = toIntRupiah(input.amount);
  if (amount <= 0 || !input.description.trim()) {
    return { ok: false, error: 'Deskripsi dan nominal pengeluaran wajib diisi dengan benar.' };
  }
  const acc = state.financialAccounts.find((a) => a.id === input.financialAccountId);
  if (!acc) return { ok: false, error: 'Akun kas/bank sumber tidak ditemukan.' };
  if (amount > acc.balance) {
    return { ok: false, error: `Saldo ${acc.accountName} (Rp ${acc.balance}) tidak mencukupi.` };
  }

  const expense: Expense = {
    id: generateId('exp'),
    foundationId: state.foundation.id,
    expenseNumber: generateDocNumber('EXP', state.expenses.length + 1),
    unitId: acc.unitId,
    financialAccountId: acc.id,
    categoryName: input.categoryName.trim() || 'Operasional Umum',
    description: input.description.trim(),
    amount,
    expenseDate: new Date().toISOString().slice(0, 10),
    requestedBy: ctx.displayName,
    approvedBy: ctx.displayName,
    status: 'approved',
    proofNote: input.proofNote.trim() || '-',
  };

  const nextAccounts = state.financialAccounts.map((a) =>
    a.id === acc.id ? { ...a, balance: a.balance - amount } : a
  );

  const journal: JournalEntry = {
    id: generateId('jrn'),
    foundationId: state.foundation.id,
    entryNumber: generateDocNumber('JRN', state.journalEntries.length + 1),
    entryDate: expense.expenseDate,
    unitId: acc.unitId,
    sourceType: 'expense',
    sourceId: expense.id,
    description: `Pengeluaran ${expense.expenseNumber}: ${expense.description}`,
    lines: [
      { id: generateId('jl'), accountCode: '5101', accountName: `Beban ${expense.categoryName}`, debit: amount, credit: 0 },
      { id: generateId('jl'), accountCode: acc.accountCode, accountName: acc.accountName, debit: 0, credit: amount },
    ],
  };

  const audit = appendAudit(state, ctx, {
    action: 'RECORD_EXPENSE',
    entityType: 'expense',
    entityId: expense.id,
    afterSummary: `${expense.expenseNumber} Rp ${amount} (${acc.accountName})`,
  });

  return {
    ok: true,
    data: expense,
    state: {
      ...state,
      financialAccounts: nextAccounts,
      expenses: [expense, ...state.expenses],
      journalEntries: [journal, ...state.journalEntries],
      auditLogs: [audit, ...state.auditLogs],
    },
  };
}

export function sendClassPaymentReminder(
  state: SikapState,
  ctx: RoleAssignmentContext,
  input: { studentId: string; invoiceId: string; channel: 'dashboard' | 'whatsapp_queued' | 'email_queued' }
): EngineResult<NotificationItem> {
  if (ctx.role !== 'wali_kelas' && ctx.role !== 'bendahara_unit' && ctx.role !== 'bendahara_yayasan') {
    return { ok: false, error: 'Anda tidak memiliki hak untuk mengirim pengingat pembayaran.' };
  }
  const student = state.students.find((s) => s.id === input.studentId);
  const inv = state.invoices.find((i) => i.id === input.invoiceId && i.studentId === input.studentId);
  if (!student || !inv) return { ok: false, error: 'Siswa atau tagihan tidak ditemukan.' };
  if (!canAccessStudent(state, ctx, student)) {
    return { ok: false, error: 'Akses ditolak: siswa bukan bagian dari kelas/unit Anda.' };
  }
  const guardian = state.studentGuardians.find((sg) => sg.studentId === student.id);
  const notif: NotificationItem = {
    id: generateId('not'),
    foundationId: state.foundation.id,
    targetRole: 'orang_tua',
    targetParentId: guardian?.parentId,
    title: `Pengingat Tagihan ${inv.invoiceNumber}`,
    message: `Yth. Wali dari ${student.fullName}, tagihan ${inv.periodLabel} memiliki sisa Rp ${inv.outstandingAmount}. Dikirim oleh ${ctx.displayName}.`,
    channel: input.channel,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  return {
    ok: true,
    data: notif,
    state: {
      ...state,
      notifications: [notif, ...state.notifications],
    },
  };
}

export function validateAndRestoreBackup(jsonText: string): EngineResult<SikapState> {
  try {
    const parsed = JSON.parse(jsonText) as Partial<SikapState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.foundation ||
      !Array.isArray(parsed.units) ||
      !Array.isArray(parsed.students) ||
      !Array.isArray(parsed.invoices) ||
      !Array.isArray(parsed.payments) ||
      !Array.isArray(parsed.savingsAccounts)
    ) {
      return { ok: false, error: 'Format file backup JSON SIKAP tidak valid atau korup.' };
    }
    return { ok: true, state: parsed as SikapState, data: parsed as SikapState };
  } catch {
    return { ok: false, error: 'Gagal membaca file backup JSON.' };
  }
}

// --- 8. Consolidated Dashboard Summary ---

export interface DashboardSummary {
  totalGrossInvoiced: number;
  totalDiscountApproved: number;
  totalNetInvoiced: number;
  totalCollectedEducation: number;
  totalOutstanding: number;
  collectionRatePercent: number;
  pendingVerificationCount: number;
  pendingDiscountCount: number;
  pendingRemittanceCount: number;
  pendingSavingsRequestCount: number;
  centralCashAndBankBalance: number;
  unitCounterCashBalance: number;
  totalSavingsLiability: number;
  unitBreakdown: {
    unitId: string;
    unitCode: string;
    unitName: string;
    netInvoiced: number;
    collected: number;
    outstanding: number;
    savingsLiability: number;
    counterCash: number;
  }[];
}

export function computeDashboardSummary(state: SikapState, ctx: RoleAssignmentContext): DashboardSummary {
  const scopedInvoices = getScopedInvoices(state, ctx).filter((i) => i.status !== 'cancelled');
  const scopedUnits = getScopedUnits(state, ctx);
  const scopedPayments = getScopedPayments(state, ctx);
  const scopedSavings = getScopedSavingsAccounts(state, ctx);
  const scopedDiscounts = getScopedDiscountApplications(state, ctx);
  const scopedSavingsReqs = getScopedSavingsRequests(state, ctx);

  const totalGrossInvoiced = scopedInvoices.reduce((s, i) => s + i.grossAmount, 0);
  const totalDiscountApproved = scopedInvoices.reduce((s, i) => s + i.discountAmount, 0);
  const totalNetInvoiced = scopedInvoices.reduce((s, i) => s + i.netAmount, 0);
  const totalCollectedEducation = scopedInvoices.reduce((s, i) => s + i.paidAmount, 0);
  const totalOutstanding = scopedInvoices.reduce((s, i) => s + i.outstandingAmount, 0);
  const collectionRatePercent =
    totalNetInvoiced > 0 ? Math.round((totalCollectedEducation / totalNetInvoiced) * 100) : 0;

  const pendingVerificationCount = scopedPayments.filter((p) => p.verificationStatus === 'pending').length;
  const pendingDiscountCount = scopedDiscounts.filter(
    (d) => d.stage !== 'approved' && d.stage !== 'rejected'
  ).length;
  const pendingRemittanceCount = state.remittances.filter(
    (r) =>
      r.status === 'pending' &&
      (ctx.role === 'bendahara_yayasan' || ctx.role === 'administrator' || r.unitId === ctx.unitId)
  ).length;
  const pendingSavingsRequestCount = scopedSavingsReqs.filter(
    (r) => r.status === 'pending_approval' || r.status === 'approved'
  ).length;

  const centralCashAndBankBalance =
    ctx.role === 'bendahara_yayasan' || ctx.role === 'administrator'
      ? state.financialAccounts
          .filter((a) => a.accountType === 'cash_central' || a.accountType === 'bank_central')
          .reduce((s, a) => s + a.balance, 0)
      : 0;

  const unitCounterCashBalance = state.financialAccounts
    .filter(
      (a) =>
        a.accountType === 'cash_unit_counter' &&
        (ctx.role === 'bendahara_yayasan' || ctx.role === 'administrator' || a.unitId === ctx.unitId)
    )
    .reduce((s, a) => s + a.balance, 0);

  const totalSavingsLiability = scopedSavings.reduce(
    (s, sa) => s + computeSavingsAccountLedgerBalance(state, sa.id),
    0
  );

  const unitBreakdown = scopedUnits.map((u) => {
    const uInv = scopedInvoices.filter((i) => i.unitId === u.id);
    const uSav = scopedSavings.filter((sa) => sa.unitId === u.id);
    const uCounter = state.financialAccounts.find(
      (a) => a.unitId === u.id && a.accountType === 'cash_unit_counter'
    );
    return {
      unitId: u.id,
      unitCode: u.unitCode,
      unitName: u.unitName,
      netInvoiced: uInv.reduce((s, i) => s + i.netAmount, 0),
      collected: uInv.reduce((s, i) => s + i.paidAmount, 0),
      outstanding: uInv.reduce((s, i) => s + i.outstandingAmount, 0),
      savingsLiability: uSav.reduce((s, sa) => s + computeSavingsAccountLedgerBalance(state, sa.id), 0),
      counterCash: uCounter?.balance ?? 0,
    };
  });

  return {
    totalGrossInvoiced,
    totalDiscountApproved,
    totalNetInvoiced,
    totalCollectedEducation,
    totalOutstanding,
    collectionRatePercent,
    pendingVerificationCount,
    pendingDiscountCount,
    pendingRemittanceCount,
    pendingSavingsRequestCount,
    centralCashAndBankBalance,
    unitCounterCashBalance,
    totalSavingsLiability,
    unitBreakdown,
  };
}
