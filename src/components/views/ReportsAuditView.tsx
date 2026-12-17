import React, { useRef, useState } from 'react';
import { Download, Printer, Upload } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { exportRowsToCsv, formatDateId, formatDateTimeId, formatRupiah } from '../../domain/formatters';
import {
  computeDashboardSummary,
  getScopedInvoices,
  getScopedPayments,
  getScopedUnits,
  reconcileSavingsPerUnit,
  validateAndRestoreBackup,
} from '../../domain/sikapEngine';
import { StatusText } from '../StatusText';

interface ReportsAuditViewProps {
  mode: 'laporan' | 'audit_pengaturan';
}

export const ReportsAuditView: React.FC<ReportsAuditViewProps> = ({ mode }) => {
  const { state, activeContext, showFeedback } = useSikap();
  const [unitFilter, setUnitFilter] = useState('all');
  const [reportType, setReportType] = useState<'konsolidasi' | 'pembayaran' | 'tunggakan' | 'tabungan'>('konsolidasi');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  if (!activeContext) return null;

  const scopedUnits = getScopedUnits(state, activeContext);
  const summary = computeDashboardSummary(state, activeContext);
  const scopedPayments = getScopedPayments(state, activeContext).filter(
    (p) => unitFilter === 'all' || p.unitId === unitFilter
  );
  const scopedArrears = getScopedInvoices(state, activeContext).filter(
    (i) => i.outstandingAmount > 0 && i.status !== 'cancelled' && (unitFilter === 'all' || i.unitId === unitFilter)
  );
  const savingsRecon = reconcileSavingsPerUnit(state).filter(
    (r) => scopedUnits.some((u) => u.id === r.unitId) && (unitFilter === 'all' || r.unitId === unitFilter)
  );

  const handleExportReport = () => {
    if (reportType === 'konsolidasi') {
      exportRowsToCsv(
        'laporan-konsolidasi-sikap.csv',
        ['Kode Unit', 'Nama Unit', 'Tagihan Bersih', 'Pembayaran Diterima', 'Tunggakan', 'Kewajiban Tabungan', 'Kas Loket'],
        summary.unitBreakdown.map((u) => [
          u.unitCode,
          u.unitName,
          u.netInvoiced,
          u.collected,
          u.outstanding,
          u.savingsLiability,
          u.counterCash,
        ])
      );
    } else if (reportType === 'pembayaran') {
      exportRowsToCsv(
        'laporan-pembayaran-sikap.csv',
        ['No Transaksi', 'Tanggal', 'Siswa', 'Unit', 'Metode', 'Nominal', 'Status'],
        scopedPayments.map((p) => {
          const stu = state.students.find((s) => s.id === p.studentId);
          const u = state.units.find((x) => x.id === p.unitId);
          return [p.paymentNumber, formatDateId(p.paymentDate), stu?.fullName ?? '', u?.unitCode ?? '', p.paymentMethod, p.amount, p.verificationStatus];
        })
      );
    } else if (reportType === 'tunggakan') {
      exportRowsToCsv(
        'laporan-tunggakan-sikap.csv',
        ['No Tagihan', 'Siswa', 'Unit', 'Periode', 'Jatuh Tempo', 'Neto', 'Dibayar', 'Sisa Tunggakan'],
        scopedArrears.map((i) => {
          const stu = state.students.find((s) => s.id === i.studentId);
          const u = state.units.find((x) => x.id === i.unitId);
          return [i.invoiceNumber, stu?.fullName ?? '', u?.unitCode ?? '', i.periodLabel, formatDateId(i.dueDate), i.netAmount, i.paidAmount, i.outstandingAmount];
        })
      );
    } else {
      exportRowsToCsv(
        'laporan-tabungan-unit-sikap.csv',
        ['Unit', 'Saldo Ledger', 'Saldo Ringkasan', 'Kas Pendukung', 'Status'],
        savingsRecon.map((r) => [r.unitName, r.ledgerSum, r.cachedBalanceSum, r.fundCashBalance, r.isMatched ? 'Cocok' : 'Selisih'])
      );
    }
    showFeedback('success', 'Laporan CSV/Excel berhasil diunduh.');
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sikap-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showFeedback('success', 'Backup database JSON berhasil diunduh.');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = validateAndRestoreBackup(text);
    if (res.ok) {
      window.localStorage.setItem('sikap_manbaul_huda_state_v1', JSON.stringify(res.state));
      showFeedback('success', 'Backup JSON valid. Memuat ulang data hasil pemulihan...');
      window.setTimeout(() => window.location.reload(), 600);
    } else {
      showFeedback('error', res.error);
    }
    e.target.value = '';
  };

  if (mode === 'laporan') {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex p-1 bg-slate-100 rounded-md border border-slate-200">
              {(
                [
                  ['konsolidasi', 'Konsolidasi'],
                  ['pembayaran', 'Pembayaran'],
                  ['tunggakan', 'Tunggakan'],
                  ['tabungan', 'Tabungan Unit'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setReportType(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xs ${
                    reportType === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="rep-unit" className="sr-only">
                Filter unit laporan
              </label>
              <select
                id="rep-unit"
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="all">Semua Unit Terotorisasi</option>
                {scopedUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Ekspor Excel/CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Cetak / PDF
            </button>
          </div>
        </div>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {reportType === 'konsolidasi' && 'Laporan Konsolidasi Keuangan Yayasan'}
              {reportType === 'pembayaran' && 'Laporan Transaksi Pembayaran Pendidikan'}
              {reportType === 'tunggakan' && 'Laporan Tunggakan Siswa'}
              {reportType === 'tabungan' && 'Laporan Kewajiban Tabungan per Unit'}
            </h2>
          </div>

          <div className="overflow-x-auto">
            {reportType === 'konsolidasi' && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2.5 px-4 font-medium">Unit Pendidikan</th>
                    <th className="text-right py-2.5 px-4 font-medium">Tagihan Bersih</th>
                    <th className="text-right py-2.5 px-4 font-medium">Penerimaan</th>
                    <th className="text-right py-2.5 px-4 font-medium">Tunggakan</th>
                    <th className="text-right py-2.5 px-4 font-medium">Kas Loket</th>
                    <th className="text-right py-2.5 px-4 font-medium">Kewajiban Tabungan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.unitBreakdown
                    .filter((u) => unitFilter === 'all' || u.unitId === unitFilter)
                    .map((u) => (
                      <tr key={u.unitId}>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {u.unitCode} · {u.unitName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(u.netInvoiced)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {formatRupiah(u.collected)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                          {formatRupiah(u.outstanding)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(u.counterCash)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(u.savingsLiability)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {reportType === 'pembayaran' && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2.5 px-4 font-medium">No. Transaksi</th>
                    <th className="text-left py-2.5 px-4 font-medium">Tanggal</th>
                    <th className="text-left py-2.5 px-4 font-medium">Siswa & Unit</th>
                    <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                    <th className="text-left py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedPayments.map((p) => {
                    const stu = state.students.find((s) => s.id === p.studentId);
                    const u = state.units.find((x) => x.id === p.unitId);
                    return (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono text-slate-900">{p.paymentNumber}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{formatDateId(p.paymentDate)}</td>
                        <td className="py-3 px-4">
                          {stu?.fullName} · {u?.unitCode}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatRupiah(p.amount)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={p.verificationStatus} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {reportType === 'tunggakan' && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2.5 px-4 font-medium">No. Tagihan</th>
                    <th className="text-left py-2.5 px-4 font-medium">Siswa & Unit</th>
                    <th className="text-left py-2.5 px-4 font-medium">Periode & Jatuh Tempo</th>
                    <th className="text-right py-2.5 px-4 font-medium">Sisa Tunggakan</th>
                    <th className="text-left py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedArrears.map((inv) => {
                    const stu = state.students.find((s) => s.id === inv.studentId);
                    const u = state.units.find((x) => x.id === inv.unitId);
                    return (
                      <tr key={inv.id}>
                        <td className="py-3 px-4 font-mono text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4">
                          {stu?.fullName} · {u?.unitCode}
                        </td>
                        <td className="py-3 px-4">
                          {inv.periodLabel} · <span className="font-mono">{formatDateId(inv.dueDate)}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-red-700">
                          {formatRupiah(inv.outstandingAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={inv.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {reportType === 'tabungan' && (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2.5 px-4 font-medium">Unit Pengelola</th>
                    <th className="text-right py-2.5 px-4 font-medium">Saldo Ledger</th>
                    <th className="text-right py-2.5 px-4 font-medium">Saldo Ringkasan</th>
                    <th className="text-right py-2.5 px-4 font-medium">Kas Dana Tabungan</th>
                    <th className="text-left py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savingsRecon.map((r) => (
                    <tr key={r.unitId}>
                      <td className="py-3 px-4 font-medium text-slate-900">{r.unitName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(r.ledgerSum)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(r.cachedBalanceSum)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatRupiah(r.fundCashBalance)}</td>
                      <td className="py-3 px-4">
                        <StatusText status={r.isMatched ? 'verified' : 'overdue'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    );
  }

  // mode === 'audit_pengaturan'
  const scopedAuditLogs = state.auditLogs.filter(
    (log) =>
      activeContext.role === 'administrator' ||
      activeContext.role === 'bendahara_yayasan' ||
      log.unitId === activeContext.unitId ||
      log.actorName === activeContext.displayName
  );

  return (
    <div className="space-y-6">
      {activeContext.role === 'administrator' && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Backup & Pemulihan Database
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh salinan data lengkap SIKAP atau pulihkan dari arsip JSON terverifikasi.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Unduh Backup JSON
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreBackup}
              className="hidden"
              aria-label="Pilih file backup JSON"
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Restore Backup
            </button>
          </div>
        </section>
      )}

      {/* Notifications Log */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Riwayat Notifikasi Sistem ({state.notifications.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {state.notifications.slice(0, 8).map((n) => (
            <div key={n.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium text-slate-900">{n.title}</p>
                <p className="text-slate-600 mt-0.5">{n.message}</p>
              </div>
              <span className="font-mono text-slate-500">
                {n.channel} · {formatDateTimeId(n.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Immutable Audit Trail */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Jejak Audit Keuangan & Administrasi ({scopedAuditLogs.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">Waktu</th>
                <th className="text-left py-2.5 px-4 font-medium">Pengguna & Peran</th>
                <th className="text-left py-2.5 px-4 font-medium">Aksi</th>
                <th className="text-left py-2.5 px-4 font-medium">Ringkasan Perubahan</th>
                <th className="text-left py-2.5 px-4 font-medium">Referensi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedAuditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {formatDateTimeId(log.timestamp)}
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-medium text-slate-900">{log.actorName}</p>
                    <p className="text-slate-500">{log.actorRole}</p>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-800">{log.action}</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {log.beforeSummary ? `${log.beforeSummary} → ` : ''}
                    {log.afterSummary ?? '-'}
                    {log.reason ? ` (Alasan: ${log.reason})` : ''}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{log.correlationId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
