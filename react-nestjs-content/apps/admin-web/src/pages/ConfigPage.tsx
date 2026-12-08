import { useEffect, useState } from 'react';
import { App, Button, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { systemApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

/** 配置项（接口返回） */
interface ConfigRow {
  key: string;
  value: string;
  group: string;
  encrypted: boolean;
  masked: boolean;
}

/**
 * 系统配置：按分组浏览，加密项脱敏展示，保存后触发热更新。
 */
export default function ConfigPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const [group, setGroup] = useState<string | undefined>();
  const [draft, setDraft] = useState<Record<string, string>>({});

  const configs = useQuery({ queryKey: ['configs'], queryFn: () => systemApi.configs() });
  const rows = (configs.data ?? []) as ConfigRow[];

  /** 数据刷新后同步编辑草稿（脱敏值原样保留，未改动不提交） */
  useEffect(() => {
    setDraft(Object.fromEntries(rows.map((row) => [row.key, row.value])));
  }, [configs.data]);

  const groups = Array.from(new Set(rows.map((row) => row.group))).sort();
  const filtered = group ? rows.filter((row) => row.group === group) : rows;

  const save = useMutation({
    mutationFn: (items: Array<{ key: string; value: string; group: string; encrypted?: boolean }>) =>
      systemApi.saveConfigs(items),
    onSuccess: () => {
      message.success(t('config.saveSuccess'));
      void configs.refetch();
    },
    onError: showError,
  });

  /**
   * 提交变更项（仅提交值发生变化的配置）。
   */
  const handleSave = (): void => {
    const changed = filtered
      .filter((row) => draft[row.key] !== undefined && draft[row.key] !== row.value)
      .map((row) => ({ key: row.key, value: draft[row.key], group: row.group, encrypted: row.encrypted }));
    if (changed.length === 0) {
      message.info(t('config.noChange'));
      return;
    }
    save.mutate(changed);
  };

  const columns: ColumnsType<ConfigRow> = [
    { title: t('config.key'), dataIndex: 'key', width: 260 },
    {
      title: t('config.value'),
      dataIndex: 'value',
      render: (_, record) => (
        <Input
          value={draft[record.key] ?? record.value}
          onChange={(event) => setDraft((prev) => ({ ...prev, [record.key]: event.target.value }))}
        />
      ),
    },
    {
      title: t('config.group'),
      dataIndex: 'group',
      width: 140,
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: t('config.encrypted'),
      dataIndex: 'encrypted',
      width: 110,
      render: (value: boolean) => <Tag color={value ? 'orange' : 'default'}>{value ? 'YES' : 'NO'}</Tag>,
    },
  ];

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.config')}</Typography.Title>
      <div className="toolbar">
        <Select
          allowClear
          style={{ width: 220 }}
          placeholder={t('config.group')}
          value={group}
          onChange={setGroup}
          options={groups.map((value) => ({ value, label: value }))}
        />
        <Button onClick={() => void configs.refetch()}>{t('common.refresh')}</Button>
        <Permission code="config:config:manage">
          <Space>
            <Button type="primary" loading={save.isPending} onClick={handleSave}>
              {t('common.save')}
            </Button>
            <Typography.Text type="secondary">{t('config.maskedHint')}</Typography.Text>
          </Space>
        </Permission>
      </div>
      <Table<ConfigRow>
        rowKey="key"
        loading={configs.isLoading}
        columns={columns}
        dataSource={filtered}
        scroll={{ x: 800 }}
        pagination={false}
      />
    </div>
  );
}
