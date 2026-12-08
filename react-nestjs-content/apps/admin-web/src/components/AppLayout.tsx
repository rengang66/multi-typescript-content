import { useMemo, useState } from 'react';
import { Avatar, Badge, Button, Dropdown, Grid, Layout, Menu, Select, Space, Tag, theme } from 'antd';
import type { MenuProps } from 'antd';
import {
  AuditOutlined,
  BarChartOutlined,
  BellOutlined,
  CloudUploadOutlined,
  CommentOutlined,
  DashboardOutlined,
  FileTextOutlined,
  HistoryOutlined,
  LockOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MobileOutlined,
  PictureOutlined,
  SafetyOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { interactionApi } from '../api';
import { useAuthStore } from '../stores/auth';
import PasswordModal from './PasswordModal';

const { Header, Sider, Content } = Layout;

/** 菜单定义（按权限过滤） */
const MENU_DEFS: Array<{
  key: string;
  labelKey: string;
  icon: React.ReactNode;
  permission?: string;
  children?: Array<{ key: string; labelKey: string; icon: React.ReactNode; permission?: string }>;
}> = [
  { key: '/dashboard', labelKey: 'menu.dashboard', icon: <DashboardOutlined /> },
  {
    key: 'content-group',
    labelKey: 'menu.content',
    icon: <FileTextOutlined />,
    children: [
      { key: '/contents', labelKey: 'menu.contentList', icon: <FileTextOutlined />, permission: 'content:content:view' },
      { key: '/audit', labelKey: 'menu.audit', icon: <AuditOutlined />, permission: 'content:audit:view' },
      { key: '/mobile-audit', labelKey: 'menu.mobileAudit', icon: <MobileOutlined />, permission: 'content:audit:view' },
      {
        key: '/sensitive-words',
        labelKey: 'menu.sensitive',
        icon: <SafetyOutlined />,
        permission: 'content:sensitive:view',
      },
    ],
  },
  {
    key: 'publish-group',
    labelKey: 'menu.publish',
    icon: <CloudUploadOutlined />,
    children: [
      {
        key: '/publish-records',
        labelKey: 'menu.records',
        icon: <CloudUploadOutlined />,
        permission: 'publish:record:view',
      },
      { key: '/sites', labelKey: 'menu.sites', icon: <SettingOutlined />, permission: 'publish:site:view' },
      { key: '/recommend', labelKey: 'menu.recommend', icon: <HistoryOutlined />, permission: 'publish:recommend:view' },
      { key: '/media', labelKey: 'menu.media', icon: <PictureOutlined />, permission: 'media:media:view' },
    ],
  },
  {
    key: 'interaction-group',
    labelKey: 'menu.interaction',
    icon: <CommentOutlined />,
    children: [
      { key: '/comments', labelKey: 'menu.comments', icon: <CommentOutlined />, permission: 'interaction:comment:view' },
      {
        key: '/notifications',
        labelKey: 'menu.notifications',
        icon: <BellOutlined />,
        permission: 'interaction:notification:view',
      },
    ],
  },
  { key: '/analytics', labelKey: 'menu.analytics', icon: <BarChartOutlined />, permission: 'analytics:dashboard:view' },
  {
    key: 'system-group',
    labelKey: 'menu.system',
    icon: <SettingOutlined />,
    children: [
      { key: '/users', labelKey: 'menu.users', icon: <TeamOutlined />, permission: 'auth:user:view' },
      { key: '/roles', labelKey: 'menu.roles', icon: <LockOutlined />, permission: 'auth:role:view' },
      { key: '/config', labelKey: 'menu.config', icon: <SettingOutlined />, permission: 'config:config:view' },
      { key: '/logs', labelKey: 'menu.logs', icon: <HistoryOutlined />, permission: 'auth:log:view' },
    ],
  },
];

/** 渲染后的菜单项 */
interface MenuEntry {
  key: string;
  icon: React.ReactNode;
  label: string;
  children?: Array<{ key: string; icon: React.ReactNode; label: string }>;
}

/**
 * 后台布局：权限菜单 + 语言切换 + 通知未读数 + 用户菜单。
 */
export default function AppLayout(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const screens = Grid.useBreakpoint();
  const [collapsed, setCollapsed] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const { token } = theme.useToken();
  const user = useAuthStore((state) => state.user);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const clear = useAuthStore((state) => state.clear);

  const { data: unread } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => interactionApi.notifications({ page: 1, pageSize: 1, unread: true }),
    refetchInterval: 60_000,
    enabled: hasPermission('interaction:notification:view'),
  });

  const items = useMemo<MenuEntry[]>(() => {
    const build: MenuEntry[] = [];
    for (const item of MENU_DEFS) {
      if (item.permission !== undefined) continue;
      if (item.children) {
        const children = item.children
          .filter((child) => hasPermission(child.permission))
          .map((child) => ({ key: child.key, icon: child.icon, label: t(child.labelKey) }));
        if (children.length === 0) continue;
        build.push({ key: item.key, icon: item.icon, label: t(item.labelKey), children });
        continue;
      }
      build.push({ key: item.key, icon: item.icon, label: t(item.labelKey) });
    }
    return build;
  }, [hasPermission, t]);

  const isMobile = !screens.lg;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider collapsible collapsed={collapsed} trigger={null} width={220} theme="light">
          <div style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>
            {collapsed ? 'CMS' : t('login.title')}
          </div>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            defaultOpenKeys={['content-group', 'publish-group', 'interaction-group', 'system-group']}
            items={items as MenuProps['items']}
            onClick={({ key }) => {
              if (key.startsWith('/')) navigate(key);
            }}
          />
        </Sider>
      )}
      <Layout>
        <Header
          style={{
            background: token.colorBgContainer,
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Space>
            {!isMobile && (
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed((value) => !value)}
              />
            )}
            {isMobile && (
              <Select
                style={{ width: 160 }}
                placeholder={t('menu.dashboard')}
                value={location.pathname}
                options={items.flatMap((item) =>
                  'children' in item && item.children
                    ? (item.children as Array<{ key: string; label: string }>).map((child) => ({
                        value: child.key,
                        label: child.label,
                      }))
                    : [{ value: item.key, label: item.label }],
                )}
                onChange={(value) => navigate(value)}
              />
            )}
          </Space>
          <Space size={12}>
            <Select
              size="small"
              value={i18n.language}
              style={{ width: 96 }}
              options={[
                { value: 'zh-CN', label: '中文' },
                { value: 'en-US', label: 'EN' },
              ]}
              onChange={(language) => {
                void i18n.changeLanguage(language);
                localStorage.setItem('cms.locale', language);
              }}
            />
            <Badge count={unread?.total ?? 0} size="small">
              <Button type="text" icon={<BellOutlined />} onClick={() => navigate('/notifications')} />
            </Badge>
            <Dropdown
              menu={{
                items: [
                  { key: 'password', icon: <LockOutlined />, label: t('common.changePassword') },
                  { key: 'logout', icon: <LogoutOutlined />, label: t('common.logout') },
                ],
                onClick: async ({ key }) => {
                  if (key === 'password') setPasswordOpen(true);
                  if (key === 'logout') {
                    await interactionApi.markRead().catch(() => undefined);
                    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
                    clear();
                    navigate('/login');
                  }
                },
              }}
            >
              <Space style={{ cursor: 'pointer' }}>
                <Avatar size="small" icon={<UserOutlined />} />
                <span>{user?.realName ?? user?.username}</span>
                {user?.roles.slice(0, 1).map((role) => (
                  <Tag key={role} color="blue">
                    {role}
                  </Tag>
                ))}
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content style={{ padding: isMobile ? 12 : 20 }}>
          <Outlet />
        </Content>
      </Layout>
      <PasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Layout>
  );
}
