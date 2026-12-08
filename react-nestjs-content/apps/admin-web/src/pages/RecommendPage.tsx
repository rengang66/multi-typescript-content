import { useState } from 'react';
import { App, Button, Form, Input, Modal, Space, Table, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { publishApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface Slot {
  id: string;
  siteId: string;
  name: string;
  position: string;
  size?: string;
  items: Array<{ id: string; contentId: string; sort: number }>;
}

/**
 * 推荐位：创建、条目编排与删除。
 */
export default function RecommendPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Slot | null>(null);
  const [itemsText, setItemsText] = useState('');
  const [form] = Form.useForm<{ siteId: string; name: string; position: string; size?: string }>();

  const sites = useQuery({ queryKey: ['sites'], queryFn: () => publishApi.sites() });
  const slots = useQuery({ queryKey: ['recommend-slots'], queryFn: () => publishApi.recommendSlots() });
  const create = useMutation({
    mutationFn: (values: { siteId: string; name: string; position: string; size?: string }) =>
      publishApi.createSlot(values),
    onSuccess: () => {
      message.success(t('common.success'));
      setCreateOpen(false);
      form.resetFields();
      void slots.refetch();
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => publishApi.removeSlot(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void slots.refetch();
    },
    onError: showError,
  });
  const replace = useMutation({
    mutationFn: () => {
      const items = itemsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((contentId, index) => ({ contentId, sort: index }));
      return publishApi.replaceItems(editing?.id as string, items);
    },
    onSuccess: () => {
      message.success(t('common.success'));
      setEditing(null);
      void slots.refetch();
    },
    onError: showError,
  });

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.recommend')}</Typography.Title>
      <div className="toolbar">
        <Permission code="publish:recommend:manage">
          <Button type="primary" onClick={() => setCreateOpen(true)}>
            {t('recommend.create')}
          </Button>
        </Permission>
        <Button onClick={() => void slots.refetch()}>{t('common.refresh')}</Button>
      </div>
      <Table<Slot>
        rowKey="id"
        loading={slots.isLoading}
        dataSource={(slots.data ?? []) as unknown as Slot[]}
        columns={[
          { title: t('common.title'), dataIndex: 'name' },
          { title: t('recommend.position'), dataIndex: 'position' },
          { title: t('recommend.size'), dataIndex: 'size', render: (value?: string) => value ?? '-' },
          {
            title: t('recommend.items'),
            dataIndex: 'items',
            render: (items: Slot['items']) => `${items?.length ?? 0}`,
          },
          {
            title: t('common.actions'),
            width: 240,
            render: (_, record) => (
              <Space>
                <Button
                  size="small"
                  onClick={() => {
                    setEditing(record);
                    setItemsText(record.items.map((item) => item.contentId).join('\n'));
                  }}
                >
                  {t('common.edit')}
                </Button>
                <Permission code="publish:recommend:manage">
                  <Button
                    size="small"
                    danger
                    onClick={() => modal.confirm({ title: t('common.confirmDelete'), onOk: () => remove.mutate(record.id) })}
                  >
                    {t('common.delete')}
                  </Button>
                </Permission>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={createOpen}
        title={t('recommend.create')}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void form.validateFields().then((values) => create.mutate(values))}
        confirmLoading={create.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="siteId" label={t('content.site')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label={t('common.title')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="position" label={t('recommend.position')} rules={[{ required: true }]}>
            <Input placeholder="home-banner" />
          </Form.Item>
          <Form.Item name="size" label={t('recommend.size')}>
            <Input placeholder="1200x400" />
          </Form.Item>
        </Form>
        <Typography.Text type="secondary">
          {sites.data?.map((site) => `${site.name}:${site.id}`).join('  ')}
        </Typography.Text>
      </Modal>

      <Modal
        open={Boolean(editing)}
        title={`${t('recommend.items')}：${editing?.name ?? ''}`}
        onCancel={() => setEditing(null)}
        onOk={() => replace.mutate()}
        confirmLoading={replace.isPending}
      >
        <Input.TextArea rows={8} value={itemsText} onChange={(event) => setItemsText(event.target.value)} placeholder={t('recommend.itemsPlaceholder')} />
      </Modal>
    </div>
  );
}
