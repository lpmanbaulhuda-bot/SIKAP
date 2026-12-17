import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { createEducationUnit } from '../../domain/sikapEngine';
import { StatusText } from '../StatusText';

export const MasterFoundationView: React.FC = () => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [showForm, setShowForm] = useState(false);

  if (!activeContext) return null;
  const isAdmin = activeContext.role === 'administrator';

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      createEducationUnit(s, ctx, { unitCode, unitName, address, phone, principalName })
    );
    if (res.ok) {
      showFeedback('success', `Unit pendidikan ${res.data?.unitName} berhasil ditambahkan.`);
      setUnitCode('');
      setUnitName('');
      setAddress('');
      setPhone('');
      setPrincipalName('');
      setShowForm(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Foundation Header Info */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {state.foundation.name}
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Kode: <span className="font-mono">{state.foundation.code}</span> · Ketua Yayasan: {state.foundation.chairmanName}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Unit Pendidikan
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-xs">
          <div>
            <p className="text-slate-500">Alamat Pusat</p>
            <p className="text-slate-900 font-medium mt-0.5">{state.foundation.address}</p>
          </div>
          <div>
            <p className="text-slate-500">Kontak Resmi</p>
            <p className="text-slate-900 font-medium mt-0.5">{state.foundation.phone} · {state.foundation.email}</p>
          </div>
          <div>
            <p className="text-slate-500">Tahun Ajaran Aktif</p>
            <p className="text-slate-900 font-medium mt-0.5">
              {state.academicYears.find((a) => a.isActive)?.yearName ?? '-'}
            </p>
          </div>
        </div>
      </section>

      {/* Add Unit Form */}
      {showForm && isAdmin && (
        <form onSubmit={handleAddUnit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Registrasi Unit Pendidikan Baru
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="unit-code" className="block text-xs font-medium text-slate-700 mb-1">
                Kode Unit (unik)
              </label>
              <input
                id="unit-code"
                type="text"
                required
                placeholder="Misal: MTS"
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="unit-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Unit Pendidikan
              </label>
              <input
                id="unit-name"
                type="text"
                required
                placeholder="Misal: MTs Manbaul Huda"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="unit-principal" className="block text-xs font-medium text-slate-700 mb-1">
                Kepala / Penanggung Jawab
              </label>
              <input
                id="unit-principal"
                type="text"
                placeholder="Nama Kepala Unit"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="unit-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Telepon Unit
              </label>
              <input
                id="unit-phone"
                type="text"
                placeholder="031-..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="unit-addr" className="block text-xs font-medium text-slate-700 mb-1">
                Alamat / Gedung
              </label>
              <input
                id="unit-addr"
                type="text"
                placeholder="Lokasi gedung unit"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
            >
              Simpan Unit
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Units Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Daftar Unit Pendidikan ({state.units.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">Kode</th>
                <th className="text-left py-2.5 px-4 font-medium">Nama Unit</th>
                <th className="text-left py-2.5 px-4 font-medium">Kepala / Penanggung Jawab</th>
                <th className="text-left py-2.5 px-4 font-medium">Kelas Aktif</th>
                <th className="text-left py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.units.map((u) => {
                const classCount = state.classes.filter((c) => c.unitId === u.id).length;
                const stuCount = state.students.filter((s) => s.unitId === u.id && s.status === 'active').length;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{u.unitCode}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{u.unitName}</p>
                      <p className="text-slate-500">{u.address}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{u.principalName}</td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {classCount} kelas · {stuCount} siswa
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={u.status} />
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
