import { useState } from 'react';
import { Button, Card, Form, Input, Typography, App, Divider } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api';
import { useAuthStore } from '../stores/auth';
import { useApiError } from '../utils/error';
import PasswordModal from '../components/PasswordModal';

interface LoginForm {
  username: string;
  password: string;
}

/**
 * 登录页：本地账号登录，密码过期时强制修改。
 */
export default function LoginPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((state) => state.setSession);
  const [loading, setLoading] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  /**
   * 提交登录。
   * @param values 表单值
   */
  const submit = async (values: LoginForm): Promise<void> => {
    setLoading(true);
    try {
      const session = await authApi.login(values);
      setSession(session);
      message.success(t('common.success'));
      if (session.mustChangePassword) {
        setPasswordOpen(true);
      } else {
        const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';
        navigate(from, { replace: true });
      }
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg,#e6f4ff 0%,#f5f7fa 100%)',
        padding: 16,
      }}
    >
      <Card style={{ width: 380, maxWidth: '100%' }}>
        <Typography.Title level={3} style={{ textAlign: 'center', marginBottom: 4 }}>
          {t('login.title')}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center' }}>
          {t('login.subtitle')}
        </Typography.Paragraph>
        <Form<LoginForm> layout="vertical" onFinish={(values) => void submit(values)} initialValues={{ username: 'admin' }}>
          <Form.Item
            name="username"
            label={t('login.username')}
            rules={[{ required: true, message: t('login.usernameRequired') }]}
          >
            <Input prefix={<UserOutlined />} autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label={t('login.password')}
            rules={[{ required: true, message: t('login.passwordRequired') }]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            {t('login.submit')}
          </Button>
        </Form>
        <Divider plain style={{ margin: '16px 0' }}>
          SSO
        </Divider>
        <Button block href="/api/v1/auth/sso/login">
          {t('login.sso')}
        </Button>
      </Card>
      <PasswordModal
        open={passwordOpen}
        forced
        onClose={() => {
          setPasswordOpen(false);
          const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';
          navigate(from, { replace: true });
        }}
      />
    </div>
  );
}
