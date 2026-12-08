import { useState } from 'react';
import { App, Button, Input, Modal, Space, Table, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { auditApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface AuditTask {
  id: string;
  contentId: string;
  contentTitle: string;
  status: string;
  order: number;
  dueAt?: string;
  createdAt: string;
}

/**
 * 审核中心：待办任务、通过与驳回。
 */
export default function AuditPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const showError = useApiError();
  const [rejecting, setRejecting] = useState<AuditTask | null>(null);
  const [comment, setComment] = useState('');

  const tasks = useQuery({ queryKey: ['audit-tasks'], queryFn: () => auditApi.tasks('PENDING') });

  const approve = useMutation({
    mutationFn: (task: AuditTask) => auditApi.approve(task.id, comment || undefined),
    onSuccess: () => {
      message.success(t('common.success'));
      setComment('');
      void tasks.refetch();
    },
    onError: showError,
  });
  const reject = useMutation({
    mutationFn: (task: AuditTask) => auditApi.reject(task.id, comment),
    onSuccess: () => {
      message.success(t('common.success'));
      setRejecting(null);
      setComment('');
      void tasks.refetch();
    },
    onError: showError,
  });

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.audit')}</Typography.Title>
      <Table<AuditTask>
        rowKey="id"
        loading={tasks.isLoading}
        dataSource={(tasks.data ?? []) as unknown as AuditTask[]}
        locale={{ emptyText: t('audit.empty') }}
        scroll={{ x: 760 }}
        columns={[
          {
            title: t('content.title'),
            dataIndex: 'contentTitle',
            render: (title: string, record) => (
              <Typography.Link onClick={() => navigate(`/contents/${record.contentId}`)}>{title || record.contentId}</Typography.Link>
            ),
          },
          { title: 'Node', dataIndex: 'order', width: 80 },
          { title: t('audit.dueAt'), dataIndex: 'dueAt', width: 180, render: (value?: string) => value?.slice(0, 19).replace('T', ' ') ?? '-' },
          { title: t('common.status'), dataIndex: 'status', width: 100, render: (value: string) => <Tag color="orange">{value}</Tag> },
          {
            title: t('common.actions'),
            width: 220,
            render: (_, record) => (
              <Space>
                <Permission code="content:audit:approve">
                  <Button
                    size="small"
                    type="primary"
                    onClick={() =>
                      modal.confirm({
                        title: `${t('common.approve')}：${record.contentTitle}`,
                        content: <Input.TextArea rows={2} placeholder={t('audit.comment')} onChange={(event) => setComment(event.target.value)} />,
                        onOk: () => approve.mutateAsync(record),
                      })
                    }
                  >
                    {t('common.approve')}
                  </Button>
                </Permission>
                <Permission code="content:audit:reject">
                  <Button size="small" danger onClick={() => setRejecting(record)}>
                    {t('common.reject')}
                  </Button>
                </Permission>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(rejecting)}
        title={t('common.reject')}
        onCancel={() => setRejecting(null)}
        onOk={() => {
          if (!comment.trim()) {
            message.warning(t('audit.rejectReason'));
            return;
          }
          if (rejecting) reject.mutate(rejecting);
        }}
        confirmLoading={reject.isPending}
      >
        <Input.TextArea rows={3} placeholder={t('audit.rejectReason')} value={comment} onChange={(event) => setComment(event.target.value)} />
      </Modal>
    </div>
  );
}
