import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState, DEMO_ROLE_CONTEXTS } from './seedData';
import {
  advanceDiscountApproval,
  computeDashboardSummary,
  createEducationUnit,
  createUnitCashRemittance,
  decideSavingsRequest,
  disburseSavingsRequest,
  getScopedInvoices,
  getScopedStudents,
  reconcileSavingsPerUnit,
  recordCashPaymentAtCounter,
  recordSavingsDeposit,
  requestSavingsWithdrawal,
  reversePostedPayment,
  submitDiscountApplication,
  submitOnlinePayment,
  validateAndRestoreBackup,
  verifyOnlinePayment,
  verifyUnitCashRemittance,
} from './sikapEngine';

const adminCtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'administrator')!;
const bendaharaYayasanCtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'bendahara_yayasan')!;
const kepalaMiCtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'kepala_unit')!;
const bendaharaMiCtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'bendahara_unit')!;
const waliKelas4ACtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'wali_kelas')!;
const orangTuaFauziCtx = DEMO_ROLE_CONTEXTS.find((c) => c.role === 'orang_tua')!;

test('TC-01: Administrator membuat unit pendidikan baru dengan kode unit unik', () => {
  const s0 = createInitialSeedState();
  const resOk = createEducationUnit(s0, adminCtx, {
    unitCode: 'MTS',
    unitName: 'MTs Manbaul Huda',
    address: 'Gedung D',
    phone: '031-7991206',
    principalName: 'Ust. Fauzan',
  });
  assert.equal(resOk.ok, true);
  if (resOk.ok) {
    assert.equal(resOk.state.units.length, s0.units.length + 1);
    const dup = createEducationUnit(resOk.state, adminCtx, {
      unitCode: 'MTS',
      unitName: 'Duplikat',
      address: '-',
      phone: '-',
      principalName: '-',
    });
    assert.equal(dup.ok, false);
  }
});

test('TC-02, TC-03, TC-16, TC-17: RBAC & Scoping per unit, kelas, dan hubungan orang tua-anak', () => {
  const state = createInitialSeedState();
  // Bendahara Yayasan melihat semua 5 unit & semua siswa
  assert.equal(getScopedStudents(state, bendaharaYayasanCtx).length, state.students.length);

  // Kepala Unit MI hanya melihat siswa MI
  const miStudents = getScopedStudents(state, kepalaMiCtx);
  assert.ok(miStudents.length > 0);
  assert.ok(miStudents.every((s) => s.unitId === 'unit-mi'));

  // Wali Kelas 4A hanya melihat siswa kelas 4A
  const wkStudents = getScopedStudents(state, waliKelas4ACtx);
  assert.ok(wkStudents.length > 0);
  assert.ok(wkStudents.every((s) => s.classId === 'cls-mi-4a'));

  // Orang Tua Fauzi hanya melihat 2 anaknya (MI & TK), tidak bisa lihat anak orang lain
  const fauziStudents = getScopedStudents(state, orangTuaFauziCtx);
  assert.deepEqual(
    fauziStudents.map((s) => s.id).sort(),
    ['stu-1', 'stu-2']
  );
  const fauziInvoices = getScopedInvoices(state, orangTuaFauziCtx);
  assert.ok(fauziInvoices.every((i) => i.studentId === 'stu-1' || i.studentId === 'stu-2'));
});

test('TC-04, TC-05, TC-09: Pembayaran tunai cicilan ke loket unit -> setor ke Yayasan tanpa pendapatan ganda', () => {
  const s0 = createInitialSeedState();
  const sum0 = computeDashboardSummary(s0, bendaharaYayasanCtx);
  const kasLoketMiBefore = s0.financialAccounts.find((a) => a.id === 'acc-loket-mi')!.balance;
  const kasPusatBefore = s0.financialAccounts.find((a) => a.id === 'acc-kas-pusat')!.balance;

  // Cicilan Rp 100.000 atas sisa tagihan inv-1 (Rp 180.000)
  const rCash = recordCashPaymentAtCounter(s0, bendaharaMiCtx, {
    studentId: 'stu-1',
    invoiceAllocations: [{ invoiceId: 'inv-1', amount: 100000 }],
  });
  assert.equal(rCash.ok, true);
  if (!rCash.ok) return;

  const inv1After = rCash.state.invoices.find((i) => i.id === 'inv-1')!;
  assert.equal(inv1After.outstandingAmount, 80000);
  assert.equal(inv1After.status, 'partial');

  const loketAfterCash = rCash.state.financialAccounts.find((a) => a.id === 'acc-loket-mi')!.balance;
  assert.equal(loketAfterCash, kasLoketMiBefore + 100000);

  const sumAfterCash = computeDashboardSummary(rCash.state, bendaharaYayasanCtx);
  assert.equal(sumAfterCash.totalCollectedEducation, sum0.totalCollectedEducation + 100000);

  // Setor kas loket MI ke Kas Pusat
  const payId = rCash.data!.id;
  const rRemit = createUnitCashRemittance(rCash.state, bendaharaMiCtx, {
    unitId: 'unit-mi',
    paymentIds: [payId],
    toAccountId: 'acc-kas-pusat',
    notes: 'Setoran sore MI',
  });
  assert.equal(rRemit.ok, true);
  if (!rRemit.ok) return;

  const rVerify = verifyUnitCashRemittance(rRemit.state, bendaharaYayasanCtx, {
    remittanceId: rRemit.data!.id,
    decision: 'verify',
  });
  assert.equal(rVerify.ok, true);
  if (!rVerify.ok) return;

  const loketAfterRemit = rVerify.state.financialAccounts.find((a) => a.id === 'acc-loket-mi')!.balance;
  const pusatAfterRemit = rVerify.state.financialAccounts.find((a) => a.id === 'acc-kas-pusat')!.balance;
  assert.equal(loketAfterRemit, kasLoketMiBefore);
  assert.equal(pusatAfterRemit, kasPusatBefore + 100000);

  // Pendapatan pendidikan TIDAK bertambah lagi saat setoran kas diverifikasi
  const sumAfterRemit = computeDashboardSummary(rVerify.state, bendaharaYayasanCtx);
  assert.equal(sumAfterRemit.totalCollectedEducation, sumAfterCash.totalCollectedEducation);
});

test('TC-06, TC-07, TC-08, TC-15: Pembayaran online, idempotency anti-ganda, verifikasi pusat, dan reversal', () => {
  const s0 = createInitialSeedState();
  const rOnline = submitOnlinePayment(s0, orangTuaFauziCtx, {
    studentId: 'stu-1',
    invoiceAllocations: [{ invoiceId: 'inv-1', amount: 80000 }],
    paymentMethod: 'qris',
    referenceNumber: 'QRIS-7712',
    evidenceNote: 'QRIS Portal',
    idempotencyKey: 'idem-qris-001',
    isGatewayCallbackVerified: true,
  });
  assert.equal(rOnline.ok, true);
  if (!rOnline.ok) return;

  // TC-08: Callback dikirim dua kali dengan idempotencyKey sama -> ditolak
  const rDup = submitOnlinePayment(rOnline.state, orangTuaFauziCtx, {
    studentId: 'stu-1',
    invoiceAllocations: [{ invoiceId: 'inv-1', amount: 80000 }],
    paymentMethod: 'qris',
    referenceNumber: 'QRIS-7712',
    evidenceNote: 'QRIS Portal',
    idempotencyKey: 'idem-qris-001',
    isGatewayCallbackVerified: true,
  });
  assert.equal(rDup.ok, false);

  // TC-07: Verifikasi pembayaran pending seed (pay-6 pada inv-2)
  const rVer = verifyOnlinePayment(rOnline.state, bendaharaYayasanCtx, {
    paymentId: 'pay-6',
    decision: 'approve',
  });
  assert.equal(rVer.ok, true);
  if (!rVer.ok) return;
  const inv2 = rVer.state.invoices.find((i) => i.id === 'inv-2')!;
  assert.equal(inv2.outstandingAmount, 0);
  assert.equal(inv2.status, 'paid');

  // TC-15: Reversal transaksi posted tidak menghapus transaksi asal
  const rRev = reversePostedPayment(rVer.state, bendaharaYayasanCtx, {
    paymentId: 'pay-6',
    reason: 'Salah nominal mutasi bank',
  });
  assert.equal(rRev.ok, true);
  if (!rRev.ok) return;
  const orig = rRev.state.payments.find((p) => p.id === 'pay-6')!;
  assert.equal(orig.verificationStatus, 'reversed');
  const inv2Reverted = rRev.state.invoices.find((i) => i.id === 'inv-2')!;
  assert.equal(inv2Reverted.outstandingAmount, 175000);
});

test('TC-10, TC-11: Pengajuan diskon wajib tiga tingkat berurutan dan penolakan wajib alasan', () => {
  const s0 = createInitialSeedState();
  const rApp = submitDiscountApplication(s0, orangTuaFauziCtx, {
    studentId: 'stu-1',
    invoiceId: 'inv-1',
    discountTypeId: 'dt-sibling',
    reason: 'Dua anak aktif di Yayasan Manbaul Huda',
  });
  assert.equal(rApp.ok, true);
  if (!rApp.ok) return;
  const appId = rApp.data!.id;

  // Tidak boleh melompati tahap langsung ke Bendahara Yayasan atau Kepala Unit
  const skipToHead = advanceDiscountApproval(rApp.state, kepalaMiCtx, {
    applicationId: appId,
    decision: 'approved',
    notes: 'Lompat',
  });
  assert.equal(skipToHead.ok, false);

  const skipToCenter = advanceDiscountApproval(rApp.state, bendaharaYayasanCtx, {
    applicationId: appId,
    decision: 'approved',
    notes: 'Lompat pusat',
  });
  assert.equal(skipToCenter.ok, false);

  // Tahap 1: Bendahara Unit MI
  const step1 = advanceDiscountApproval(rApp.state, bendaharaMiCtx, {
    applicationId: appId,
    decision: 'approved',
    notes: 'Lengkap',
  });
  assert.equal(step1.ok, true);
  if (!step1.ok) return;
  assert.equal(step1.data!.stage, 'pending_unit_head');

  // Tahap 2: Kepala Unit MI
  const step2 = advanceDiscountApproval(step1.state, kepalaMiCtx, {
    applicationId: appId,
    decision: 'approved',
    notes: 'Sesuai kebijakan',
  });
  assert.equal(step2.ok, true);
  if (!step2.ok) return;
  assert.equal(step2.data!.stage, 'pending_foundation_treasurer');

  // Tahap 3: Bendahara Yayasan -> Final
  const inv1Before = step2.state.invoices.find((i) => i.id === 'inv-1')!;
  const step3 = advanceDiscountApproval(step2.state, bendaharaYayasanCtx, {
    applicationId: appId,
    decision: 'approved',
    notes: 'Disetujui final',
  });
  assert.equal(step3.ok, true);
  if (!step3.ok) return;
  assert.equal(step3.data!.stage, 'approved');
  const inv1After = step3.state.invoices.find((i) => i.id === 'inv-1')!;
  assert.equal(inv1After.discountAmount, inv1Before.discountAmount + rApp.data!.computedDiscountAmount);

  // TC-11: Penolakan tanpa alasan wajib gagal; penolakan dengan alasan menjaga tagihan tidak berubah
  const inv3Before = step3.state.invoices.find((i) => i.id === 'inv-3')!;
  const rejNoReason = advanceDiscountApproval(step3.state, bendaharaYayasanCtx, {
    applicationId: 'da-2',
    decision: 'rejected',
    notes: '   ',
  });
  assert.equal(rejNoReason.ok, false);

  const rejOk = advanceDiscountApproval(step3.state, bendaharaYayasanCtx, {
    applicationId: 'da-2',
    decision: 'rejected',
    notes: 'Kuota subsidi bulan ini penuh',
  });
  assert.equal(rejOk.ok, true);
  if (rejOk.ok) {
    const inv3After = rejOk.state.invoices.find((i) => i.id === 'inv-3')!;
    assert.equal(inv3After.discountAmount, inv3Before.discountAmount);
    assert.equal(inv3After.outstandingAmount, inv3Before.outstandingAmount);
  }
});

test('TC-12, TC-13, TC-14, TC-19: Setoran tabungan, validasi saldo & persetujuan penarikan, pemindahan ke SPP, dan rekonsiliasi', () => {
  const s0 = createInitialSeedState();
  // TC-12: Setoran tabungan
  const rDep = recordSavingsDeposit(s0, bendaharaMiCtx, {
    accountId: 'sav-1',
    amount: 50000,
    notes: 'Setoran harian',
  });
  assert.equal(rDep.ok, true);
  if (!rDep.ok) return;
  assert.equal(rDep.state.savingsAccounts.find((a) => a.id === 'sav-1')!.cachedBalance, 700000);

  // TC-13: Penarikan melebihi saldo ditolak
  const rOver = requestSavingsWithdrawal(rDep.state, orangTuaFauziCtx, {
    accountId: 'sav-1',
    requestType: 'withdrawal',
    amount: 900000,
    reason: 'Melebihi saldo',
  });
  assert.equal(rOver.ok, false);

  // TC-14: Pencairan permohonan sebelum disetujui Kepala Unit ditolak (sreq-1 masih pending_approval)
  const rEarlyDisburse = disburseSavingsRequest(rDep.state, bendaharaMiCtx, {
    requestId: 'sreq-1',
  });
  assert.equal(rEarlyDisburse.ok, false);

  // Kepala Unit MI menyetujui sreq-1 (pemindahan Rp 180.000 untuk bayar inv-1)
  const rApprove = decideSavingsRequest(rDep.state, kepalaMiCtx, {
    requestId: 'sreq-1',
    decision: 'approve',
  });
  assert.equal(rApprove.ok, true);
  if (!rApprove.ok) return;

  // Bendahara Unit MI mencairkan sreq-1 -> 2 transaksi: tabungan berkurang + inv-1 lunas!
  const rDisburse = disburseSavingsRequest(rApprove.state, bendaharaMiCtx, {
    requestId: 'sreq-1',
  });
  assert.equal(rDisburse.ok, true);
  if (!rDisburse.ok) return;
  assert.equal(rDisburse.state.savingsAccounts.find((a) => a.id === 'sav-1')!.cachedBalance, 520000);
  assert.equal(rDisburse.state.invoices.find((i) => i.id === 'inv-1')!.outstandingAmount, 0);
  assert.equal(rDisburse.state.invoices.find((i) => i.id === 'inv-1')!.status, 'paid');

  // TC-19: Rekonsiliasi tabungan per unit (ledger == cachedBalance == kas pendukung)
  const recon = reconcileSavingsPerUnit(rDisburse.state);
  assert.ok(recon.every((r) => r.isMatched));
});

test('TC-18 & TC-20: Konsolidasi yayasan & Restore backup JSON', () => {
  const s0 = createInitialSeedState();
  const sum = computeDashboardSummary(s0, bendaharaYayasanCtx);
  const unitCollectedSum = sum.unitBreakdown.reduce((a, b) => a + b.collected, 0);
  assert.equal(sum.totalCollectedEducation, unitCollectedSum);

  const exported = JSON.stringify(s0);
  const restored = validateAndRestoreBackup(exported);
  assert.equal(restored.ok, true);
  const badBackup = validateAndRestoreBackup('{"corrupt":true}');
  assert.equal(badBackup.ok, false);
});
