import { useState } from 'react';
import { App, Form, Input, Modal } from 'antd';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api';
import { useApiError } from '../utils/error';

interface PasswordModalProps {
  open: boolean;
  onClose: () => void;
  forced?: boolean;
}

/**
 * 修改密码弹窗（首登/过期时可通过 forced 禁止关闭）。
 * @param props 打开状态与回调
 */
export default function PasswordModal({ open, onClose, forced }: PasswordModalProps): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const [form] = Form.useForm<{ oldPassword: string; newPassword: string }>();
  const [loading, setLoading] = useState(false);

  /**
   * 提交修改密码并关闭弹窗。
   */
  const submit = async (): Promise<void> => {
    const values = await form.validateFields();
    setLoading(true);
    try {
      await authApi.changePassword(values);
      message.success(t('common.success'));
      form.resetFields();
      onClose();
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('common.changePassword')}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={loading}
      closable={!forced}
      maskClosable={!forced}
      cancelButtonProps={{ style: forced ? { display: 'none' } : undefined }}
      destroyOnClose
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="oldPassword"
          label={t('common.oldPassword')}
          rules={[{ required: true, message: t('common.required') }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label={t('common.newPassword')}
          rules={[{ required: true, min: 8, message: t('error.auth.passwordPolicy') }]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
