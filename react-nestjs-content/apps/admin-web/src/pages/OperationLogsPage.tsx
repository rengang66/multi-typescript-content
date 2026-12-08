import { useState } from 'react';
import { Button, Input, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { systemApi } from '../api';

/** 操作日志行 */
interface LogRow {
  id: string;
  userId: string;
  ip: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  traceId: string;
  before?: string | null;
  after?: string | null;
  createdAt: string;
}

/**
 * 操作日志：按动作与用户过滤，展开查看前后快照。
 */
export default function OperationLogsPage(): React.ReactElement {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState('');

  const logs = useQuery({
    queryKey: ['operation-logs', page, pageSize, action, userId],
    queryFn: () =>
      systemApi.logs({
        page,
        pageSize,
        action: action || undefined,
        userId: userId || undefined,
      }),
  });

  const columns: ColumnsType<LogRow> = [
    {
      title: t('log.time'),
      dataIndex: 'createdAt',
      width: 180,
      render: (value?: string) => value?.slice(0, 19).replace('T', ' ') ?? '-',
    },
    { title: t('log.userId'), dataIndex: 'userId', width: 200 },
    { title: t('log.action'), dataIndex: 'action', width: 220 },
    {
      title: t('log.target'),
      dataIndex: 'targetType',
      width: 220,
      render: (value: string, record) => `${value}${record.targetId ? ` / ${record.targetId}` : ''}`,
    },
    { title: t('log.ip'), dataIndex: 'ip', width: 140 },
    {
      title: t('log.traceId'),
      dataIndex: 'traceId',
      render: (value: string) => <Typography.Text copyable code>{value}</Typography.Text>,
    },
  ];

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.logs')}</Typography.Title>
      <div className="toolbar">
        <Input
          allowClear
          style={{ width: 240 }}
          placeholder={t('log.action')}
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
        />
        <Input
          allowClear
          style={{ width: 220 }}
          placeholder={t('log.userId')}
          value={userId}
          onChange={(event) => {
            setUserId(event.target.value);
            setPage(1);
          }}
        />
        <Button onClick={() => void logs.refetch()}>{t('common.search')}</Button>
      </div>
      <Table<LogRow>
        rowKey="id"
        loading={logs.isLoading}
        columns={columns}
        dataSource={(logs.data?.list ?? []) as unknown as LogRow[]}
        scroll={{ x: 1100 }}
        expandable={{
          expandedRowRender: (record) => (
            <div style={{ display: 'grid', gap: 8 }}>
              <Typography.Text strong>{`before: ${record.before ?? 'null'}`}</Typography.Text>
              <Typography.Text strong>{`after: ${record.after ?? 'null'}`}</Typography.Text>
            </div>
          ),
        }}
        pagination={{
          current: page,
          pageSize,
          total: logs.data?.total ?? 0,
          showSizeChanger: true,
          onChange: (nextPage, nextSize) => {
            setPage(nextPage);
            setPageSize(nextSize);
          },
        }}
      />
    </div>
  );
}
