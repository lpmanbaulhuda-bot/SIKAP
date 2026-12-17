import React, { useState } from 'react';
import { Check, Printer, RotateCcw, X } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { formatDateTimeId, formatRupiah, generateId } from '../../domain/formatters';
import {
  getScopedInvoices,
  getScopedPayments,
  getScopedStudents,
  recordCashPaymentAtCounter,
  reversePostedPayment,
  submitOnlinePayment,
  verifyOnlinePayment,
} from '../../domain/sikapEngine';
import { Payment, PaymentMethodType } from '../../domain/types';
import { ReceiptModal } from '../ReceiptModal';
import { StatusText } from '../StatusText';

interface PaymentsViewProps {
  initialMode?: 'all' | 'verification';
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ initialMode = 'all' }) => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);

  const scopedStudents = activeContext ? getScopedStudents(state, activeContext) : [];
  const scopedInvoices = activeContext ? getScopedInvoices(state, activeContext) : [];
  const scopedPayments = activeContext ? getScopedPayments(state, activeContext) : [];

  // Cash counter / Online form state
  const [selectedStudentId, setSelectedStudentId] = useState(scopedStudents[0]?.id ?? '');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [onlineMethod, setOnlineMethod] = useState<'bank_transfer' | 'qris' | 'virtual_account'>('bank_transfer');
  const [refNumber, setRefNumber] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [idemKey, setIdemKey] = useState(() => generateId('idem'));
  const [gatewayAutoVerify, setGatewayAutoVerify] = useState(false);

  // Rejection / Reversal reason dialog state
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reversalTargetId, setReversalTargetId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  if (!activeContext) return null;

  const isCashier = activeContext.role === 'bendahara_unit' || activeContext.role === 'bendahara_yayasan';
  const isParent = activeContext.role === 'orang_tua';
  const isCenterVerifier = activeContext.role === 'bendahara_yayasan';

  const activeStudentId = scopedStudents.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : scopedStudents[0]?.id ?? '';
  const studentOpenInvoices = scopedInvoices.filter(
    (i) => i.studentId === activeStudentId && i.outstandingAmount > 0 && i.status !== 'cancelled'
  );
  const activeInvoice =
    studentOpenInvoices.find((i) => i.id === selectedInvoiceId) ?? studentOpenInvoices[0] ?? null;

  const handleCashSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    const amt = Number(payAmount || activeInvoice.outstandingAmount);
    const res = runEngineAction((s, ctx) =>
      recordCashPaymentAtCounter(s, ctx, {
        studentId: activeStudentId,
        invoiceAllocations: [{ invoiceId: activeInvoice.id, amount: amt }],
      })
    );
    if (res.ok && res.data) {
      showFeedback('success', `Pembayaran tunai ${res.data.paymentNumber} sebesar ${formatRupiah(res.data.amount)} berhasil dibukukan.`);
      setPayAmount('');
      setReceiptPayment(res.data);
    }
  };

  const handleOnlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    const amt = Number(payAmount || activeInvoice.outstandingAmount);
    const res = runEngineAction((s, ctx) =>
      submitOnlinePayment(s, ctx, {
        studentId: activeStudentId,
        invoiceAllocations: [{ invoiceId: activeInvoice.id, amount: amt }],
        paymentMethod: onlineMethod,
        referenceNumber: refNumber || `REF-${Date.now().toString().slice(-6)}`,
        evidenceNote: evidenceNote || 'Bukti pembayaran portal orang tua',
        idempotencyKey: idemKey,
        isGatewayCallbackVerified: gatewayAutoVerify && (onlineMethod === 'qris' || onlineMethod === 'virtual_account'),
      })
    );
    if (res.ok && res.data) {
      showFeedback(
        'success',
        res.data.verificationStatus === 'posted'
          ? `Pembayaran gateway ${res.data.paymentNumber} berhasil dibukukan otomatis.`
          : `Bukti pembayaran ${res.data.paymentNumber} dikirim dan menunggu verifikasi Bendahara Yayasan.`
      );
      setPayAmount('');
      setRefNumber('');
      setEvidenceNote('');
      setIdemKey(generateId('idem'));
      if (res.data.verificationStatus === 'posted') {
        setReceiptPayment(res.data);
      }
    }
  };

  const handleApproveOnline = (paymentId: string) => {
    const res = runEngineAction((s, ctx) =>
      verifyOnlinePayment(s, ctx, { paymentId, decision: 'approve' })
    );
    if (res.ok) {
      showFeedback('success', 'Pembayaran online berhasil diverifikasi dan dialokasikan ke tagihan.');
    }
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTargetId) return;
    const res = runEngineAction((s, ctx) =>
      verifyOnlinePayment(s, ctx, {
        paymentId: rejectTargetId,
        decision: 'reject',
        rejectionReason: rejectReason,
      })
    );
    if (res.ok) {
      showFeedback('success', 'Bukti pembayaran ditolak dengan alasan tercatat.');
      setRejectTargetId(null);
      setRejectReason('');
    }
  };

  const handleConfirmReversal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTargetId) return;
    const res = runEngineAction((s, ctx) =>
      reversePostedPayment(s, ctx, {
        paymentId: reversalTargetId,
        reason: reversalReason,
      })
    );
    if (res.ok) {
      showFeedback('success', 'Transaksi reversal berhasil dibukukan; transaksi asal tetap tersimpan di histori.');
      setReversalTargetId(null);
      setReversalReason('');
    }
  };

  const pendingPayments = scopedPayments.filter((p) => p.verificationStatus === 'pending');
  const displayPayments = initialMode === 'verification' ? pendingPayments : scopedPayments;

  const methodLabels: Record<PaymentMethodType, string> = {
    cash_counter: 'Tunai Loket',
    bank_transfer: 'Transfer Bank',
    qris: 'QRIS',
    virtual_account: 'Virtual Account',
    savings_transfer: 'Saldo Tabungan',
  };

  return (
    <div className="space-y-6">
      {/* Cash Counter Form (Bendahara Unit / Pusat) */}
      {initialMode !== 'verification' && isCashier && (
        <form onSubmit={handleCashSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Penerimaan Tunai Loket {activeContext.role === 'bendahara_unit' ? 'Unit' : 'Pusat'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Penerimaan tunai unit masuk ke akun Kas Loket Unit dan tercatat ke sistem tagihan pusat.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cash-student" className="block text-xs font-medium text-slate-700 mb-1">
                Pilih Siswa
              </label>
              <select
                id="cash-student"
                value={activeStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setSelectedInvoiceId('');
                  setPayAmount('');
                }}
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
              <label htmlFor="cash-invoice" className="block text-xs font-medium text-slate-700 mb-1">
                Tagihan Belum Lunas
              </label>
              <select
                id="cash-invoice"
                value={activeInvoice?.id ?? ''}
                onChange={(e) => {
                  setSelectedInvoiceId(e.target.value);
                  const inv = studentOpenInvoices.find((x) => x.id === e.target.value);
                  if (inv) setPayAmount(String(inv.outstandingAmount));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {studentOpenInvoices.length === 0 ? (
                  <option value="">Tidak ada tagihan aktif</option>
                ) : (
                  studentOpenInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · {inv.periodLabel} (Sisa {formatRupiah(inv.outstandingAmount)})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="cash-amount" className="block text-xs font-medium text-slate-700 mb-1">
                Nominal Bayar (Cicilan / Penuh)
              </label>
              <input
                id="cash-amount"
                type="number"
                min={1000}
                max={activeInvoice?.outstandingAmount ?? undefined}
                required
                disabled={!activeInvoice}
                placeholder={activeInvoice ? String(activeInvoice.outstandingAmount) : '0'}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={!activeInvoice}
              className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              Catat Pembayaran & Terbitkan Kuitansi
            </button>
          </div>
        </form>
      )}

      {/* Parent Online Payment Form */}
      {initialMode !== 'verification' && isParent && (
        <form onSubmit={handleOnlineSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Pembayaran Online & Unggah Bukti Transfer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih anak dan tagihan. Transaksi dilindungi idempotency key untuk mencegah pembayaran ganda.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="onl-student" className="block text-xs font-medium text-slate-700 mb-1">
                Pilih Anak
              </label>
              <select
                id="onl-student"
                value={activeStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setSelectedInvoiceId('');
                  setPayAmount('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {scopedStudents.map((s) => {
                  const u = state.units.find((x) => x.id === s.unitId);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({u?.unitCode})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="onl-invoice" className="block text-xs font-medium text-slate-700 mb-1">
                Tagihan
              </label>
              <select
                id="onl-invoice"
                value={activeInvoice?.id ?? ''}
                onChange={(e) => setSelectedInvoiceId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {studentOpenInvoices.length === 0 ? (
                  <option value="">Seluruh tagihan lunas</option>
                ) : (
                  studentOpenInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · Sisa {formatRupiah(inv.outstandingAmount)}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="onl-amount" className="block text-xs font-medium text-slate-700 mb-1">
                Nominal Transfer / Bayar (Rp)
              </label>
              <input
                id="onl-amount"
                type="number"
                min={1000}
                max={activeInvoice?.outstandingAmount ?? undefined}
                required
                disabled={!activeInvoice}
                placeholder={activeInvoice ? String(activeInvoice.outstandingAmount) : '0'}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>

            <div>
              <label htmlFor="onl-method" className="block text-xs font-medium text-slate-700 mb-1">
                Metode Pembayaran
              </label>
              <select
                id="onl-method"
                value={onlineMethod}
                onChange={(e) => setOnlineMethod(e.target.value as 'bank_transfer' | 'qris' | 'virtual_account')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="bank_transfer">Transfer Bank (Verifikasi Manual)</option>
                <option value="qris">QRIS Yayasan</option>
                <option value="virtual_account">Virtual Account BSI</option>
              </select>
            </div>

            <div>
              <label htmlFor="onl-ref" className="block text-xs font-medium text-slate-700 mb-1">
                Nomor Referensi / Bukti Transfer
              </label>
              <input
                id="onl-ref"
                type="text"
                value={refNumber}
                onChange={(e) => setRefNumber(e.target.value)}
                placeholder="Misal: TRF-BSI-202612"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>

            <div>
              <label htmlFor="onl-note" className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Bukti Transfer
              </label>
              <input
                id="onl-note"
                type="text"
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="Nama pengirim & bank asal"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {(onlineMethod === 'qris' || onlineMethod === 'virtual_account') && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={gatewayAutoVerify}
                onChange={(e) => setGatewayAutoVerify(e.target.checked)}
              />
              <span>Simulasikan callback payment gateway terverifikasi otomatis</span>
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs font-mono text-slate-500">Idempotency: {idemKey}</span>
            <button
              type="submit"
              disabled={!activeInvoice}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
            >
              Kirim Pembayaran Online
            </button>
          </div>
        </form>
      )}

      {/* Reject Reason Modal/Form */}
      {rejectTargetId && (
        <form onSubmit={handleConfirmReject} className="bg-red-50 border border-red-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-red-900">Tolak Bukti Pembayaran</h3>
          <div>
            <label htmlFor="reject-reason" className="block text-xs font-medium text-red-800 mb-1">
              Alasan Penolakan (Wajib)
            </label>
            <input
              id="reject-reason"
              type="text"
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Misal: Mutasi bank tidak ditemukan atau nominal tidak sesuai"
              className="w-full px-3 py-2 text-sm border border-red-300 rounded-md bg-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md">
              Konfirmasi Penolakan
            </button>
            <button
              type="button"
              onClick={() => setRejectTargetId(null)}
              className="px-3.5 py-1.5 text-xs font-medium border border-red-300 text-red-800 rounded-md bg-white"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Reversal Form */}
      {reversalTargetId && (
        <form onSubmit={handleConfirmReversal} className="bg-amber-50 border border-amber-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-amber-900">Koreksi Transaksi Posted (Reversal)</h3>
          <p className="text-xs text-amber-800">
            Transaksi asal tidak dihapus; sistem akan membuat jurnal pembalik dan mengembalikan sisa tagihan siswa.
          </p>
          <div>
            <label htmlFor="rev-reason" className="block text-xs font-medium text-amber-900 mb-1">
              Alasan Reversal (Wajib untuk Audit Log)
            </label>
            <input
              id="rev-reason"
              type="text"
              required
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="Misal: Kesalahan input siswa atau koreksi nominal"
              className="w-full px-3 py-2 text-sm border border-amber-300 rounded-md bg-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-3.5 py-1.5 text-xs font-medium bg-amber-800 text-white rounded-md">
              Proses Reversal
            </button>
            <button
              type="button"
              onClick={() => setReversalTargetId(null)}
              className="px-3.5 py-1.5 text-xs font-medium border border-amber-300 text-amber-900 rounded-md bg-white"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Payments Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {initialMode === 'verification'
              ? `Antrean Verifikasi Transfer Online (${displayPayments.length})`
              : `Riwayat Transaksi Pembayaran (${displayPayments.length})`}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">No. Transaksi & Waktu</th>
                <th className="text-left py-2.5 px-4 font-medium">Siswa & Unit</th>
                <th className="text-left py-2.5 px-4 font-medium">Metode & Referensi</th>
                <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                <th className="text-left py-2.5 px-4 font-medium">Status</th>
                <th className="text-right py-2.5 px-4 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayPayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Tidak ada transaksi pada tampilan ini.
                  </td>
                </tr>
              ) : (
                displayPayments.map((pay) => {
                  const stu = state.students.find((s) => s.id === pay.studentId);
                  const unit = state.units.find((u) => u.id === pay.unitId);
                  return (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-mono font-medium text-slate-900">{pay.paymentNumber}</p>
                        <p className="font-mono text-slate-500">{formatDateTimeId(pay.paymentDate)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                        <p className="text-slate-500">{unit?.unitCode ?? '-'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">{methodLabels[pay.paymentMethod]}</p>
                        {pay.referenceNumber && <p className="font-mono text-slate-500">{pay.referenceNumber}</p>}
                        {pay.evidenceNote && <p className="text-slate-500 truncate max-w-[200px]">{pay.evidenceNote}</p>}
                        {pay.rejectionReason && <p className="text-red-700 mt-0.5">Alasan: {pay.rejectionReason}</p>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(pay.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={pay.verificationStatus} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {pay.verificationStatus === 'pending' && isCenterVerifier && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApproveOnline(pay.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                Verifikasi
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTargetId(pay.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 rounded hover:bg-red-50"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                                Tolak
                              </button>
                            </>
                          )}
                          {pay.verificationStatus === 'posted' && pay.amount > 0 && (
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(pay)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 text-slate-700 rounded hover:bg-slate-100"
                            >
                              <Printer className="w-3 h-3" aria-hidden="true" />
                              Kuitansi
                            </button>
                          )}
                          {pay.verificationStatus === 'posted' &&
                            pay.amount > 0 &&
                            !pay.remittanceId &&
                            isCenterVerifier && (
                              <button
                                type="button"
                                onClick={() => setReversalTargetId(pay.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-amber-300 text-amber-800 rounded hover:bg-amber-50"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                Reversal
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

      <ReceiptModal payment={receiptPayment} state={state} onClose={() => setReceiptPayment(null)} />
    </div>
  );
};
