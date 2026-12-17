import React, { useState } from 'react';
import { Check, Plus, Send, X } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { formatDateId, formatDateTimeId, formatRupiah } from '../../domain/formatters';
import {
  createAndApproveExpense,
  createUnitCashRemittance,
  verifyUnitCashRemittance,
} from '../../domain/sikapEngine';
import { StatusText } from '../StatusText';

interface CashJournalViewProps {
  mode: 'kas_setoran' | 'pengeluaran_jurnal';
}

export const CashJournalView: React.FC<CashJournalViewProps> = ({ mode }) => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [selectedPayIds, setSelectedPayIds] = useState<string[]>([]);
  const [toAccountId, setToAccountId] = useState('acc-kas-pusat');
  const [remitNotes, setRemitNotes] = useState('');

  // Expense form
  const [expAccId, setExpAccId] = useState('acc-kas-pusat');
  const [expCat, setExpCat] = useState('Operasional Pendidikan');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expProof, setExpProof] = useState('');

  if (!activeContext) return null;

  const isUnitTreasurer = activeContext.role === 'bendahara_unit';
  const isFoundationTreasurer = activeContext.role === 'bendahara_yayasan';

  const visibleAccounts = state.financialAccounts.filter(
    (a) =>
      activeContext.role === 'administrator' ||
      activeContext.role === 'bendahara_yayasan' ||
      a.unitId === activeContext.unitId
  );

  const unremittedCashPayments = isUnitTreasurer
    ? state.payments.filter(
        (p) =>
          p.unitId === activeContext.unitId &&
          p.paymentMethod === 'cash_counter' &&
          p.verificationStatus === 'posted' &&
          !p.remittanceId &&
          p.amount > 0
      )
    : [];

  const visibleRemittances = state.remittances.filter(
    (r) =>
      activeContext.role === 'administrator' ||
      activeContext.role === 'bendahara_yayasan' ||
      r.unitId === activeContext.unitId
  );

  const centralAccounts = state.financialAccounts.filter(
    (a) => a.accountType === 'cash_central' || a.accountType === 'bank_central'
  );

  const handleSubmitRemittance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContext.unitId) return;
    const res = runEngineAction((s, ctx) =>
      createUnitCashRemittance(s, ctx, {
        unitId: activeContext.unitId!,
        paymentIds: selectedPayIds,
        toAccountId,
        notes: remitNotes,
      })
    );
    if (res.ok && res.data) {
      showFeedback(
        'success',
        `Setoran kas unit ${res.data.remittanceNumber} (${formatRupiah(res.data.amount)}) dikirim ke Bendahara Yayasan.`
      );
      setSelectedPayIds([]);
      setRemitNotes('');
    }
  };

  const handleVerifyRemittance = (remittanceId: string, decision: 'verify' | 'reject') => {
    const res = runEngineAction((s, ctx) =>
      verifyUnitCashRemittance(s, ctx, { remittanceId, decision })
    );
    if (res.ok) {
      showFeedback(
        'success',
        decision === 'verify'
          ? 'Setoran kas diverifikasi. Saldo kas loket dipindahkan ke kas pusat tanpa menambah pendapatan ganda.'
          : 'Setoran kas ditolak.'
      );
    }
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      createAndApproveExpense(s, ctx, {
        financialAccountId: expAccId,
        categoryName: expCat,
        description: expDesc,
        amount: Number(expAmount),
        proofNote: expProof,
      })
    );
    if (res.ok && res.data) {
      showFeedback('success', `Pengeluaran ${res.data.expenseNumber} berhasil dibukukan dan dijurnal.`);
      setExpDesc('');
      setExpAmount('');
      setExpProof('');
    }
  };

  if (mode === 'kas_setoran') {
    return (
      <div className="space-y-6">
        {/* Financial Accounts Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleAccounts.map((acc) => (
            <div key={acc.id} className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="font-mono text-xs text-slate-500">{acc.accountCode}</p>
              <p className="text-sm font-semibold text-slate-900 mt-1">{acc.accountName}</p>
              <p className="font-mono text-xl font-semibold text-slate-900 mt-3 tabular-nums">
                {formatRupiah(acc.balance)}
              </p>
            </div>
          ))}
        </section>

        {/* Bendahara Unit Remittance Form */}
        {isUnitTreasurer && (
          <form onSubmit={handleSubmitRemittance} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Buat Setoran Kas Loket Unit ke Yayasan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lampirkan rincian transaksi tunai asal agar perpindahan kas tidak dicatat sebagai pendapatan ganda.
              </p>
            </div>

            {unremittedCashPayments.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Seluruh transaksi tunai loket unit ini telah disetorkan ke Yayasan.
              </p>
            ) : (
              <>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {unremittedCashPayments.map((p) => {
                    const stu = state.students.find((s) => s.id === p.studentId);
                    const checked = selectedPayIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs cursor-pointer hover:bg-slate-50">
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedPayIds((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                              );
                            }}
                          />
                          <span className="font-mono font-medium text-slate-900">{p.paymentNumber}</span>
                          <span className="text-slate-700">{stu?.fullName}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatRupiah(p.amount)}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="rem-to" className="block text-xs font-medium text-slate-700 mb-1">
                      Akun Kas / Bank Tujuan Yayasan
                    </label>
                    <select
                      id="rem-to"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {centralAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.accountName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rem-notes" className="block text-xs font-medium text-slate-700 mb-1">
                      Catatan Serah Terima
                    </label>
                    <input
                      id="rem-notes"
                      type="text"
                      value={remitNotes}
                      onChange={(e) => setRemitNotes(e.target.value)}
                      placeholder="Setoran tunai loket"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={selectedPayIds.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Kirim Daftar Setoran ({selectedPayIds.length} transaksi)
                </button>
              </>
            )}
          </form>
        )}

        {/* Remittances Table */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Riwayat & Rekonsiliasi Setoran Kas Unit ({visibleRemittances.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium">No. Setoran & Tanggal</th>
                  <th className="text-left py-2.5 px-4 font-medium">Unit Asal & Tujuan</th>
                  <th className="text-left py-2.5 px-4 font-medium">Rincian</th>
                  <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                  <th className="text-left py-2.5 px-4 font-medium">Status</th>
                  {isFoundationTreasurer && <th className="text-right py-2.5 px-4 font-medium">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRemittances.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Belum ada pengajuan setoran kas loket unit.
                    </td>
                  </tr>
                ) : (
                  visibleRemittances.map((rem) => {
                    const u = state.units.find((x) => x.id === rem.unitId);
                    const toAcc = state.financialAccounts.find((a) => a.id === rem.toAccountId);
                    return (
                      <tr key={rem.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-mono font-medium text-slate-900">{rem.remittanceNumber}</p>
                          <p className="font-mono text-slate-500">{formatDateTimeId(rem.submittedAt)}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{u?.unitName ?? '-'}</p>
                          <p className="text-slate-500">Ke: {toAcc?.accountName ?? '-'}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {rem.paymentIds.length} transaksi tunai · {rem.submittedBy}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {formatRupiah(rem.amount)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText status={rem.status} />
                        </td>
                        {isFoundationTreasurer && (
                          <td className="py-3 px-4 text-right">
                            {rem.status === 'pending' && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleVerifyRemittance(rem.id, 'verify')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                                >
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  Verifikasi
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyRemittance(rem.id, 'reject')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 rounded hover:bg-red-50"
                                >
                                  <X className="w-3 h-3" aria-hidden="true" />
                                  Tolak
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // mode === 'pengeluaran_jurnal'
  return (
    <div className="space-y-6">
      {isFoundationTreasurer && (
        <form onSubmit={handleCreateExpense} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-900">Catat Pengeluaran Operasional</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="exp-acc" className="block text-xs font-medium text-slate-700 mb-1">
                Sumber Kas / Bank
              </label>
              <select
                id="exp-acc"
                value={expAccId}
                onChange={(e) => setExpAccId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {centralAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountName} ({formatRupiah(a.balance)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-cat" className="block text-xs font-medium text-slate-700 mb-1">
                Kategori
              </label>
              <input
                id="exp-cat"
                type="text"
                required
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="exp-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Uraian Pengeluaran
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Keperluan operasional"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="exp-amt" className="block text-xs font-medium text-slate-700 mb-1">
                Nominal (Rp)
              </label>
              <input
                id="exp-amt"
                type="number"
                min={1000}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label htmlFor="exp-proof" className="block text-xs font-medium text-slate-700 mb-1">
                Bukti / Nota
              </label>
              <input
                id="exp-proof"
                type="text"
                value={expProof}
                onChange={(e) => setExpProof(e.target.value)}
                placeholder="Nomor nota"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800">
            Bukukan Pengeluaran & Jurnal
          </button>
        </form>
      )}

      {/* Expenses List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Daftar Pengeluaran ({state.expenses.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">No. Bukti & Tanggal</th>
                <th className="text-left py-2.5 px-4 font-medium">Kategori & Uraian</th>
                <th className="text-left py-2.5 px-4 font-medium">Bukti</th>
                <th className="text-right py-2.5 px-4 font-medium">Nominal</th>
                <th className="text-left py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-3 px-4">
                    <p className="font-mono font-medium text-slate-900">{exp.expenseNumber}</p>
                    <p className="font-mono text-slate-500">{formatDateId(exp.expenseDate)}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{exp.categoryName}</p>
                    <p className="text-slate-600">{exp.description}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{exp.proofNote || '-'}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-red-700">
                    {formatRupiah(exp.amount)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={exp.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Double-Entry Journal */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Jurnal Umum Debit-Kredit ({state.journalEntries.length} Entri)
          </h3>
        </div>
        <div className="divide-y divide-slate-200">
          {state.journalEntries.map((jrn) => (
            <div key={jrn.id} className="p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold text-slate-900">
                  {jrn.entryNumber} · {formatDateId(jrn.entryDate)}
                </span>
                <span className="text-slate-600">{jrn.description}</span>
              </div>
              <table className="w-full border border-slate-200 rounded">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="text-left py-1.5 px-3 font-medium">Kode</th>
                    <th className="text-left py-1.5 px-3 font-medium">Nama Akun</th>
                    <th className="text-right py-1.5 px-3 font-medium">Debit</th>
                    <th className="text-right py-1.5 px-3 font-medium">Kredit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {jrn.lines.map((ln) => (
                    <tr key={ln.id}>
                      <td className="py-1.5 px-3 font-mono text-slate-700">{ln.accountCode}</td>
                      <td className="py-1.5 px-3 text-slate-900">{ln.accountName}</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {ln.debit > 0 ? formatRupiah(ln.debit) : '-'}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {ln.credit > 0 ? formatRupiah(ln.credit) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
