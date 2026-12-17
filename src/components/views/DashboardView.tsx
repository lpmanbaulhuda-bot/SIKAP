import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { computeDashboardSummary, getScopedInvoices, getScopedPayments } from '../../domain/sikapEngine';
import { formatDateId, formatRupiah } from '../../domain/formatters';
import { StatusText } from '../StatusText';

export const DashboardView: React.FC = () => {
  const { state, activeContext, setActiveModule } = useSikap();
  if (!activeContext) return null;

  const summary = computeDashboardSummary(state, activeContext);
  const recentPayments = getScopedPayments(state, activeContext).slice(0, 5);
  const openInvoices = getScopedInvoices(state, activeContext)
    .filter((i) => i.outstandingAmount > 0 && i.status !== 'cancelled')
    .slice(0, 5);

  const maxChartVal = Math.max(
    1,
    ...summary.unitBreakdown.map((u) => Math.max(u.netInvoiced, u.collected, u.savingsLiability))
  );

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <section aria-label="Ringkasan indikator keuangan" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Pembayaran Diterima</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatRupiah(summary.totalCollectedEducation)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            Pelunasan {summary.collectionRatePercent}% dari {formatRupiah(summary.totalNetInvoiced)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Tunggakan Aktif</p>
          <p className="font-mono text-2xl font-semibold text-red-700 mt-1.5 tabular-nums">
            {formatRupiah(summary.totalOutstanding)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            Potongan disetujui: <span className="font-mono">{formatRupiah(summary.totalDiscountApproved)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Kewajiban Tabungan Siswa</p>
          <p className="font-mono text-2xl font-semibold text-emerald-700 mt-1.5 tabular-nums">
            {formatRupiah(summary.totalSavingsLiability)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            Dikelola terpisah per unit (bukan pendapatan)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">
            {activeContext.role === 'orang_tua' || activeContext.role === 'wali_kelas'
              ? 'Antrean Verifikasi & Diskon'
              : 'Kas Pusat & Kas Loket'}
          </p>
          <p className="font-mono text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {activeContext.role === 'orang_tua' || activeContext.role === 'wali_kelas'
              ? `${summary.pendingVerificationCount + summary.pendingDiscountCount} proses`
              : formatRupiah(summary.centralCashAndBankBalance + summary.unitCounterCashBalance)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            {activeContext.role === 'orang_tua' || activeContext.role === 'wali_kelas'
              ? `${summary.pendingVerificationCount} bukti bayar · ${summary.pendingDiscountCount} diskon`
              : `Kas loket unit: ${formatRupiah(summary.unitCounterCashBalance)}`}
          </p>
        </div>
      </section>

      {/* Main Split: Unit Bar Comparison + Pending Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Ringkasan Penerimaan & Kewajiban per Unit
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbandingan tagihan bersih, pembayaran diterima, dan saldo tabungan unit
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-slate-900 inline-block rounded-xs" /> Tagihan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" /> Diterima
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {summary.unitBreakdown.map((u) => {
                const invPct = Math.round((u.netInvoiced / maxChartVal) * 100);
                const colPct = Math.round((u.collected / maxChartVal) * 100);
                return (
                  <div key={u.unitId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {u.unitCode} · {u.unitName}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatRupiah(u.collected)} / {formatRupiah(u.netInvoiced)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="w-full bg-slate-100 h-2 rounded-xs overflow-hidden">
                        <div className="bg-slate-900 h-full" style={{ width: `${invPct}%` }} />
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-xs overflow-hidden">
                        <div className="bg-emerald-600 h-full" style={{ width: `${colPct}%` }} />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Tunggakan: {formatRupiah(u.outstanding)} · Tabungan: {formatRupiah(u.savingsLiability)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Tugas & Antrean Persetujuan
            </h2>

            <div className="mt-4 divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800">Verifikasi Transfer Online</p>
                  <p className="text-xs text-slate-500">Bukti transfer menunggu validasi</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">{summary.pendingVerificationCount}</span>
                  {(activeContext.role === 'bendahara_yayasan' || activeContext.role === 'orang_tua') && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveModule(
                          activeContext.role === 'bendahara_yayasan' ? 'verifikasi_online' : 'pembayaran'
                        )
                      }
                      aria-label="Buka verifikasi transfer"
                      className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      Buka <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800">Persetujuan Diskon Bertingkat</p>
                  <p className="text-xs text-slate-500">Tahap Bendahara Unit → Kepala → Yayasan</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">{summary.pendingDiscountCount}</span>
                  {activeContext.role !== 'wali_kelas' && (
                    <button
                      type="button"
                      onClick={() => setActiveModule('diskon')}
                      aria-label="Buka antrean diskon"
                      className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      Buka <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800">Permohonan Tabungan Unit</p>
                  <p className="text-xs text-slate-500">Penarikan / pemindahan dana ke tagihan</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">{summary.pendingSavingsRequestCount}</span>
                  {activeContext.role !== 'wali_kelas' && (
                    <button
                      type="button"
                      onClick={() => setActiveModule('tabungan')}
                      aria-label="Buka tabungan siswa"
                      className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      Buka <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-800">Setoran Kas Loket Unit</p>
                  <p className="text-xs text-slate-500">Perpindahan kas loket unit ke kas pusat</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">{summary.pendingRemittanceCount}</span>
                  {(activeContext.role === 'bendahara_yayasan' || activeContext.role === 'bendahara_unit') && (
                    <button
                      type="button"
                      onClick={() => setActiveModule('kas_setoran')}
                      aria-label="Buka setoran kas unit"
                      className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      Buka <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
            Menampilkan cakupan data sesuai peran aktif: {activeContext.displayName}.
          </div>
        </section>
      </div>

      {/* Bottom Tables: Open Invoices & Recent Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">Tagihan Belum Lunas</h2>
            <button
              type="button"
              onClick={() => setActiveModule('tarif_tagihan')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
            >
              Lihat Semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">No. Tagihan & Siswa</th>
                  <th className="text-left py-2.5 px-4 font-medium">Jatuh Tempo</th>
                  <th className="text-right py-2.5 px-4 font-medium">Sisa</th>
                  <th className="text-left py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      Seluruh tagihan pada cakupan ini telah lunas.
                    </td>
                  </tr>
                ) : (
                  openInvoices.map((inv) => {
                    const stu = state.students.find((s) => s.id === inv.studentId);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                          <p className="font-mono text-slate-500">{inv.invoiceNumber} · {inv.periodLabel}</p>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600">{formatDateId(inv.dueDate)}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatRupiah(inv.outstandingAmount)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusText status={inv.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">Transaksi Pembayaran Terkini</h2>
            <button
              type="button"
              onClick={() => setActiveModule('pembayaran')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
            >
              Lihat Semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">No. Transaksi & Siswa</th>
                  <th className="text-left py-2.5 px-4 font-medium">Tanggal</th>
                  <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                  <th className="text-left py-2.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPayments.map((pay) => {
                  const stu = state.students.find((s) => s.id === pay.studentId);
                  return (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                        <p className="font-mono text-slate-500">{pay.paymentNumber}</p>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{formatDateId(pay.paymentDate)}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(pay.amount)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={pay.verificationStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
