import { useState } from 'react';
import { App, Button, Form, Input, InputNumber, Modal, Switch, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { contentApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface SensitiveWord {
  id: string;
  word: string;
  category?: string;
  level: number;
  block: boolean;
}

/**
 * 敏感词库：增删与拦截级别维护。
 */
export default function SensitiveWordsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ word: string; category?: string; level: number; block: boolean }>();

  const words = useQuery({ queryKey: ['sensitive-words'], queryFn: () => contentApi.sensitiveWords() });
  const create = useMutation({
    mutationFn: (values: { word: string; category?: string; level: number; block: boolean }) =>
      contentApi.createSensitiveWord(values),
    onSuccess: () => {
      message.success(t('common.success'));
      setOpen(false);
      form.resetFields();
      void words.refetch();
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => contentApi.removeSensitiveWord(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void words.refetch();
    },
    onError: showError,
  });

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.sensitive')}</Typography.Title>
      <div className="toolbar">
        <Permission code="content:sensitive:manage">
          <Button type="primary" onClick={() => setOpen(true)}>
            {t('common.create')}
          </Button>
        </Permission>
        <Button onClick={() => void words.refetch()}>{t('common.refresh')}</Button>
      </div>
      <Table<SensitiveWord>
        rowKey="id"
        loading={words.isLoading}
        dataSource={(words.data ?? []) as unknown as SensitiveWord[]}
        columns={[
          { title: t('sensitive.word'), dataIndex: 'word' },
          { title: t('sensitive.level'), dataIndex: 'level', width: 100 },
          {
            title: t('sensitive.block'),
            dataIndex: 'block',
            width: 100,
            render: (value: boolean) => <Tag color={value ? 'red' : 'default'}>{value ? 'YES' : 'NO'}</Tag>,
          },
          {
            title: t('common.actions'),
            width: 120,
            render: (_, record) => (
              <Permission code="content:sensitive:manage">
                <Button
                  size="small"
                  danger
                  onClick={() => modal.confirm({ title: t('common.confirmDelete'), onOk: () => remove.mutate(record.id) })}
                >
                  {t('common.delete')}
                </Button>
              </Permission>
            ),
          },
        ]}
      />
      <Modal
        open={open}
        title={t('common.create')}
        onCancel={() => setOpen(false)}
        onOk={() => void form.validateFields().then((values) => create.mutate(values))}
        confirmLoading={create.isPending}
      >
        <Form form={form} layout="vertical" initialValues={{ level: 1, block: false }}>
          <Form.Item name="word" label={t('sensitive.word')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="category" label="Category">
            <Input />
          </Form.Item>
          <Form.Item name="level" label={t('sensitive.level')}>
            <InputNumber min={1} max={5} />
          </Form.Item>
          <Form.Item name="block" label={t('sensitive.block')} valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
