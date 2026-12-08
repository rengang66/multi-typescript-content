import { useEffect } from 'react';
import { Spin } from 'antd';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api';
import { useAuthStore } from '../stores/auth';

/**
 * SSO 回调页：从 URL 片段读取 Access Token 并补齐用户信息。
 */
export default function SsoCallbackPage(): React.ReactElement {
  const navigate = useNavigate();
  const setToken = useAuthStore((state) => state.setToken);
  const setSession = useAuthStore((state) => state.setSession);
  const clear = useAuthStore((state) => state.clear);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('access_token');
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }
    setToken(token);
    authApi
      .me()
      .then((payload) => {
        setSession({ accessToken: token, user: payload.user, mustChangePassword: false });
        navigate('/dashboard', { replace: true });
      })
      .catch(() => {
        clear();
        navigate('/login', { replace: true });
      });
  }, [clear, navigate, setSession, setToken]);

  return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Spin size="large" />
    </div>
  );
}
