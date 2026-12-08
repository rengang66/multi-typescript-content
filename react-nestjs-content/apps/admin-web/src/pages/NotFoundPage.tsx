import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * 404 页面：路由未匹配时展示。
 */
export default function NotFoundPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Result
      status="404"
      title="404"
      subTitle={t('notFound.subtitle')}
      extra={
        <Button type="primary" onClick={() => navigate('/dashboard')}>
          {t('notFound.back')}
        </Button>
      }
    />
  );
}
