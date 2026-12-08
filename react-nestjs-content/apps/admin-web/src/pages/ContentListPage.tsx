import { useState } from 'react';
import { App, Button, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { contentApi, type ContentItem } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'default',
  PENDING_AUDIT: 'orange',
  AUDITING: 'blue',
  REJECTED: 'red',
  APPROVED: 'cyan',
  PUBLISHED: 'green',
  OFFLINE: 'purple',
  ARCHIVED: 'default',
};

/**
 * 内容列表：筛选、分页与状态操作（提交/发布/删除）。
 */
export default function ContentListPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const showError = useApiError();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<string | undefined>();

  const list = useQuery({
    queryKey: ['contents', page, pageSize, keyword, status],
    queryFn: () => contentApi.list({ page, pageSize, keyword: keyword || undefined, status }),
  });

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['contents'] });
  };

  const submit = useMutation({
    mutationFn: (id: string) => contentApi.submit(id),
    onSuccess: () => {
      message.success(t('common.success'));
      invalidate();
    },
    onError: showError,
  });
  const publish = useMutation({
    mutationFn: (id: string) => contentApi.publish(id),
    onSuccess: () => {
      message.success(t('common.success'));
      invalidate();
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => contentApi.remove(id),
    onSuccess: () => {
      message.success(t('common.success'));
      invalidate();
    },
    onError: showError,
  });

  const columns: ColumnsType<ContentItem> = [
    {
      title: t('content.title'),
      dataIndex: 'title',
      render: (title: string, record) => (
        <Space direction="vertical" size={0}>
          <Typography.Link onClick={() => navigate(`/contents/${record.id}`)}>{title}</Typography.Link>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.type} · v{record.currentVersion}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: t('content.status'),
      dataIndex: 'status',
      width: 140,
      render: (value: string) => <Tag color={STATUS_COLORS[value] ?? 'default'}>{value}</Tag>,
    },
    { title: t('common.updatedAt'), dataIndex: 'updatedAt', width: 180, render: (value?: string) => value?.slice(0, 19).replace('T', ' ') ?? '-' },
    {
      title: t('common.actions'),
      width: 260,
      render: (_, record) => (
        <Space wrap>
          <Button size="small" onClick={() => navigate(`/contents/${record.id}`)}>
            {t('common.edit')}
          </Button>
          <Permission code="content:content:submit">
            <Button
              size="small"
              disabled={!['DRAFT', 'REJECTED'].includes(record.status)}
              onClick={() => submit.mutate(record.id)}
            >
              {t('common.submit')}
            </Button>
          </Permission>
          <Permission code="content:content:publish">
            <Button
              size="small"
              type="primary"
              disabled={record.status !== 'APPROVED'}
              onClick={() => publish.mutate(record.id)}
            >
              {t('common.publish')}
            </Button>
          </Permission>
          <Permission code="content:content:delete">
            <Button
              size="small"
              danger
              onClick={() =>
                modal.confirm({
                  title: t('common.confirmDelete'),
                  onOk: () => remove.mutate(record.id),
                })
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
      <Typography.Title level={4}>{t('menu.contentList')}</Typography.Title>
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
          style={{ width: 160 }}
          placeholder={t('content.status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={Object.keys(STATUS_COLORS).map((value) => ({ value, label: value }))}
        />
        <Button onClick={() => void list.refetch()}>{t('common.search')}</Button>
        <Permission code="content:content:create">
          <Button type="primary" onClick={() => navigate('/contents/new')}>
            {t('menu.contentCreate')}
          </Button>
        </Permission>
      </div>
      <Table<ContentItem>
        rowKey="id"
        loading={list.isLoading}
        columns={columns}
        dataSource={list.data?.list ?? []}
        scroll={{ x: 900 }}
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
    </div>
  );
}
