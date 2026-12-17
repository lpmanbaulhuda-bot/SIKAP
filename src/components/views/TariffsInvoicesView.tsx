import React, { useState } from 'react';
import { BellRing, FilePlus2, Plus } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { formatDateId, formatRupiah } from '../../domain/formatters';
import {
  createFeeTariff,
  generateInvoicesForScope,
  getScopedInvoices,
  getScopedUnits,
  sendClassPaymentReminder,
} from '../../domain/sikapEngine';
import { BillingPeriod } from '../../domain/types';
import { StatusText } from '../StatusText';

export const TariffsInvoicesView: React.FC = () => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [tab, setTab] = useState<'invoices' | 'tariffs'>('invoices');
  const [statusFilter, setStatusFilter] = useState('all');

  // Generate invoice form
  const [showGen, setShowGen] = useState(false);
  const [genUnitId, setGenUnitId] = useState('unit-mi');
  const [genClassId, setGenClassId] = useState('');
  const [selectedTariffIds, setSelectedTariffIds] = useState<string[]>(['trf-mi4-spp']);
  const [periodLabel, setPeriodLabel] = useState('Januari 2027');
  const [dueDate, setDueDate] = useState('2027-01-10');

  // New tariff form
  const [showTariffForm, setShowTariffForm] = useState(false);
  const [trfUnitId, setTrfUnitId] = useState('unit-mi');
  const [trfLevelId, setTrfLevelId] = useState('lvl-mi-4');
  const [trfComponentId, setTrfComponentId] = useState('fc-mi-spp');
  const [trfAmount, setTrfAmount] = useState('250000');
  const [trfPeriod, setTrfPeriod] = useState<BillingPeriod>('monthly');

  if (!activeContext) return null;

  const canManage = activeContext.role === 'administrator' || activeContext.role === 'bendahara_yayasan';
  const canRemind =
    activeContext.role === 'wali_kelas' ||
    activeContext.role === 'bendahara_unit' ||
    activeContext.role === 'bendahara_yayasan';

  const scopedUnits = getScopedUnits(state, activeContext);
  const scopedInvoices = getScopedInvoices(state, activeContext).filter(
    (inv) => statusFilter === 'all' || inv.status === statusFilter
  );

  const unitTariffs = state.feeTariffs.filter((t) => t.unitId === genUnitId && t.isActive);
  const unitClasses = state.classes.filter((c) => c.unitId === genUnitId);

  const handleGenerateInvoices = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      generateInvoicesForScope(s, ctx, {
        unitId: genUnitId,
        classId: genClassId || undefined,
        tariffIds: selectedTariffIds,
        periodLabel,
        dueDate,
      })
    );
    if (res.ok) {
      showFeedback('success', `${res.data?.length ?? 0} tagihan periode ${periodLabel} berhasil diterbitkan.`);
      setShowGen(false);
    }
  };

  const handleAddTariff = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      createFeeTariff(s, ctx, {
        unitId: trfUnitId,
        levelId: trfLevelId,
        componentId: trfComponentId,
        amount: Number(trfAmount),
        billingPeriod: trfPeriod,
        dueDay: 10,
      })
    );
    if (res.ok) {
      showFeedback('success', 'Tarif pembayaran baru berhasil disimpan.');
      setShowTariffForm(false);
    }
  };

  const handleSendReminder = (studentId: string, invoiceId: string) => {
    const res = runEngineAction((s, ctx) =>
      sendClassPaymentReminder(s, ctx, {
        studentId,
        invoiceId,
        channel: 'whatsapp_queued',
      })
    );
    if (res.ok) {
      showFeedback('success', 'Pengingat tagihan dikirimkan ke portal orang tua dan antrean notifikasi.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Segmented View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex p-1 bg-slate-100 rounded-md border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-xs transition-colors ${
              tab === 'invoices' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Tagihan ({scopedInvoices.length})
          </button>
          {activeContext.role !== 'orang_tua' && (
            <button
              type="button"
              onClick={() => setTab('tariffs')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-xs transition-colors ${
                tab === 'tariffs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Master Tarif Unit ({state.feeTariffs.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'invoices' && canManage && (
            <button
              type="button"
              onClick={() => setShowGen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              Terbitkan Tagihan Massal
            </button>
          )}
          {tab === 'tariffs' && canManage && (
            <button
              type="button"
              onClick={() => setShowTariffForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Tarif
            </button>
          )}
        </div>
      </div>

      {/* Generate Invoice Form */}
      {tab === 'invoices' && showGen && canManage && (
        <form onSubmit={handleGenerateInvoices} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Penerbitan Tagihan Terpusat (Per Unit / Kelas)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="gen-unit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit Pendidikan
              </label>
              <select
                id="gen-unit"
                value={genUnitId}
                onChange={(e) => {
                  const uId = e.target.value;
                  setGenUnitId(uId);
                  setGenClassId('');
                  const firstTrf = state.feeTariffs.find((t) => t.unitId === uId && t.isActive);
                  setSelectedTariffIds(firstTrf ? [firstTrf.id] : []);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gen-class" className="block text-xs font-medium text-slate-700 mb-1">
                Kelas (Opsional)
              </label>
              <select
                id="gen-class"
                value={genClassId}
                onChange={(e) => setGenClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="">Seluruh Kelas di Unit Ini</option>
                {unitClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.className}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gen-period" className="block text-xs font-medium text-slate-700 mb-1">
                Periode Tagihan
              </label>
              <input
                id="gen-period"
                type="text"
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="gen-due" className="block text-xs font-medium text-slate-700 mb-1">
                Tanggal Jatuh Tempo
              </label>
              <input
                id="gen-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">Komponen Tarif yang Ditagihkan</p>
            <div className="flex flex-wrap gap-3">
              {unitTariffs.map((t) => {
                const comp = state.feeComponents.find((c) => c.id === t.componentId);
                const checked = selectedTariffIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className="inline-flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-md text-xs cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedTariffIds((prev) =>
                          e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)
                        );
                      }}
                    />
                    <span>
                      {comp?.componentName ?? t.id} · <strong className="font-mono">{formatRupiah(t.amount)}</strong>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800">
              Terbitkan Tagihan
            </button>
            <button
              type="button"
              onClick={() => setShowGen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Invoices Table */}
      {tab === 'invoices' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">Tagihan Pendidikan Terpusat</h2>
            <div>
              <label htmlFor="inv-status-filter" className="sr-only">
                Filter status tagihan
              </label>
              <select
                id="inv-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="all">Semua Status</option>
                <option value="issued">Terbit</option>
                <option value="partial">Cicilan Sebagian</option>
                <option value="overdue">Jatuh Tempo</option>
                <option value="paid">Lunas</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">No. Tagihan & Periode</th>
                  <th className="text-left py-2.5 px-4 font-medium">Siswa & Unit</th>
                  <th className="text-left py-2.5 px-4 font-medium">Jatuh Tempo</th>
                  <th className="text-right py-2.5 px-4 font-medium">Bruto</th>
                  <th className="text-right py-2.5 px-4 font-medium">Potongan</th>
                  <th className="text-right py-2.5 px-4 font-medium">Dibayar</th>
                  <th className="text-right py-2.5 px-4 font-medium">Sisa</th>
                  <th className="text-left py-2.5 px-4 font-medium">Status</th>
                  {canRemind && <th className="text-right py-2.5 px-4 font-medium">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedInvoices.map((inv) => {
                  const stu = state.students.find((s) => s.id === inv.studentId);
                  const unit = state.units.find((u) => u.id === inv.unitId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-mono font-medium text-slate-900">{inv.invoiceNumber}</p>
                        <p className="text-slate-500">{inv.periodLabel}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{stu?.fullName ?? '-'}</p>
                        <p className="text-slate-500">{unit?.unitCode ?? '-'}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{formatDateId(inv.dueDate)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(inv.grossAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {formatRupiah(inv.discountAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(inv.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(inv.outstandingAmount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={inv.status} />
                      </td>
                      {canRemind && (
                        <td className="py-3 px-4 text-right">
                          {inv.outstandingAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSendReminder(inv.studentId, inv.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded hover:bg-slate-100 text-slate-700"
                            >
                              <BellRing className="w-3 h-3" aria-hidden="true" />
                              Ingatkan
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Tariff Form */}
      {tab === 'tariffs' && showTariffForm && canManage && (
        <form onSubmit={handleAddTariff} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">Konfigurasi Tarif Baru</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="trf-unit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit
              </label>
              <select
                id="trf-unit"
                value={trfUnitId}
                onChange={(e) => {
                  const uId = e.target.value;
                  setTrfUnitId(uId);
                  const lvl = state.levels.find((l) => l.unitId === uId);
                  if (lvl) setTrfLevelId(lvl.id);
                  const cmp = state.feeComponents.find((c) => c.unitId === uId);
                  if (cmp) setTrfComponentId(cmp.id);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="trf-level" className="block text-xs font-medium text-slate-700 mb-1">
                Jenjang / Level
              </label>
              <select
                id="trf-level"
                value={trfLevelId}
                onChange={(e) => setTrfLevelId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.levels
                  .filter((l) => l.unitId === trfUnitId)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.levelName}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="trf-comp" className="block text-xs font-medium text-slate-700 mb-1">
                Komponen Biaya
              </label>
              <select
                id="trf-comp"
                value={trfComponentId}
                onChange={(e) => setTrfComponentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.feeComponents
                  .filter((c) => c.unitId === trfUnitId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.componentName}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="trf-period" className="block text-xs font-medium text-slate-700 mb-1">
                Periode
              </label>
              <select
                id="trf-period"
                value={trfPeriod}
                onChange={(e) => setTrfPeriod(e.target.value as BillingPeriod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="monthly">Bulanan</option>
                <option value="semesterly">Semesteran</option>
                <option value="yearly">Tahunan</option>
                <option value="one_time">Sekali Bayar</option>
                <option value="incidental">Insidental</option>
              </select>
            </div>
            <div>
              <label htmlFor="trf-amount" className="block text-xs font-medium text-slate-700 mb-1">
                Nominal (Rp)
              </label>
              <input
                id="trf-amount"
                type="number"
                min={1000}
                step={500}
                required
                value={trfAmount}
                onChange={(e) => setTrfAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800">
              Simpan Tarif
            </button>
            <button
              type="button"
              onClick={() => setShowTariffForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Tariffs Table */}
      {tab === 'tariffs' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Konfigurasi Tarif Pembayaran per Unit & Jenjang
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">Unit</th>
                  <th className="text-left py-2.5 px-4 font-medium">Jenjang</th>
                  <th className="text-left py-2.5 px-4 font-medium">Komponen Biaya</th>
                  <th className="text-left py-2.5 px-4 font-medium">Periode</th>
                  <th className="text-right py-2.5 px-4 font-medium">Nominal Tarif</th>
                  <th className="text-left py-2.5 px-4 font-medium">Masa Berlaku</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.feeTariffs
                  .filter((t) => scopedUnits.some((u) => u.id === t.unitId))
                  .map((t) => {
                    const u = state.units.find((x) => x.id === t.unitId);
                    const lvl = state.levels.find((l) => l.id === t.levelId);
                    const comp = state.feeComponents.find((c) => c.id === t.componentId);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-medium text-slate-900">{u?.unitCode ?? '-'}</td>
                        <td className="py-3 px-4 text-slate-700">{lvl?.levelName ?? '-'}</td>
                        <td className="py-3 px-4 text-slate-900">{comp?.componentName ?? '-'}</td>
                        <td className="py-3 px-4 text-slate-600">{t.billingPeriod}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatRupiah(t.amount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {formatDateId(t.effectiveFrom)} s/d {formatDateId(t.effectiveUntil)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
