import { useState } from 'react';
import { App, Button, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { interactionApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface CommentRow {
  id: string;
  contentId: string;
  userId: string;
  content: string;
  status: string;
  createdAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'orange',
  APPROVED: 'green',
  BLOCKED: 'red',
  DELETED: 'default',
};

/**
 * 评论管理：审核、屏蔽与回复。
 */
export default function CommentsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string | undefined>();
  const [replying, setReplying] = useState<CommentRow | null>(null);
  const [replyText, setReplyText] = useState('');

  const comments = useQuery({
    queryKey: ['comments', page, status],
    queryFn: () => interactionApi.comments({ page, pageSize: 10, status }),
  });

  const approve = useMutation({
    mutationFn: (id: string) => interactionApi.approveComment(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void comments.refetch();
    },
    onError: showError,
  });
  const block = useMutation({
    mutationFn: (id: string) => interactionApi.blockComment(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void comments.refetch();
    },
    onError: showError,
  });
  const reply = useMutation({
    mutationFn: () => interactionApi.replyComment(replying?.id as string, replyText),
    onSuccess: () => {
      message.success(t('common.success'));
      setReplying(null);
      setReplyText('');
      void comments.refetch();
    },
    onError: showError,
  });

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.comments')}</Typography.Title>
      <div className="toolbar">
        <Select
          allowClear
          style={{ width: 160 }}
          placeholder={t('common.status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={Object.keys(STATUS_COLORS).map((value) => ({ value, label: value }))}
        />
        <Button onClick={() => void comments.refetch()}>{t('common.refresh')}</Button>
      </div>
      <Table<CommentRow>
        rowKey="id"
        loading={comments.isLoading}
        dataSource={(comments.data?.list ?? []) as unknown as CommentRow[]}
        scroll={{ x: 860 }}
        pagination={{
          current: page,
          pageSize: 10,
          total: comments.data?.total ?? 0,
          onChange: setPage,
        }}
        columns={[
          { title: t('comment.content'), dataIndex: 'content', ellipsis: true },
          { title: t('comment.user'), dataIndex: 'userId', width: 180 },
          {
            title: t('common.status'),
            dataIndex: 'status',
            width: 120,
            render: (value: string) => <Tag color={STATUS_COLORS[value] ?? 'default'}>{value}</Tag>,
          },
          {
            title: t('common.createdAt'),
            dataIndex: 'createdAt',
            width: 170,
            render: (value: string) => value.slice(0, 19).replace('T', ' '),
          },
          {
            title: t('common.actions'),
            width: 220,
            render: (_, record) => (
              <Space>
                <Permission code="interaction:comment:manage">
                  <Button size="small" type="primary" disabled={record.status === 'APPROVED'} onClick={() => approve.mutate(record.id)}>
                    {t('common.approve')}
                  </Button>
                  <Button size="small" danger disabled={record.status === 'BLOCKED'} onClick={() => block.mutate(record.id)}>
                    {t('comment.block')}
                  </Button>
                  <Button size="small" onClick={() => setReplying(record)}>
                    {t('common.reply')}
                  </Button>
                </Permission>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(replying)}
        title={t('common.reply')}
        onCancel={() => setReplying(null)}
        onOk={() => {
          if (!replyText.trim()) {
            message.warning(t('common.required'));
            return;
          }
          reply.mutate();
        }}
        confirmLoading={reply.isPending}
      >
        <Input.TextArea rows={4} placeholder={t('comment.replyPlaceholder')} value={replyText} onChange={(event) => setReplyText(event.target.value)} />
      </Modal>
    </div>
  );
}
