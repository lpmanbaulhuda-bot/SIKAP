export type RoleKey =
  | 'administrator'
  | 'bendahara_yayasan'
  | 'kepala_unit'
  | 'bendahara_unit'
  | 'wali_kelas'
  | 'orang_tua';

export type ModuleKey =
  | 'dashboard'
  | 'master_yayasan'
  | 'master_siswa'
  | 'tarif_tagihan'
  | 'pembayaran'
  | 'verifikasi_online'
  | 'diskon'
  | 'tabungan'
  | 'kas_setoran'
  | 'pengeluaran_jurnal'
  | 'laporan'
  | 'audit_pengaturan';

export interface RoleAssignmentContext {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  role: RoleKey;
  unitId?: string;
  classId?: string;
  parentId?: string;
}

export interface Foundation {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  chairmanName: string;
}

export interface EducationUnit {
  id: string;
  foundationId: string;
  unitCode: string;
  unitName: string;
  address: string;
  phone: string;
  principalName: string;
  status: 'active' | 'inactive';
}

export interface AcademicYear {
  id: string;
  foundationId: string;
  yearName: string;
  isActive: boolean;
}

export interface EducationLevel {
  id: string;
  unitId: string;
  levelName: string;
}

export interface SchoolClass {
  id: string;
  unitId: string;
  levelId: string;
  className: string;
  homeroomTeacherName: string;
  homeroomTeacherUserId?: string;
}

export interface ParentGuardian {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
}

export interface Student {
  id: string;
  foundationId: string;
  nis: string;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  birthDate: string;
  address: string;
  entryDate: string;
  unitId: string;
  levelId: string;
  classId: string;
  academicYearId: string;
  status: 'active' | 'transferred' | 'graduated' | 'inactive';
}

export interface StudentGuardian {
  id: string;
  studentId: string;
  parentId: string;
  relationship: 'Ayah' | 'Ibu' | 'Wali';
  isPrimary: boolean;
}

export interface FeeCategory {
  id: string;
  categoryName: string;
}

export interface FeeComponent {
  id: string;
  unitId: string;
  categoryId: string;
  componentName: string;
  isMandatory: boolean;
}

export type BillingPeriod = 'monthly' | 'semesterly' | 'yearly' | 'one_time' | 'incidental';

export interface FeeTariff {
  id: string;
  unitId: string;
  levelId: string;
  classId?: string;
  componentId: string;
  academicYearId: string;
  amount: number; // integer Rupiah
  billingPeriod: BillingPeriod;
  dueDay: number;
  effectiveFrom: string;
  effectiveUntil: string;
  isActive: boolean;
  notes?: string;
}

export type InvoiceStatus = 'draft' | 'issued' | 'partial' | 'paid' | 'overdue' | 'cancelled';

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  tariffId: string;
  componentName: string;
  amount: number; // integer Rupiah
}

export interface Invoice {
  id: string;
  foundationId: string;
  invoiceNumber: string;
  studentId: string;
  unitId: string;
  classId: string;
  academicYearId: string;
  periodLabel: string;
  invoiceDate: string;
  dueDate: string;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: InvoiceStatus;
  items: InvoiceItem[];
}

export type PaymentMethodType = 'cash_counter' | 'bank_transfer' | 'qris' | 'virtual_account' | 'savings_transfer';

export type PaymentVerificationStatus = 'pending' | 'posted' | 'rejected' | 'reversed';

export interface FinancialAccount {
  id: string;
  foundationId: string;
  unitId?: string; // undefined = central account
  accountCode: string;
  accountName: string;
  accountType: 'cash_central' | 'bank_central' | 'cash_unit_counter';
  balance: number; // integer Rupiah
}

export interface PaymentAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  allocatedAmount: number;
}

export interface Payment {
  id: string;
  foundationId: string;
  paymentNumber: string;
  idempotencyKey: string;
  studentId: string;
  unitId: string;
  classId: string;
  payerParentId?: string;
  collectionUnitId?: string;
  financialAccountId: string;
  paymentMethod: PaymentMethodType;
  amount: number;
  paymentDate: string;
  verificationStatus: PaymentVerificationStatus;
  receivedBy: string;
  verifiedBy?: string;
  rejectionReason?: string;
  referenceNumber?: string;
  evidenceNote?: string;
  reversalOfId?: string;
  reversalReason?: string;
  remittanceId?: string;
  allocations: PaymentAllocation[];
}

export interface UnitCashRemittance {
  id: string;
  foundationId: string;
  remittanceNumber: string;
  unitId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  paymentIds: string[];
  submittedBy: string;
  submittedAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
  status: 'pending' | 'verified' | 'rejected';
  notes?: string;
}

export interface DiscountType {
  id: string;
  code: string;
  name: string;
  category: 'keluarga' | 'waktu_pembayaran' | 'kondisi_ekonomi' | 'kebijakan_lembaga' | 'penyesuaian';
  calcType: 'percentage' | 'fixed';
  value: number; // percentage (0-100) or integer Rupiah
  mutuallyExclusiveGroup?: string;
  applicableUnitIds: string[]; // empty = all units
  isActive: boolean;
}

export type DiscountStage =
  | 'pending_unit_treasurer'
  | 'pending_unit_head'
  | 'pending_foundation_treasurer'
  | 'approved'
  | 'rejected';

export interface DiscountApprovalStep {
  id: string;
  stage: 'unit_treasurer' | 'unit_head' | 'foundation_treasurer';
  approverName: string;
  decision: 'approved' | 'rejected';
  notes: string;
  decidedAt: string;
}

export interface DiscountApplication {
  id: string;
  foundationId: string;
  applicationNumber: string;
  studentId: string;
  unitId: string;
  invoiceId: string;
  discountTypeId: string;
  computedDiscountAmount: number;
  applicantName: string;
  reason: string;
  supportingDocNote?: string;
  stage: DiscountStage;
  approvals: DiscountApprovalStep[];
  createdAt: string;
}

export type SavingsAccountType = 'sukarela' | 'rutin' | 'wajib' | 'kegiatan' | 'wisata' | 'qurban';

export interface SavingsAccount {
  id: string;
  foundationId: string;
  accountNumber: string;
  studentId: string;
  unitId: string;
  classId: string;
  accountType: SavingsAccountType;
  cachedBalance: number;
  status: 'active' | 'frozen';
}

export interface SavingsTransaction {
  id: string;
  foundationId: string;
  accountId: string;
  studentId: string;
  unitId: string;
  transactionNumber: string;
  transactionType: 'deposit' | 'withdrawal' | 'reversal';
  amount: number;
  status: 'pending' | 'posted' | 'rejected' | 'reversed';
  notes: string;
  createdBy: string;
  approvedBy?: string;
  reversalOfId?: string;
  createdAt: string;
}

export interface SavingsRequest {
  id: string;
  foundationId: string;
  requestNumber: string;
  accountId: string;
  studentId: string;
  unitId: string;
  requestType: 'withdrawal' | 'pay_invoice';
  targetInvoiceId?: string;
  amount: number;
  reason: string;
  requestedBy: string;
  status: 'pending_approval' | 'approved' | 'rejected' | 'disbursed';
  approvedBy?: string;
  rejectionReason?: string;
  disbursedBy?: string;
  createdAt: string;
}

export interface SavingsFundAccount {
  id: string;
  foundationId: string;
  unitId: string;
  accountName: string;
  cashBalance: number;
}

export interface JournalLine {
  id: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  foundationId: string;
  entryNumber: string;
  entryDate: string;
  unitId?: string;
  sourceType: 'payment' | 'remittance' | 'savings_deposit' | 'savings_withdrawal' | 'expense' | 'reversal';
  sourceId: string;
  description: string;
  lines: JournalLine[];
}

export interface Expense {
  id: string;
  foundationId: string;
  expenseNumber: string;
  unitId?: string;
  financialAccountId: string;
  categoryName: string;
  description: string;
  amount: number;
  expenseDate: string;
  requestedBy: string;
  approvedBy?: string;
  status: 'pending' | 'approved' | 'rejected';
  proofNote?: string;
}

export interface NotificationItem {
  id: string;
  foundationId: string;
  targetRole?: RoleKey;
  targetUnitId?: string;
  targetParentId?: string;
  title: string;
  message: string;
  channel: 'dashboard' | 'whatsapp_queued' | 'email_queued';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  foundationId: string;
  actorName: string;
  actorRole: RoleKey;
  action: string;
  entityType: string;
  entityId: string;
  unitId?: string;
  beforeSummary?: string;
  afterSummary?: string;
  reason?: string;
  correlationId: string;
  timestamp: string;
}

export interface SikapState {
  version: number;
  foundation: Foundation;
  units: EducationUnit[];
  academicYears: AcademicYear[];
  levels: EducationLevel[];
  classes: SchoolClass[];
  parents: ParentGuardian[];
  students: Student[];
  studentGuardians: StudentGuardian[];
  feeCategories: FeeCategory[];
  feeComponents: FeeComponent[];
  feeTariffs: FeeTariff[];
  invoices: Invoice[];
  financialAccounts: FinancialAccount[];
  payments: Payment[];
  remittances: UnitCashRemittance[];
  discountTypes: DiscountType[];
  discountApplications: DiscountApplication[];
  savingsAccounts: SavingsAccount[];
  savingsTransactions: SavingsTransaction[];
  savingsRequests: SavingsRequest[];
  savingsFundAccounts: SavingsFundAccount[];
  journalEntries: JournalEntry[];
  expenses: Expense[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
}
