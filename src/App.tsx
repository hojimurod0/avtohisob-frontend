import { Component, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LogoFull } from './components/Logo';
import { Spinner } from './components/ui';
import { useApp } from './store/app';
import LoginPage from './pages/LoginPage';
import CarsPage from './pages/CarsPage';
import CarFormPage from './pages/CarFormPage';
import CarDetailPage from './pages/CarDetailPage';
import SellPage from './pages/SellPage';
import SoldPage from './pages/SoldPage';
import ClientsPage from './pages/ClientsPage';
import ContractPage from './pages/ContractPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';
import IncomePage from './pages/IncomePage';
import NasiyaReportPage from './pages/NasiyaReportPage';
import LegacyPage from './pages/LegacyPage';
import LegacyFormPage from './pages/LegacyFormPage';
import ProfitPage from './pages/ProfitPage';
import BackupPage from './pages/BackupPage';
import ReportAllPage from './pages/ReportAllPage';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="splash">
        <h2>Kutilmagan xatolik</h2>
        <p className="muted">{this.state.error.message}</p>
        <button className="btn primary" onClick={() => location.assign('/')}>
          Bosh sahifaga qaytish
        </button>
      </div>
    );
  }
}

export default function App() {
  const { status } = useApp();

  if (status === 'checking')
    return (
      <div className="splash">
        <LogoFull width={240} />
        <Spinner size={24} />
      </div>
    );

  if (status === 'guest')
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );

  return (
    <ErrorBoundary>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/cars" replace />} />
          <Route path="dashboard" element={<Navigate to="/cars" replace />} />
          <Route path="foyda" element={<ProfitPage />} />
          <Route path="saqlash" element={<BackupPage />} />
          <Route path="cars" element={<CarsPage />} />
          <Route path="cars/new" element={<CarFormPage />} />
          <Route path="cars/:id" element={<CarDetailPage />} />
          <Route path="cars/:id/edit" element={<CarFormPage />} />
          <Route path="sell" element={<SellPage />} />
          <Route path="sold/:saleId" element={<SoldPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/:saleId" element={<ContractPage />} />
          <Route path="nasiya" element={<NasiyaReportPage />} />
          <Route path="naqd" element={<IncomePage />} />
          <Route path="hisobot" element={<ReportAllPage />} />
          <Route path="income" element={<Navigate to="/nasiya" replace />} />
          <Route path="legacy" element={<LegacyPage />} />
          <Route path="legacy/new" element={<LegacyFormPage />} />
          <Route path="report/*" element={<Navigate to="/nasiya" replace />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/cars" replace />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
