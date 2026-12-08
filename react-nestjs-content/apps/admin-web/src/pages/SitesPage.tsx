import { useState } from 'react';
import { App, Button, Card, Col, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { publishApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface Site {
  id: string;
  name: string;
  code: string;
  status: number;
}

interface Category {
  id: string;
  siteId: string;
  parentId?: string | null;
  name: string;
  path: string;
  url?: string | null;
  sort: number;
  children?: Category[];
}

/**
 * 站点与栏目：站点增删改 + 栏目树（新建/移动/删除）。
 */
export default function SitesPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const [selectedSite, setSelectedSite] = useState<string>();
  const [siteOpen, setSiteOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<Category | null>(null);
  const [siteForm] = Form.useForm<{ name: string; code: string }>();
  const [categoryForm] = Form.useForm<{ name: string; parentId?: string; url?: string; sort?: number }>();
  const [moveForm] = Form.useForm<{ parentId?: string; sort?: number }>();

  const sites = useQuery({ queryKey: ['sites'], queryFn: () => publishApi.sites() });
  const activeSiteId = selectedSite ?? sites.data?.[0]?.id;
  const categories = useQuery({
    queryKey: ['categories', activeSiteId],
    queryFn: () => publishApi.categories(activeSiteId),
    enabled: Boolean(activeSiteId),
  });

  const createSite = useMutation({
    mutationFn: (values: { name: string; code: string }) => publishApi.createSite(values),
    onSuccess: () => {
      message.success(t('common.success'));
      setSiteOpen(false);
      void sites.refetch();
    },
    onError: showError,
  });
  const createCategory = useMutation({
    mutationFn: (values: { name: string; parentId?: string; url?: string; sort?: number }) =>
      publishApi.createCategory({ ...values, siteId: activeSiteId }),
    onSuccess: () => {
      message.success(t('common.success'));
      setCategoryOpen(false);
      categoryForm.resetFields();
      void categories.refetch();
    },
    onError: showError,
  });
  const moveCategory = useMutation({
    mutationFn: (values: { parentId?: string; sort?: number }) =>
      publishApi.moveCategory(moveTarget?.id as string, { parentId: values.parentId, sort: values.sort }),
    onSuccess: () => {
      message.success(t('common.success'));
      setMoveTarget(null);
      void categories.refetch();
    },
    onError: showError,
  });
  const removeCategory = useMutation({
    mutationFn: (id: string) => publishApi.removeCategory(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void categories.refetch();
    },
    onError: showError,
  });

  const flatOptions = (rows: Category[], depth = 0): Array<{ value: string; label: string }> =>
    rows.flatMap((row) => [
      { value: row.id, label: `${'　'.repeat(depth)}${row.name}` },
      ...flatOptions(row.children ?? [], depth + 1),
    ]);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={8}>
        <Card
          title={t('menu.sites')}
          extra={
            <Permission code="publish:site:manage">
              <Button size="small" type="primary" onClick={() => setSiteOpen(true)}>
                {t('site.create')}
              </Button>
            </Permission>
          }
        >
          <Table<Site>
            rowKey="id"
            size="small"
            pagination={false}
            loading={sites.isLoading}
            dataSource={sites.data ?? []}
            rowClassName={(record) => (record.id === activeSiteId ? 'ant-table-row-selected' : '')}
            onRow={(record) => ({ onClick: () => setSelectedSite(record.id) })}
            columns={[
              { title: t('site.name'), dataIndex: 'name' },
              { title: t('site.code'), dataIndex: 'code' },
              {
                title: t('common.status'),
                dataIndex: 'status',
                width: 80,
                render: (value: number) => <Tag color={value === 1 ? 'green' : 'default'}>{value === 1 ? 'ON' : 'OFF'}</Tag>,
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={16}>
        <Card
          title={t('content.category')}
          extra={
            <Space>
              <Permission code="publish:category:manage">
                <Button size="small" type="primary" onClick={() => setCategoryOpen(true)}>
                  {t('category.create')}
                </Button>
              </Permission>
              <Button size="small" onClick={() => void categories.refetch()}>
                {t('common.refresh')}
              </Button>
            </Space>
          }
        >
          <Table<Category>
            rowKey="id"
            size="small"
            pagination={false}
            loading={categories.isLoading}
            dataSource={(categories.data ?? []) as unknown as Category[]}
            columns={[
              { title: t('common.title'), dataIndex: 'name' },
              { title: t('category.url'), dataIndex: 'url', render: (value?: string) => value ?? '-' },
              { title: t('category.sort'), dataIndex: 'sort', width: 80 },
              {
                title: t('common.actions'),
                width: 200,
                render: (_, record) => (
                  <Space>
                    <Button
                      size="small"
                      onClick={() => {
                        setMoveTarget(record);
                        moveForm.setFieldsValue({ parentId: record.parentId ?? undefined, sort: record.sort });
                      }}
                    >
                      {t('common.move')}
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={() => modal.confirm({ title: t('common.confirmDelete'), onOk: () => removeCategory.mutate(record.id) })}
                    >
                      {t('common.delete')}
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      </Col>

      <Modal
        open={siteOpen}
        title={t('site.create')}
        onCancel={() => setSiteOpen(false)}
        onOk={() => void siteForm.validateFields().then((values) => createSite.mutate(values))}
        confirmLoading={createSite.isPending}
      >
        <Form form={siteForm} layout="vertical">
          <Form.Item name="name" label={t('site.name')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label={t('site.code')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={categoryOpen}
        title={t('category.create')}
        onCancel={() => setCategoryOpen(false)}
        onOk={() => void categoryForm.validateFields().then((values) => createCategory.mutate(values))}
        confirmLoading={createCategory.isPending}
      >
        <Form form={categoryForm} layout="vertical">
          <Form.Item name="name" label={t('common.title')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="parentId" label={t('category.parent')}>
            <Select allowClear options={flatOptions((categories.data ?? []) as unknown as Category[])} />
          </Form.Item>
          <Form.Item name="url" label={t('category.url')}>
            <Input />
          </Form.Item>
          <Form.Item name="sort" label={t('category.sort')}>
            <InputNumber />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(moveTarget)}
        title={`${t('category.move')}：${moveTarget?.name ?? ''}`}
        onCancel={() => setMoveTarget(null)}
        onOk={() => void moveForm.validateFields().then((values) => moveCategory.mutate(values))}
        confirmLoading={moveCategory.isPending}
      >
        <Form form={moveForm} layout="vertical">
          <Form.Item name="parentId" label={t('category.parent')}>
            <Select
              allowClear
              options={flatOptions((categories.data ?? []) as unknown as Category[]).filter((option) => option.value !== moveTarget?.id)}
            />
          </Form.Item>
          <Form.Item name="sort" label={t('category.sort')}>
            <InputNumber />
          </Form.Item>
        </Form>
        <Typography.Text type="secondary">{t('error.publish.categoryCycle')}</Typography.Text>
      </Modal>
    </Row>
  );
}
