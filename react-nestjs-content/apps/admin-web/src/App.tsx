import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import SsoCallbackPage from './pages/SsoCallbackPage';
import DashboardPage from './pages/DashboardPage';
import ContentListPage from './pages/ContentListPage';
import ContentEditPage from './pages/ContentEditPage';
import AuditPage from './pages/AuditPage';
import SensitiveWordsPage from './pages/SensitiveWordsPage';
import PublishRecordsPage from './pages/PublishRecordsPage';
import SitesPage from './pages/SitesPage';
import RecommendPage from './pages/RecommendPage';
import MediaPage from './pages/MediaPage';
import CommentsPage from './pages/CommentsPage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import ConfigPage from './pages/ConfigPage';
import OperationLogsPage from './pages/OperationLogsPage';
import MobileAuditPage from './pages/MobileAuditPage';
import NotFoundPage from './pages/NotFoundPage';
import { useAuthStore } from './stores/auth';

/** 受保护路由：未登录跳转登录页 */
function RequireAuth({ children }: { children: React.ReactNode }): React.ReactElement {
  const token = useAuthStore((state) => state.token);
  const location = useLocation();
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/**
 * 应用入口：启动时用 Refresh Cookie 恢复会话。
 */
export default function App(): React.ReactElement {
  const ready = useAuthStore((state) => state.ready);
  const bootstrap = useAuthStore((state) => state.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  if (!ready) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/sso/callback" element={<SsoCallbackPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="contents" element={<ContentListPage />} />
        <Route path="contents/new" element={<ContentEditPage />} />
        <Route path="contents/:id" element={<ContentEditPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="mobile-audit" element={<MobileAuditPage />} />
        <Route path="sensitive-words" element={<SensitiveWordsPage />} />
        <Route path="publish-records" element={<PublishRecordsPage />} />
        <Route path="sites" element={<SitesPage />} />
        <Route path="recommend" element={<RecommendPage />} />
        <Route path="media" element={<MediaPage />} />
        <Route path="comments" element={<CommentsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="config" element={<ConfigPage />} />
        <Route path="logs" element={<OperationLogsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
