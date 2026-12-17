import React from 'react';
import { ArrowRight, Building2, ShieldCheck, Wallet } from 'lucide-react';
import { DEMO_ROLE_CONTEXTS, ROLE_LABELS } from '../domain/seedData';
import { useSikap } from '../context/SikapContext';

const ROLE_SUMMARIES: Record<string, string> = {
  administrator: 'Master yayasan, unit pendidikan, siswa, orang tua, tarif, dan backup sistem.',
  bendahara_yayasan: 'Tagihan pusat, verifikasi bukti transfer, persetujuan akhir diskon, setoran unit, dan jurnal.',
  kepala_unit: 'Monitoring keuangan unit MI, persetujuan diskon tahap 2, dan persetujuan penarikan tabungan.',
  bendahara_unit: 'Loket tunai MI, setoran kas ke Yayasan, pemeriksaan awal diskon, dan tabungan siswa.',
  wali_kelas: 'Monitoring status pembayaran, tunggakan kelas 4A, pengingat orang tua, dan rekap kelas.',
  orang_tua: 'Portal multi-anak (MI & TK), bayar online, kuitansi, buku tabungan, dan pengajuan keringanan.',
};

export const LoginScreen: React.FC = () => {
  const { signInDemo, signInGoogle, state, feedback, clearFeedback } = useSikap();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-8">
      <div className="max-w-5xl w-full mx-auto bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Institutional Column */}
        <div className="lg:col-span-5 bg-slate-900 text-slate-100 p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-slate-100">
              <Building2 className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-bold tracking-tight">SIKAP</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white mt-6 leading-snug text-balance">
              Sistem Informasi Keuangan Pendidikan Terintegrasi
            </h1>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              {state.foundation.name} · Pengelolaan pembayaran pendidikan terpusat, tabungan siswa per unit, persetujuan diskon tiga tingkat, dan rekonsiliasi kas.
            </p>

            <div className="mt-8 space-y-4 border-t border-slate-800 pt-6 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <Wallet className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Pemisahan Dana Ketat</p>
                  <p className="mt-0.5 text-slate-400">
                    Penerimaan pendidikan terpusat di Yayasan; tabungan siswa dicatat terpisah sebagai kewajiban unit.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Kontrol Akses & Jejak Audit</p>
                  <p className="mt-0.5 text-slate-400">
                    Pembatasan cakupan peran, unit, kelas, dan hubungan multi-anak orang tua-siswa.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800">
            <button
              type="button"
              onClick={signInGoogle}
              className="w-full py-2.5 px-4 bg-white text-slate-900 font-medium text-sm rounded-md hover:bg-slate-100 transition-colors flex items-center justify-center gap-2"
            >
              <span>Masuk dengan Akun Google (Cloud)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <p className="text-xs text-slate-400 mt-2.5">
              Autentikasi Firebase untuk sinkronisasi basis data Cloud Firestore lembaga.
            </p>
          </div>
        </div>

        {/* Right Role Workspace Selector */}
        <div className="lg:col-span-7 p-8">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Masuk Ruang Kerja Peran
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pilih peran pengguna untuk menguji alur keuangan multi-unit secara langsung.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">5 Unit Aktif</span>
          </div>

          {feedback && (
            <div
              role="alert"
              className={`mt-4 p-3 rounded-md border text-xs flex items-center justify-between ${
                feedback.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{feedback.message}</span>
              <button type="button" onClick={clearFeedback} className="underline ml-3 shrink-0">
                Tutup
              </button>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DEMO_ROLE_CONTEXTS.map((ctx) => {
              const unit = ctx.unitId ? state.units.find((u) => u.id === ctx.unitId) : null;
              const cls = ctx.classId ? state.classes.find((c) => c.id === ctx.classId) : null;
              return (
                <button
                  key={ctx.id}
                  type="button"
                  onClick={() => signInDemo(ctx)}
                  className="text-left p-4 border border-slate-200 rounded-md hover:border-slate-900 hover:bg-slate-50 transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 group-hover:text-emerald-800">
                      {ROLE_LABELS[ctx.role]}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {ctx.displayName}
                    {unit ? ` · ${unit.unitCode}` : ''}
                    {cls ? ` · ${cls.className}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {ROLE_SUMMARIES[ctx.role]}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
