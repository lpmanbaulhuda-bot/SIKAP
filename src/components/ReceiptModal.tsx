import React from 'react';
import { Printer, X } from 'lucide-react';
import { Payment, SikapState } from '../domain/types';
import { formatDateTimeId, formatRupiah } from '../domain/formatters';

interface ReceiptModalProps {
  payment: Payment | null;
  state: SikapState;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ payment, state, onClose }) => {
  if (!payment) return null;

  const student = state.students.find((s) => s.id === payment.studentId);
  const unit = state.units.find((u) => u.id === payment.unitId);
  const cls = state.classes.find((c) => c.id === payment.classId);
  const account = state.financialAccounts.find((a) => a.id === payment.financialAccountId);

  const methodLabels: Record<Payment['paymentMethod'], string> = {
    cash_counter: 'Tunai Loket Unit',
    bank_transfer: 'Transfer Bank',
    qris: 'QRIS',
    virtual_account: 'Virtual Account',
    savings_transfer: 'Pemindahan Saldo Tabungan',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full p-6 shadow-lg">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 no-print">
          <h2 id="receipt-title" className="text-base font-semibold text-slate-900">
            Kuitansi Pembayaran Resmi
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Cetak / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kuitansi"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="pt-5 space-y-5 text-sm">
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <p className="text-base font-bold text-slate-900">{state.foundation.name}</p>
              <p className="text-xs text-slate-600 mt-0.5">{state.foundation.address}</p>
              <p className="text-xs text-slate-500 mt-0.5">Telp. {state.foundation.phone}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">No. Transaksi</p>
              <p className="font-mono text-sm font-semibold text-slate-900">{payment.paymentNumber}</p>
              <p className="text-xs text-slate-500 mt-1">{formatDateTimeId(payment.paymentDate)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Nama Siswa</p>
              <p className="font-medium text-slate-900 mt-0.5">{student?.fullName ?? '-'}</p>
              <p className="text-slate-600 mt-0.5 font-mono">NIS: {student?.nis ?? '-'}</p>
            </div>
            <div>
              <p className="text-slate-500">Unit & Kelas</p>
              <p className="font-medium text-slate-900 mt-0.5">
                {unit?.unitName ?? '-'} · {cls?.className ?? '-'}
              </p>
              <p className="text-slate-600 mt-0.5">Metode: {methodLabels[payment.paymentMethod]}</p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left py-2 px-3 font-medium">No. Tagihan & Periode</th>
                  <th className="text-right py-2 px-3 font-medium">Alokasi Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payment.allocations.map((alloc) => {
                  const inv = state.invoices.find((i) => i.id === alloc.invoiceId);
                  return (
                    <tr key={alloc.id}>
                      <td className="py-2 px-3 text-slate-800">
                        <span className="font-mono">{inv?.invoiceNumber ?? alloc.invoiceId}</span>
                        {inv ? ` · ${inv.periodLabel}` : ''}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                        {formatRupiah(alloc.allocatedAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">Total Dibayar</td>
                  <td className="py-2.5 px-3 text-right font-mono text-sm font-bold text-slate-900">
                    {formatRupiah(payment.amount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 text-xs text-slate-600">
            <div>
              <p>Akun Penerima: {account?.accountName ?? '-'}</p>
              {payment.referenceNumber && <p className="mt-0.5 font-mono">Ref: {payment.referenceNumber}</p>}
            </div>
            <div className="text-right">
              <p>Diterima oleh: {payment.receivedBy}</p>
              {payment.verifiedBy && <p className="mt-0.5">Diverifikasi: {payment.verifiedBy}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
