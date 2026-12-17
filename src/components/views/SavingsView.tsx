import React, { useState } from 'react';
import { ArrowRightLeft, BookOpen, Check, Plus, Printer, X } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { formatDateTimeId, formatRupiah } from '../../domain/formatters';
import {
  computeSavingsAccountLedgerBalance,
  decideSavingsRequest,
  disburseSavingsRequest,
  getScopedInvoices,
  getScopedSavingsAccounts,
  getScopedSavingsRequests,
  getScopedSavingsTransactions,
  getScopedStudents,
  openSavingsAccount,
  reconcileSavingsPerUnit,
  recordSavingsDeposit,
  requestSavingsWithdrawal,
} from '../../domain/sikapEngine';
import { SavingsAccount, SavingsAccountType } from '../../domain/types';
import { StatusText } from '../StatusText';

export const SavingsView: React.FC = () => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [selectedPassbook, setSelectedPassbook] = useState<SavingsAccount | null>(null);

  const scopedAccounts = activeContext ? getScopedSavingsAccounts(state, activeContext) : [];
  const scopedTransactions = activeContext ? getScopedSavingsTransactions(state, activeContext) : [];
  const scopedRequests = activeContext ? getScopedSavingsRequests(state, activeContext) : [];
  const scopedStudents = activeContext ? getScopedStudents(state, activeContext) : [];
  const scopedInvoices = activeContext ? getScopedInvoices(state, activeContext) : [];

  // Deposit form
  const [depAccountId, setDepAccountId] = useState(scopedAccounts[0]?.id ?? '');
  const [depAmount, setDepAmount] = useState('');
  const [depNotes, setDepNotes] = useState('');

  // Open new account form
  const [showOpenAcc, setShowOpenAcc] = useState(false);
  const [newAccStudentId, setNewAccStudentId] = useState(scopedStudents[0]?.id ?? '');
  const [newAccType, setNewAccType] = useState<SavingsAccountType>('sukarela');

  // Withdrawal / Transfer to Invoice request form
  const [reqAccountId, setReqAccountId] = useState(scopedAccounts[0]?.id ?? '');
  const [reqType, setReqType] = useState<'withdrawal' | 'pay_invoice'>('pay_invoice');
  const [reqInvoiceId, setReqInvoiceId] = useState('');
  const [reqAmount, setReqAmount] = useState('');
  const [reqReason, setReqReason] = useState('');

  if (!activeContext) return null;

  const isUnitTreasurer = activeContext.role === 'bendahara_unit';
  const isUnitHead = activeContext.role === 'kepala_unit';
  const isParent = activeContext.role === 'orang_tua';
  const canRequestWithdrawal = isParent || isUnitTreasurer;

  const activeDepAccId = scopedAccounts.some((a) => a.id === depAccountId)
    ? depAccountId
    : scopedAccounts[0]?.id ?? '';
  const activeReqAcc = scopedAccounts.find((a) => a.id === reqAccountId) ?? scopedAccounts[0] ?? null;
  const reqStudentOpenInvoices = activeReqAcc
    ? scopedInvoices.filter(
        (i) => i.studentId === activeReqAcc.studentId && i.outstandingAmount > 0 && i.status !== 'cancelled'
      )
    : [];
  const activeTargetInvoice =
    reqStudentOpenInvoices.find((i) => i.id === reqInvoiceId) ?? reqStudentOpenInvoices[0] ?? null;

  const reconciliation = reconcileSavingsPerUnit(state).filter(
    (r) =>
      activeContext.role === 'administrator' ||
      activeContext.role === 'bendahara_yayasan' ||
      r.unitId === activeContext.unitId
  );

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      recordSavingsDeposit(s, ctx, {
        accountId: activeDepAccId,
        amount: Number(depAmount),
        notes: depNotes,
      })
    );
    if (res.ok && res.data) {
      showFeedback('success', `Setoran tabungan ${res.data.transactionNumber} sebesar ${formatRupiah(res.data.amount)} berhasil dibukukan.`);
      setDepAmount('');
      setDepNotes('');
    }
  };

  const handleOpenAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      openSavingsAccount(s, ctx, {
        studentId: newAccStudentId || scopedStudents[0]?.id,
        accountType: newAccType,
      })
    );
    if (res.ok && res.data) {
      showFeedback('success', `Rekening tabungan ${res.data.accountNumber} berhasil dibuka.`);
      setShowOpenAcc(false);
    }
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReqAcc) return;
    const res = runEngineAction((s, ctx) =>
      requestSavingsWithdrawal(s, ctx, {
        accountId: activeReqAcc.id,
        requestType: reqType,
        targetInvoiceId: reqType === 'pay_invoice' ? activeTargetInvoice?.id : undefined,
        amount: Number(reqAmount || (reqType === 'pay_invoice' ? activeTargetInvoice?.outstandingAmount ?? 0 : 0)),
        reason: reqReason,
      })
    );
    if (res.ok && res.data) {
      showFeedback('success', `Permohonan ${res.data.requestNumber} dikirim untuk persetujuan Kepala Unit.`);
      setReqAmount('');
      setReqReason('');
    }
  };

  const handleDecideRequest = (requestId: string, decision: 'approve' | 'reject') => {
    const res = runEngineAction((s, ctx) =>
      decideSavingsRequest(s, ctx, {
        requestId,
        decision,
        rejectionReason: decision === 'reject' ? 'Kebijakan unit belum mengizinkan pencairan saat ini' : undefined,
      })
    );
    if (res.ok) {
      showFeedback('success', decision === 'approve' ? 'Permohonan tabungan disetujui Kepala Unit.' : 'Permohonan ditolak.');
    }
  };

  const handleDisburseRequest = (requestId: string) => {
    const res = runEngineAction((s, ctx) => disburseSavingsRequest(s, ctx, { requestId }));
    if (res.ok) {
      showFeedback('success', 'Pencairan/pemindahan dana tabungan berhasil diposting ke ledger.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Tabungan Siswa Dikelola Per Unit (Kewajiban Lembaga)
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Dana tabungan terpisah dari kas operasional & pendapatan SPP. Penarikan wajib melewati validasi saldo dan persetujuan Kepala Unit.
          </p>
        </div>
        {isUnitTreasurer && (
          <button
            type="button"
            onClick={() => setShowOpenAcc((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Buka Rekening Siswa
          </button>
        )}
      </div>

      {showOpenAcc && isUnitTreasurer && (
        <form onSubmit={handleOpenAccount} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">Pembukaan Rekening Tabungan Unit</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="open-sav-stu" className="block text-xs font-medium text-slate-700 mb-1">
                Siswa Unit
              </label>
              <select
                id="open-sav-stu"
                value={newAccStudentId || scopedStudents[0]?.id}
                onChange={(e) => setNewAccStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {scopedStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.nis})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="open-sav-type" className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Tabungan
              </label>
              <select
                id="open-sav-type"
                value={newAccType}
                onChange={(e) => setNewAccType(e.target.value as SavingsAccountType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="sukarela">Sukarela</option>
                <option value="rutin">Rutin</option>
                <option value="wajib">Wajib</option>
                <option value="kegiatan">Kegiatan</option>
                <option value="wisata">Wisata</option>
                <option value="qurban">Qurban</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md">
              Simpan Rekening
            </button>
            <button
              type="button"
              onClick={() => setShowOpenAcc(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Action Forms: Deposit & Request Withdrawal / Transfer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isUnitTreasurer && (
          <form onSubmit={handleDeposit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">Catat Setoran Tabungan Unit</h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="dep-acc" className="block text-xs font-medium text-slate-700 mb-1">
                  Rekening Tabungan
                </label>
                <select
                  id="dep-acc"
                  value={activeDepAccId}
                  onChange={(e) => setDepAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {scopedAccounts.map((sa) => {
                    const stu = state.students.find((s) => s.id === sa.studentId);
                    return (
                      <option key={sa.id} value={sa.id}>
                        {sa.accountNumber} · {stu?.fullName} ({sa.accountType}) — Saldo {formatRupiah(sa.cachedBalance)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dep-amt" className="block text-xs font-medium text-slate-700 mb-1">
                    Nominal Setoran (Rp)
                  </label>
                  <input
                    id="dep-amt"
                    type="number"
                    min={1000}
                    required
                    value={depAmount}
                    onChange={(e) => setDepAmount(e.target.value)}
                    placeholder="50000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="dep-note" className="block text-xs font-medium text-slate-700 mb-1">
                    Keterangan
                  </label>
                  <input
                    id="dep-note"
                    type="text"
                    value={depNotes}
                    onChange={(e) => setDepNotes(e.target.value)}
                    placeholder="Setoran tunai"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={scopedAccounts.length === 0}
                className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
              >
                Posting Setoran Tabungan
              </button>
            </div>
          </form>
        )}

        {canRequestWithdrawal && (
          <form onSubmit={handleRequestSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Ajukan Penarikan / Pindah ke Pembayaran Tagihan
              </h3>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="req-acc" className="block text-xs font-medium text-slate-700 mb-1">
                    Rekening Tabungan
                  </label>
                  <select
                    id="req-acc"
                    value={activeReqAcc?.id ?? ''}
                    onChange={(e) => setReqAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {scopedAccounts.map((sa) => {
                      const stu = state.students.find((s) => s.id === sa.studentId);
                      const bal = computeSavingsAccountLedgerBalance(state, sa.id);
                      return (
                        <option key={sa.id} value={sa.id}>
                          {stu?.fullName} ({sa.accountNumber}) — {formatRupiah(bal)}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor="req-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Jenis Permohonan
                  </label>
                  <select
                    id="req-type"
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as 'withdrawal' | 'pay_invoice')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="pay_invoice">Pindah Dana untuk Bayar Tagihan</option>
                    <option value="withdrawal">Penarikan Tunai Tabungan</option>
                  </select>
                </div>
              </div>

              {reqType === 'pay_invoice' && (
                <div>
                  <label htmlFor="req-inv" className="block text-xs font-medium text-slate-700 mb-1">
                    Tagihan Pendidikan Tujuan
                  </label>
                  <select
                    id="req-inv"
                    value={activeTargetInvoice?.id ?? ''}
                    onChange={(e) => setReqInvoiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {reqStudentOpenInvoices.length === 0 ? (
                      <option value="">Tidak ada tagihan belum lunas</option>
                    ) : (
                      reqStudentOpenInvoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNumber} · Sisa {formatRupiah(inv.outstandingAmount)}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="req-amt" className="block text-xs font-medium text-slate-700 mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    id="req-amt"
                    type="number"
                    min={1000}
                    required
                    value={reqAmount}
                    onChange={(e) => setReqAmount(e.target.value)}
                    placeholder="100000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="req-reason" className="block text-xs font-medium text-slate-700 mb-1">
                    Keperluan / Alasan
                  </label>
                  <input
                    id="req-reason"
                    type="text"
                    required
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder="Bayar SPP / keperluan siswa"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!activeReqAcc || (reqType === 'pay_invoice' && !activeTargetInvoice)}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
              >
                Ajukan ke Kepala Unit
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Savings Accounts List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Rekening Tabungan Siswa ({scopedAccounts.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">No. Rekening</th>
                <th className="text-left py-2.5 px-4 font-medium">Siswa & Unit</th>
                <th className="text-left py-2.5 px-4 font-medium">Jenis Tabungan</th>
                <th className="text-right py-2.5 px-4 font-medium">Saldo Ledger</th>
                <th className="text-right py-2.5 px-4 font-medium">Buku Tabungan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedAccounts.map((sa) => {
                const stu = state.students.find((s) => s.id === sa.studentId);
                const unit = state.units.find((u) => u.id === sa.unitId);
                const ledgerBal = computeSavingsAccountLedgerBalance(state, sa.id);
                return (
                  <tr key={sa.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {sa.accountNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 whitespace-nowrap">{stu?.fullName ?? '-'}</p>
                      <p className="text-slate-500">{unit?.unitCode ?? '-'}</p>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700 whitespace-nowrap">{sa.accountType}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatRupiah(ledgerBal)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedPassbook(sa)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <BookOpen className="w-3 h-3" aria-hidden="true" />
                        Buku Tabungan
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Savings Withdrawal / Transfer Requests */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Permohonan Penarikan & Pemindahan Tabungan ({scopedRequests.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">No. Permohonan</th>
                <th className="text-left py-2.5 px-4 font-medium">Siswa & Jenis</th>
                <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                <th className="text-left py-2.5 px-4 font-medium">Status</th>
                <th className="text-right py-2.5 px-4 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Belum ada permohonan penarikan atau pemindahan tabungan.
                  </td>
                </tr>
              ) : (
                scopedRequests.map((req) => {
                  const stu = state.students.find((s) => s.id === req.studentId);
                  return (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-mono font-medium text-slate-900">{req.requestNumber}</p>
                        <p className="text-slate-500">{req.reason}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                        <p className="text-slate-500">
                          {req.requestType === 'pay_invoice' ? 'Pemindahan ke Tagihan SPP' : 'Penarikan Tunai'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(req.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={req.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {req.status === 'pending_approval' && isUnitHead && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDecideRequest(req.id, 'approve')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDecideRequest(req.id, 'reject')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 rounded hover:bg-red-50"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                                Tolak
                              </button>
                            </>
                          )}
                          {req.status === 'approved' && isUnitTreasurer && (
                            <button
                              type="button"
                              onClick={() => handleDisburseRequest(req.id)}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded hover:bg-slate-800"
                            >
                              Cairkan / Posting
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unit Savings Reconciliation */}
      {activeContext.role !== 'orang_tua' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Rekonsiliasi Saldo Tabungan per Unit (Ledger vs Ringkasan vs Kas Pendukung)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">Unit Pengelola</th>
                  <th className="text-right py-2.5 px-4 font-medium">Total Ledger Posted</th>
                  <th className="text-right py-2.5 px-4 font-medium">Saldo Rekening Ringkasan</th>
                  <th className="text-right py-2.5 px-4 font-medium">Kas Dana Tabungan</th>
                  <th className="text-left py-2.5 px-4 font-medium">Status Rekonsiliasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconciliation.map((row) => (
                  <tr key={row.unitId}>
                    <td className="py-3 px-4 font-medium text-slate-900">{row.unitName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(row.ledgerSum)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(row.cachedBalanceSum)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(row.fundCashBalance)}</td>
                    <td className="py-3 px-4">
                      <StatusText status={row.isMatched ? 'verified' : 'overdue'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Digital Savings Passbook Modal */}
      {selectedPassbook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="passbook-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 shadow-lg">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h3 id="passbook-title" className="text-base font-semibold text-slate-900">
                  Buku Tabungan Digital · {selectedPassbook.accountNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {state.students.find((s) => s.id === selectedPassbook.studentId)?.fullName} · Jenis:{' '}
                  {selectedPassbook.accountType}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  Cetak
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPassbook(null)}
                  aria-label="Tutup buku tabungan"
                  className="p-1.5 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 max-h-80 overflow-y-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Tanggal</th>
                    <th className="text-left py-2 px-3 font-medium">No. Transaksi</th>
                    <th className="text-left py-2 px-3 font-medium">Keterangan</th>
                    <th className="text-right py-2 px-3 font-medium">Setor / Tarik</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedTransactions
                    .filter((tx) => tx.accountId === selectedPassbook.id)
                    .map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-3 font-mono text-slate-600">{formatDateTimeId(tx.createdAt)}</td>
                        <td className="py-2 px-3 font-mono text-slate-800">{tx.transactionNumber}</td>
                        <td className="py-2 px-3 text-slate-700">{tx.notes}</td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold tabular-nums ${
                            tx.transactionType === 'deposit' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {tx.transactionType === 'deposit' ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
