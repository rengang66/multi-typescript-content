import { useState } from 'react';
import { App, Button, Card, Input, List, Space, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { auditApi } from '../api';
import { useApiError } from '../utils/error';

interface AuditTask {
  id: string;
  contentId: string;
  contentTitle: string;
}

/**
 * 移动审核：卡片式待办，适合手机端单手操作。
 */
export default function MobileAuditPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const [comment, setComment] = useState('');

  const tasks = useQuery({ queryKey: ['audit-tasks-mobile'], queryFn: () => auditApi.tasks('PENDING') });
  const approve = useMutation({
    mutationFn: (id: string) => auditApi.approve(id, comment || undefined),
    onSuccess: () => {
      message.success(t('common.success'));
      void tasks.refetch();
    },
    onError: showError,
  });
  const reject = useMutation({
    mutationFn: (id: string) => auditApi.reject(id, comment || t('audit.rejectReason')),
    onSuccess: () => {
      message.success(t('common.success'));
      void tasks.refetch();
    },
    onError: showError,
  });

  return (
    <div>
      <Typography.Title level={4}>{t('menu.mobileAudit')}</Typography.Title>
      <Input.TextArea
        rows={2}
        style={{ marginBottom: 12 }}
        placeholder={t('audit.comment')}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      <List
        grid={{ gutter: 12, xs: 1, sm: 1, md: 2 }}
        dataSource={(tasks.data ?? []) as unknown as AuditTask[]}
        locale={{ emptyText: t('audit.empty') }}
        renderItem={(item) => (
          <List.Item>
            <Card size="small" title={<Tag color="orange">PENDING</Tag>}>
              <Typography.Paragraph strong>{item.contentTitle || item.contentId}</Typography.Paragraph>
              <Space>
                <Button type="primary" onClick={() => approve.mutate(item.id)}>
                  {t('common.approve')}
                </Button>
                <Button
                  danger
                  onClick={() =>
                    modal.confirm({
                      title: t('common.reject'),
                      content: <Input.TextArea rows={2} onChange={(event) => setComment(event.target.value)} />,
                      onOk: () => reject.mutateAsync(item.id),
                    })
                  }
                >
                  {t('common.reject')}
                </Button>
              </Space>
            </Card>
          </List.Item>
        )}
      />
    </div>
  );
}
