import { useState } from 'react';
import { App, Button, Form, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { systemApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

/** 用户列表行 */
interface UserRow {
  id: string;
  username: string;
  realName?: string | null;
  email?: string | null;
  phone?: string | null;
  status: string;
  locale: string;
  createdAt?: string;
  roles: Array<{ id: string; code: string; name: string }>;
}

/** 用户表单值 */
interface UserFormValues {
  username: string;
  password?: string;
  realName: string;
  email?: string;
  phone?: string;
  status: 'ACTIVE' | 'DISABLED';
  roleIds: string[];
}

/**
 * 用户管理：分页查询、创建用户、分配角色、启用/禁用与删除。
 */
export default function UsersPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form] = Form.useForm<UserFormValues>();

  const list = useQuery({
    queryKey: ['users', page, pageSize, keyword, status],
    queryFn: () => systemApi.users({ page, pageSize, keyword: keyword || undefined, status }),
  });
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => systemApi.roles() });

  /** 重新拉取用户列表 */
  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  /**
   * 打开创建/编辑弹窗并回填表单。
   * @param record 编辑对象，缺省表示新建
   */
  const openModal = (record?: UserRow): void => {
    setEditing(record ?? null);
    setOpen(true);
    form.resetFields();
    if (record) {
      form.setFieldsValue({
        username: record.username,
        realName: record.realName ?? '',
        email: record.email ?? '',
        phone: record.phone ?? '',
        status: (record.status as 'ACTIVE' | 'DISABLED') ?? 'ACTIVE',
        roleIds: record.roles.map((role) => role.id),
      });
    } else {
      form.setFieldsValue({ status: 'ACTIVE', roleIds: [] });
    }
  };

  const create = useMutation({
    mutationFn: (values: UserFormValues) =>
      systemApi.createUser({
        username: values.username,
        password: values.password || undefined,
        realName: values.realName,
        email: values.email || undefined,
        phone: values.phone || undefined,
        status: values.status,
        roleIds: values.roleIds ?? [],
      }),
    onSuccess: () => {
      message.success(t('common.success'));
      setOpen(false);
      invalidate();
    },
    onError: showError,
  });

  const update = useMutation({
    mutationFn: ({ id, values }: { id: string; values: UserFormValues }) =>
      systemApi.updateUser(id, {
        realName: values.realName,
        email: values.email || undefined,
        phone: values.phone || undefined,
        status: values.status,
        roleIds: values.roleIds ?? [],
      }),
    onSuccess: () => {
      message.success(t('common.success'));
      setOpen(false);
      invalidate();
    },
    onError: showError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => systemApi.removeUser(id),
    onSuccess: () => {
      message.success(t('common.success'));
      invalidate();
    },
    onError: showError,
  });

  const columns: ColumnsType<UserRow> = [
    { title: t('user.username'), dataIndex: 'username', width: 160 },
    { title: t('user.realName'), dataIndex: 'realName', width: 140, render: (value?: string) => value || '-' },
    { title: t('user.email'), dataIndex: 'email', width: 200, render: (value?: string) => value || '-' },
    { title: t('user.phone'), dataIndex: 'phone', width: 140, render: (value?: string) => value || '-' },
    {
      title: t('user.roles'),
      dataIndex: 'roles',
      render: (value: UserRow['roles']) => (
        <Space wrap size={4}>
          {value.map((role) => (
            <Tag key={role.id}>{role.name}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: t('user.status'),
      dataIndex: 'status',
      width: 110,
      render: (value: string) => <Tag color={value === 'ACTIVE' ? 'green' : 'red'}>{value}</Tag>,
    },
    {
      title: t('common.createdAt'),
      dataIndex: 'createdAt',
      width: 180,
      render: (value?: string) => value?.slice(0, 19).replace('T', ' ') ?? '-',
    },
    {
      title: t('common.actions'),
      width: 170,
      render: (_, record) => (
        <Space wrap>
          <Permission code="auth:user:manage">
            <Button size="small" onClick={() => openModal(record)}>
              {t('common.edit')}
            </Button>
          </Permission>
          <Permission code="auth:user:manage">
            <Button
              size="small"
              danger
              onClick={() =>
                modal.confirm({ title: t('common.confirmDelete'), onOk: () => remove.mutate(record.id) })
              }
            >
              {t('common.delete')}
            </Button>
          </Permission>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.users')}</Typography.Title>
      <div className="toolbar">
        <Input
          allowClear
          style={{ width: 220 }}
          placeholder={t('common.keyword')}
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
        />
        <Select
          allowClear
          style={{ width: 150 }}
          placeholder={t('user.status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: 'ACTIVE', label: 'ACTIVE' },
            { value: 'DISABLED', label: 'DISABLED' },
          ]}
        />
        <Button onClick={() => void list.refetch()}>{t('common.search')}</Button>
        <Permission code="auth:user:manage">
          <Button type="primary" onClick={() => openModal()}>
            {t('common.create')}
          </Button>
        </Permission>
      </div>
      <Table<UserRow>
        rowKey="id"
        loading={list.isLoading}
        columns={columns}
        dataSource={(list.data?.list ?? []) as unknown as UserRow[]}
        scroll={{ x: 1000 }}
        pagination={{
          current: page,
          pageSize,
          total: list.data?.total ?? 0,
          showSizeChanger: true,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
      />
      <Modal
        open={open}
        title={editing ? t('common.edit') : t('common.create')}
        onCancel={() => setOpen(false)}
        confirmLoading={create.isPending || update.isPending}
        onOk={() =>
          void form.validateFields().then((values) => {
            if (editing) update.mutate({ id: editing.id, values });
            else create.mutate(values);
          })
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="username"
            label={t('user.username')}
            rules={[{ required: true, min: 3, max: 40 }]}
          >
            <Input disabled={Boolean(editing)} />
          </Form.Item>
          {!editing && (
            <Form.Item name="password" label={t('user.password')} extra="8+ chars, ChangeMe@123 by default">
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          )}
          <Form.Item name="realName" label={t('user.realName')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="email" label={t('user.email')} rules={[{ type: 'email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phone" label={t('user.phone')}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label={t('user.status')} rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'ACTIVE', label: 'ACTIVE' },
                { value: 'DISABLED', label: 'DISABLED' },
              ]}
            />
          </Form.Item>
          <Form.Item name="roleIds" label={t('user.roles')}>
            <Select
              mode="multiple"
              allowClear
              optionFilterProp="label"
              options={(roles.data ?? []).map((role) => ({ value: role.id, label: `${role.name} (${role.code})` }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
