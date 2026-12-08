import { useState } from 'react';
import { App, Button, Form, Input, Modal, Select, Space, Table, Tag, Tree, Typography } from 'antd';
import type { DataNode } from 'antd/es/tree';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { systemApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

/** 权限树节点 */
interface PermissionNode {
  id: string;
  code: string;
  name: string;
  children?: PermissionNode[];
}

/** 角色列表行 */
interface RoleRow {
  id: string;
  code: string;
  name: string;
  dataScope: string;
  scopeValue?: string[];
  permissionIds: string[];
}

/** 角色表单值 */
interface RoleFormValues {
  code?: string;
  name: string;
  dataScope: 'ALL' | 'SITE' | 'CATEGORY' | 'SELF';
}

const DATA_SCOPES: Array<RoleFormValues['dataScope']> = ['ALL', 'SITE', 'CATEGORY', 'SELF'];

/**
 * 将权限树转换为 AntD Tree 数据结构。
 * @param nodes 权限节点
 * @returns Tree 节点
 */
function toTreeData(nodes: PermissionNode[]): DataNode[] {
  return nodes.map((node) => ({
    key: node.id,
    title: `${node.name} (${node.code})`,
    children: node.children && node.children.length > 0 ? toTreeData(node.children) : undefined,
  }));
}

/**
 * 角色权限：角色 CRUD、数据范围与权限勾选。
 */
export default function RolesPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [checkedKeys, setCheckedKeys] = useState<React.Key[]>([]);
  const [scopeText, setScopeText] = useState('');
  const [form] = Form.useForm<RoleFormValues>();

  const roles = useQuery({ queryKey: ['roles'], queryFn: () => systemApi.roles() });
  const permissions = useQuery({ queryKey: ['permissions'], queryFn: () => systemApi.permissions() });
  const treeData = toTreeData((permissions.data ?? []) as unknown as PermissionNode[]);

  /** 重新拉取角色列表 */
  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['roles'] });
  };

  /**
   * 打开创建/编辑弹窗并回填表单。
   * @param record 编辑对象，缺省表示新建
   */
  const openModal = (record?: RoleRow): void => {
    setEditing(record ?? null);
    setOpen(true);
    form.resetFields();
    if (record) {
      form.setFieldsValue({ name: record.name, code: record.code, dataScope: record.dataScope as RoleFormValues['dataScope'] });
      setCheckedKeys(record.permissionIds ?? []);
      setScopeText((record.scopeValue ?? []).join('\n'));
    } else {
      form.setFieldsValue({ dataScope: 'ALL' });
      setCheckedKeys([]);
      setScopeText('');
    }
  };

  /**
   * 组装提交载荷（权限 id + 数据范围值）。
   * @param values 表单值
   */
  const payloadOf = (values: RoleFormValues): Record<string, unknown> => ({
    name: values.name,
    dataScope: values.dataScope,
    scopeValue: scopeText
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean),
    permissionIds: checkedKeys.map(String),
  });

  const create = useMutation({
    mutationFn: (values: RoleFormValues) =>
      systemApi.createRole({ code: values.code || undefined, ...payloadOf(values) }),
    onSuccess: () => {
      message.success(t('common.success'));
      setOpen(false);
      invalidate();
    },
    onError: showError,
  });

  const update = useMutation({
    mutationFn: ({ id, values }: { id: string; values: RoleFormValues }) =>
      systemApi.updateRole(id, payloadOf(values)),
    onSuccess: () => {
      message.success(t('common.success'));
      setOpen(false);
      invalidate();
    },
    onError: showError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => systemApi.removeRole(id),
    onSuccess: () => {
      message.success(t('common.success'));
      invalidate();
    },
    onError: showError,
  });

  const columns: ColumnsType<RoleRow> = [
    { title: t('role.code'), dataIndex: 'code', width: 180 },
    { title: t('role.name'), dataIndex: 'name', width: 160 },
    {
      title: t('role.dataScope'),
      dataIndex: 'dataScope',
      width: 140,
      render: (value: string) => <Tag color="blue">{value}</Tag>,
    },
    {
      title: t('role.permissions'),
      dataIndex: 'permissionIds',
      render: (value: string[]) => <Tag>{value?.length ?? 0}</Tag>,
    },
    {
      title: t('common.actions'),
      width: 170,
      render: (_, record) => (
        <Space wrap>
          <Permission code="auth:role:manage">
            <Button size="small" onClick={() => openModal(record)}>
              {t('common.edit')}
            </Button>
          </Permission>
          <Permission code="auth:role:manage">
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
  ];

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.roles')}</Typography.Title>
      <div className="toolbar">
        <Button onClick={() => void roles.refetch()}>{t('common.refresh')}</Button>
        <Permission code="auth:role:manage">
          <Button type="primary" onClick={() => openModal()}>
            {t('common.create')}
          </Button>
        </Permission>
      </div>
      <Table<RoleRow>
        rowKey="id"
        loading={roles.isLoading}
        columns={columns}
        dataSource={(roles.data ?? []) as unknown as RoleRow[]}
        scroll={{ x: 800 }}
      />
      <Modal
        open={open}
        width={640}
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
          {!editing && (
            <Form.Item name="code" label={t('role.code')} rules={[{ required: true, min: 2, max: 40 }]}>
              <Input placeholder="EDITOR" />
            </Form.Item>
          )}
          <Form.Item name="name" label={t('role.name')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="dataScope" label={t('role.dataScope')} rules={[{ required: true }]}>
            <Select options={DATA_SCOPES.map((value) => ({ value, label: value }))} />
          </Form.Item>
          <Form.Item label={t('role.scopeValue')} extra="One site/category id per line (used by SITE / CATEGORY scope)">
            <Input.TextArea rows={2} value={scopeText} onChange={(event) => setScopeText(event.target.value)} />
          </Form.Item>
          <Form.Item label={t('role.permissions')}>
            <div style={{ maxHeight: 280, overflow: 'auto', border: '1px solid #f0f0f0', padding: 8 }}>
              <Tree
                checkable
                selectable={false}
                defaultExpandAll
                treeData={treeData}
                checkedKeys={checkedKeys}
                onCheck={(keys) =>
                  setCheckedKeys(Array.isArray(keys) ? keys : keys.checked)
                }
              />
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
