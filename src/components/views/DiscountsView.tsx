import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { formatDateId, formatRupiah } from '../../domain/formatters';
import {
  advanceDiscountApproval,
  getScopedDiscountApplications,
  getScopedInvoices,
  getScopedStudents,
  submitDiscountApplication,
} from '../../domain/sikapEngine';
import { StatusText } from '../StatusText';

export const DiscountsView: React.FC = () => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const scopedStudents = activeContext ? getScopedStudents(state, activeContext) : [];
  const scopedInvoices = activeContext ? getScopedInvoices(state, activeContext) : [];
  const scopedApps = activeContext ? getScopedDiscountApplications(state, activeContext) : [];

  const [showForm, setShowForm] = useState(false);
  const [studentId, setStudentId] = useState(scopedStudents[0]?.id ?? '');
  const [invoiceId, setInvoiceId] = useState('');
  const [discountTypeId, setDiscountTypeId] = useState(state.discountTypes[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const [supportingDocNote, setSupportingDocNote] = useState('');

  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');

  if (!activeContext) return null;

  const canApply = activeContext.role === 'orang_tua' || activeContext.role === 'bendahara_unit';
  const activeStudentId = scopedStudents.some((s) => s.id === studentId)
    ? studentId
    : scopedStudents[0]?.id ?? '';
  const openInvoices = scopedInvoices.filter(
    (i) => i.studentId === activeStudentId && i.outstandingAmount > 0 && i.status !== 'cancelled'
  );
  const activeInvoice = openInvoices.find((i) => i.id === invoiceId) ?? openInvoices[0] ?? null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    const res = runEngineAction((s, ctx) =>
      submitDiscountApplication(s, ctx, {
        studentId: activeStudentId,
        invoiceId: activeInvoice.id,
        discountTypeId,
        reason,
        supportingDocNote,
      })
    );
    if (res.ok && res.data) {
      showFeedback(
        'success',
        `Pengajuan diskon ${res.data.applicationNumber} (${formatRupiah(res.data.computedDiscountAmount)}) dikirim ke Tahap 1 (Bendahara Unit).`
      );
      setReason('');
      setSupportingDocNote('');
      setShowForm(false);
    }
  };

  const canUserActOnStage = (stage: string, unitId: string): boolean => {
    if (stage === 'pending_unit_treasurer') {
      return activeContext.role === 'bendahara_unit' && activeContext.unitId === unitId;
    }
    if (stage === 'pending_unit_head') {
      return activeContext.role === 'kepala_unit' && activeContext.unitId === unitId;
    }
    if (stage === 'pending_foundation_treasurer') {
      return activeContext.role === 'bendahara_yayasan';
    }
    return false;
  };

  const handleApprove = (applicationId: string) => {
    const res = runEngineAction((s, ctx) =>
      advanceDiscountApproval(s, ctx, {
        applicationId,
        decision: 'approved',
        notes: 'Disetujui sesuai prosedur bertingkat',
      })
    );
    if (res.ok) {
      showFeedback(
        'success',
        res.data?.stage === 'approved'
          ? 'Persetujuan akhir selesai. Potongan otomatis diterapkan ke tagihan siswa.'
          : 'Persetujuan tahap berhasil dicatat dan diteruskan ke tahap berikutnya.'
      );
    }
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectId) return;
    const res = runEngineAction((s, ctx) =>
      advanceDiscountApproval(s, ctx, {
        applicationId: rejectId,
        decision: 'rejected',
        notes: rejectNotes,
      })
    );
    if (res.ok) {
      showFeedback('success', 'Pengajuan diskon ditolak dan alasan penolakan tercatat.');
      setRejectId(null);
      setRejectNotes('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Alur Persetujuan Diskon Tiga Tingkat
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Bendahara Unit (Tahap 1) → Kepala Unit (Tahap 2) → Bendahara Yayasan (Tahap 3 Akhir). Tahapan bersifat berurutan dan tidak dapat dilompati.
          </p>
        </div>
        {canApply && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Ajukan Diskon / Beasiswa
          </button>
        )}
      </div>

      {showForm && canApply && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">Form Pengajuan Diskon / Keringanan</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="dsc-stu" className="block text-xs font-medium text-slate-700 mb-1">
                Siswa
              </label>
              <select
                id="dsc-stu"
                value={activeStudentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  setInvoiceId('');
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
              <label htmlFor="dsc-inv" className="block text-xs font-medium text-slate-700 mb-1">
                Tagihan Terkait
              </label>
              <select
                id="dsc-inv"
                value={activeInvoice?.id ?? ''}
                onChange={(e) => setInvoiceId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {openInvoices.length === 0 ? (
                  <option value="">Tidak ada tagihan belum lunas</option>
                ) : (
                  openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · Sisa {formatRupiah(inv.outstandingAmount)}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="dsc-type" className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Diskon / Beasiswa
              </label>
              <select
                id="dsc-type"
                value={discountTypeId}
                onChange={(e) => setDiscountTypeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.discountTypes.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name} ({dt.calcType === 'percentage' ? `${dt.value}%` : formatRupiah(dt.value)})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="dsc-reason" className="block text-xs font-medium text-slate-700 mb-1">
                Alasan Pengajuan
              </label>
              <input
                id="dsc-reason"
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Misal: Anak kedua aktif di yayasan / keringanan ekonomi"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="dsc-doc" className="block text-xs font-medium text-slate-700 mb-1">
                Dokumen Pendukung
              </label>
              <input
                id="dsc-doc"
                type="text"
                value={supportingDocNote}
                onChange={(e) => setSupportingDocNote(e.target.value)}
                placeholder="KK / Surat Keterangan"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={!activeInvoice}
              className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              Kirim Pengajuan
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {rejectId && (
        <form onSubmit={handleConfirmReject} className="bg-red-50 border border-red-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-red-900">Tolak Pengajuan Diskon</h3>
          <div>
            <label htmlFor="dsc-reject-note" className="block text-xs font-medium text-red-800 mb-1">
              Alasan Penolakan (Wajib)
            </label>
            <input
              id="dsc-reject-note"
              type="text"
              required
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="Tuliskan alasan penolakan"
              className="w-full px-3 py-2 text-sm border border-red-300 rounded-md bg-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md">
              Simpan Penolakan
            </button>
            <button
              type="button"
              onClick={() => setRejectId(null)}
              className="px-3.5 py-1.5 text-xs font-medium border border-red-300 text-red-800 rounded-md bg-white"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Applications Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Daftar Pengajuan Diskon & Beasiswa ({scopedApps.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">No. Pengajuan</th>
                <th className="text-left py-2.5 px-4 font-medium">Siswa & Tagihan</th>
                <th className="text-left py-2.5 px-4 font-medium">Jenis & Alasan</th>
                <th className="text-right py-2.5 px-4 font-medium">Potongan</th>
                <th className="text-left py-2.5 px-4 font-medium">Tahap Saat Ini</th>
                <th className="text-right py-2.5 px-4 font-medium">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedApps.map((app) => {
                const stu = state.students.find((s) => s.id === app.studentId);
                const unit = state.units.find((u) => u.id === app.unitId);
                const inv = state.invoices.find((i) => i.id === app.invoiceId);
                const dtype = state.discountTypes.find((d) => d.id === app.discountTypeId);
                const canAct = canUserActOnStage(app.stage, app.unitId);

                return (
                  <tr key={app.id} className="hover:bg-slate-50 align-top">
                    <td className="py-3 px-4">
                      <p className="font-mono font-medium text-slate-900">{app.applicationNumber}</p>
                      <p className="font-mono text-slate-500">{formatDateId(app.createdAt)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                      <p className="text-slate-500">
                        {unit?.unitCode} · <span className="font-mono">{inv?.invoiceNumber}</span>
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-medium text-slate-800">{dtype?.name ?? '-'}</p>
                      <p className="text-slate-600 mt-0.5">{app.reason}</p>
                      {app.approvals.length > 0 && (
                        <p className="text-slate-500 mt-1">
                          Riwayat: {app.approvals.map((a) => `${a.approverName} (${a.decision})`).join(' → ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                      {formatRupiah(app.computedDiscountAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={app.stage} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canAct ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApprove(app.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectId(app.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 rounded hover:bg-red-50"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
