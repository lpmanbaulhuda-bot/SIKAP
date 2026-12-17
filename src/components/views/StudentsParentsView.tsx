import React, { useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import { useSikap } from '../../context/SikapContext';
import { exportRowsToCsv, parseStudentsCsv } from '../../domain/formatters';
import { createStudent, getScopedStudents, getScopedUnits, importStudentsBatch } from '../../domain/sikapEngine';
import { StatusText } from '../StatusText';

export const StudentsParentsView: React.FC = () => {
  const { state, activeContext, runEngineAction, showFeedback } = useSikap();
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [nis, setNis] = useState('');
  const [nisn, setNisn] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'L' | 'P'>('L');
  const [unitId, setUnitId] = useState('unit-mi');
  const [classId, setClassId] = useState('cls-mi-4a');
  const [parentId, setParentId] = useState('par-1');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!activeContext) return null;

  const isAdmin = activeContext.role === 'administrator';
  const scopedUnits = getScopedUnits(state, activeContext);
  const scopedStudents = getScopedStudents(state, activeContext).filter((s) => {
    const matchUnit = unitFilter === 'all' || s.unitId === unitFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q || s.fullName.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
    return matchUnit && matchSearch;
  });

  const availableClasses = state.classes.filter((c) => c.unitId === unitId);

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const res = runEngineAction((s, ctx) =>
      createStudent(s, ctx, { nis, nisn, fullName, gender, unitId, classId, parentId, relationship: 'Wali' })
    );
    if (res.ok) {
      showFeedback('success', `Siswa ${res.data?.fullName} (${res.data?.nis}) berhasil didaftarkan.`);
      setNis('');
      setNisn('');
      setFullName('');
      setShowAdd(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Unit', 'Kelas', 'Orang Tua/Wali', 'Status'];
    const rows = scopedStudents.map((s) => {
      const u = state.units.find((x) => x.id === s.unitId);
      const c = state.classes.find((x) => x.id === s.classId);
      const sg = state.studentGuardians.find((g) => g.studentId === s.id);
      const par = state.parents.find((p) => p.id === sg?.parentId);
      return [s.nis, s.nisn ?? '', s.fullName, s.gender, u?.unitCode ?? '', c?.className ?? '', par?.fullName ?? '', s.status];
    });
    exportRowsToCsv('data-siswa-sikap.csv', headers, rows);
    showFeedback('success', `Ekspor ${rows.length} data siswa berhasil diunduh.`);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseStudentsCsv(text);
    if (parsed.rows.length === 0) {
      showFeedback('error', parsed.errors[0] ?? 'File CSV tidak valid.');
      return;
    }
    const res = runEngineAction((s, ctx) => importStudentsBatch(s, ctx, parsed.rows));
    if (res.ok) {
      showFeedback(
        'success',
        `Impor selesai: ${res.data?.importedCount} siswa ditambahkan${
          res.data?.skippedErrors.length ? ` (${res.data.skippedErrors.length} dilewati)` : ''
        }.`
      );
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="student-search" className="sr-only">
              Cari siswa
            </label>
            <input
              id="student-search"
              type="search"
              placeholder="Cari nama atau NIS..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md w-56"
            />
          </div>
          <div>
            <label htmlFor="student-unit-filter" className="sr-only">
              Filter unit
            </label>
            <select
              id="student-unit-filter"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Ekspor CSV/Excel
          </button>
          {isAdmin && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
                aria-label="Pilih file CSV siswa"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Impor CSV
              </button>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Siswa
              </button>
            </>
          )}
        </div>
      </div>

      {showAdd && isAdmin && (
        <form onSubmit={handleCreateStudent} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">Pendaftaran Siswa Baru</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="stu-nis" className="block text-xs font-medium text-slate-700 mb-1">
                NIS (Unik)
              </label>
              <input
                id="stu-nis"
                type="text"
                required
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                placeholder="MI-2026-099"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="stu-nisn" className="block text-xs font-medium text-slate-700 mb-1">
                NISN (Opsional)
              </label>
              <input
                id="stu-nisn"
                type="text"
                value={nisn}
                onChange={(e) => setNisn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="stu-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap Siswa
              </label>
              <input
                id="stu-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="stu-gender" className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Kelamin
              </label>
              <select
                id="stu-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as 'L' | 'P')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label htmlFor="stu-unit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit Pendidikan
              </label>
              <select
                id="stu-unit"
                value={unitId}
                onChange={(e) => {
                  const nextU = e.target.value;
                  setUnitId(nextU);
                  const firstCls = state.classes.find((c) => c.unitId === nextU);
                  if (firstCls) setClassId(firstCls.id);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="stu-class" className="block text-xs font-medium text-slate-700 mb-1">
                Kelas / Rombel
              </label>
              <select
                id="stu-class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {availableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.className}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="stu-parent" className="block text-xs font-medium text-slate-700 mb-1">
                Orang Tua / Wali (student_guardians)
              </label>
              <select
                id="stu-parent"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {state.parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800">
              Simpan Siswa
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-md"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Students Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Data Siswa & Relasi Wali ({scopedStudents.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left py-2.5 px-4 font-medium">NIS</th>
                <th className="text-left py-2.5 px-4 font-medium">Nama Siswa</th>
                <th className="text-left py-2.5 px-4 font-medium">Unit & Kelas</th>
                <th className="text-left py-2.5 px-4 font-medium">Orang Tua / Wali</th>
                <th className="text-left py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedStudents.map((s) => {
                const unit = state.units.find((u) => u.id === s.unitId);
                const cls = state.classes.find((c) => c.id === s.classId);
                const guardians = state.studentGuardians
                  .filter((sg) => sg.studentId === s.id)
                  .map((sg) => {
                    const p = state.parents.find((par) => par.id === sg.parentId);
                    return p ? `${p.fullName} (${sg.relationship})` : null;
                  })
                  .filter(Boolean)
                  .join(', ');
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-800">{s.nis}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{s.fullName}</p>
                      <p className="text-slate-500">{s.gender === 'L' ? 'Laki-laki' : 'Perempuan'}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {unit?.unitCode ?? '-'} · {cls?.className ?? '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{guardians || '-'}</td>
                    <td className="py-3 px-4">
                      <StatusText status={s.status} />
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
