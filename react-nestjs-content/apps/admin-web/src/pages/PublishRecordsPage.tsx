import { useState } from 'react';
import { App, Button, Select, Space, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { publishApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface PublishRecord {
  id: string;
  contentId: string;
  channel: string;
  status: string;
  titleSnapshot?: string;
  errorMsg?: string;
  retryCount: number;
  version: number;
  createdAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'orange',
  SUCCESS: 'green',
  FAILED: 'red',
  RETRYING: 'blue',
  OFFLINE: 'purple',
  PARTIAL: 'gold',
};

/**
 * 发布记录：按状态筛选、重试单渠道与下线内容。
 */
export default function PublishRecordsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [status, setStatus] = useState<string | undefined>();

  const records = useQuery({
    queryKey: ['publish-records', page, pageSize, status],
    queryFn: () => publishApi.records({ page, pageSize, status }),
  });

  const retry = useMutation({
    mutationFn: (id: string) => publishApi.retry(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void records.refetch();
    },
    onError: showError,
  });
  const offline = useMutation({
    mutationFn: (contentId: string) => publishApi.offline(contentId),
    onSuccess: () => {
      message.success(t('common.success'));
      void records.refetch();
    },
    onError: showError,
  });

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('publish.records')}</Typography.Title>
      <div className="toolbar">
        <Select
          allowClear
          style={{ width: 160 }}
          placeholder={t('publish.status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={Object.keys(STATUS_COLORS).map((value) => ({ value, label: value }))}
        />
        <Button onClick={() => void records.refetch()}>{t('common.refresh')}</Button>
      </div>
      <Table<PublishRecord>
        rowKey="id"
        loading={records.isLoading}
        dataSource={(records.data?.list ?? []) as unknown as PublishRecord[]}
        scroll={{ x: 900 }}
        pagination={{
          current: page,
          pageSize,
          total: records.data?.total ?? 0,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
        columns={[
          { title: t('content.title'), dataIndex: 'titleSnapshot', ellipsis: true },
          { title: t('publish.channel'), dataIndex: 'channel', width: 110 },
          { title: t('common.version'), dataIndex: 'version', width: 90, render: (value: number) => `v${value}` },
          {
            title: t('publish.status'),
            dataIndex: 'status',
            width: 120,
            render: (value: string) => <Tag color={STATUS_COLORS[value] ?? 'default'}>{value}</Tag>,
          },
          { title: t('publish.retryCount'), dataIndex: 'retryCount', width: 90 },
          { title: t('publish.error'), dataIndex: 'errorMsg', ellipsis: true },
          {
            title: t('common.actions'),
            width: 200,
            render: (_, record) => (
              <Space>
                <Permission code="publish:record:retry">
                  <Button
                    size="small"
                    disabled={record.status === 'SUCCESS'}
                    onClick={() => modal.confirm({ title: t('publish.retryConfirm'), onOk: () => retry.mutate(record.id) })}
                  >
                    {t('common.retry')}
                  </Button>
                </Permission>
                <Permission code="publish:record:offline">
                  <Button
                    size="small"
                    danger
                    disabled={record.status === 'OFFLINE'}
                    onClick={() => modal.confirm({ title: t('common.offline'), onOk: () => offline.mutate(record.contentId) })}
                  >
                    {t('common.offline')}
                  </Button>
                </Permission>
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}
