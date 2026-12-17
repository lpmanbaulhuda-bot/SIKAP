import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Ban, RotateCcw } from 'lucide-react';

interface StatusTextProps {
  status: string;
}

const STATUS_MAP: Record<
  string,
  { label: string; colorClass: string; icon: 'check' | 'clock' | 'alert' | 'ban' | 'rev' }
> = {
  paid: { label: 'Lunas', colorClass: 'text-emerald-700', icon: 'check' },
  posted: { label: 'Dibukukan', colorClass: 'text-emerald-700', icon: 'check' },
  verified: { label: 'Terverifikasi', colorClass: 'text-emerald-700', icon: 'check' },
  approved: { label: 'Disetujui', colorClass: 'text-emerald-700', icon: 'check' },
  disbursed: { label: 'Dicairkan', colorClass: 'text-emerald-700', icon: 'check' },
  active: { label: 'Aktif', colorClass: 'text-emerald-700', icon: 'check' },
  partial: { label: 'Cicilan Sebagian', colorClass: 'text-amber-700', icon: 'clock' },
  issued: { label: 'Terbit', colorClass: 'text-slate-700', icon: 'clock' },
  pending: { label: 'Menunggu Verifikasi', colorClass: 'text-amber-700', icon: 'clock' },
  pending_approval: { label: 'Menunggu Kepala Unit', colorClass: 'text-amber-700', icon: 'clock' },
  pending_unit_treasurer: { label: 'Tahap 1 · Bendahara Unit', colorClass: 'text-amber-700', icon: 'clock' },
  pending_unit_head: { label: 'Tahap 2 · Kepala Unit', colorClass: 'text-amber-700', icon: 'clock' },
  pending_foundation_treasurer: { label: 'Tahap 3 · Bendahara Yayasan', colorClass: 'text-amber-700', icon: 'clock' },
  overdue: { label: 'Jatuh Tempo', colorClass: 'text-red-700', icon: 'alert' },
  rejected: { label: 'Ditolak', colorClass: 'text-red-700', icon: 'ban' },
  cancelled: { label: 'Dibatalkan', colorClass: 'text-slate-500', icon: 'ban' },
  inactive: { label: 'Nonaktif', colorClass: 'text-slate-500', icon: 'ban' },
  reversed: { label: 'Reversal', colorClass: 'text-slate-600', icon: 'rev' },
};

export const StatusText: React.FC<StatusTextProps> = ({ status }) => {
  const cfg = STATUS_MAP[status] ?? { label: status, colorClass: 'text-slate-600', icon: 'clock' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.colorClass}`}>
      {cfg.icon === 'check' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {cfg.icon === 'clock' && <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {cfg.icon === 'alert' && <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {cfg.icon === 'ban' && <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {cfg.icon === 'rev' && <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{cfg.label}</span>
    </span>
  );
};
