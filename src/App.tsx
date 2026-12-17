/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SikapProvider, useSikap } from './context/SikapContext';
import { LoginScreen } from './components/LoginScreen';
import { LayoutShell } from './components/LayoutShell';
import { DashboardView } from './components/views/DashboardView';
import { MasterFoundationView } from './components/views/MasterFoundationView';
import { StudentsParentsView } from './components/views/StudentsParentsView';
import { TariffsInvoicesView } from './components/views/TariffsInvoicesView';
import { PaymentsView } from './components/views/PaymentsView';
import { DiscountsView } from './components/views/DiscountsView';
import { SavingsView } from './components/views/SavingsView';
import { CashJournalView } from './components/views/CashJournalView';
import { ReportsAuditView } from './components/views/ReportsAuditView';

const WorkspaceRouter: React.FC = () => {
  const { activeContext, activeModule } = useSikap();

  if (!activeContext) {
    return <LoginScreen />;
  }

  return (
    <LayoutShell>
      {activeModule === 'dashboard' && <DashboardView />}
      {activeModule === 'master_yayasan' && <MasterFoundationView />}
      {activeModule === 'master_siswa' && <StudentsParentsView />}
      {activeModule === 'tarif_tagihan' && <TariffsInvoicesView />}
      {activeModule === 'pembayaran' && <PaymentsView initialMode="all" />}
      {activeModule === 'verifikasi_online' && <PaymentsView initialMode="verification" />}
      {activeModule === 'diskon' && <DiscountsView />}
      {activeModule === 'tabungan' && <SavingsView />}
      {activeModule === 'kas_setoran' && <CashJournalView mode="kas_setoran" />}
      {activeModule === 'pengeluaran_jurnal' && <CashJournalView mode="pengeluaran_jurnal" />}
      {activeModule === 'laporan' && <ReportsAuditView mode="laporan" />}
      {activeModule === 'audit_pengaturan' && <ReportsAuditView mode="audit_pengaturan" />}
    </LayoutShell>
  );
};

export default function App() {
  return (
    <SikapProvider>
      <WorkspaceRouter />
    </SikapProvider>
  );
}
