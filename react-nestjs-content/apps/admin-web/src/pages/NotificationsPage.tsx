import { useState } from 'react';
import { App, Badge, Button, List, Space, Tag, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { interactionApi } from '../api';
import { useApiError } from '../utils/error';

interface NotificationRow {
  id: string;
  type: string;
  titleKey: string;
  titleArgs?: string | null;
  bodyKey?: string | null;
  bodyArgs?: string | null;
  read: boolean;
  createdAt: string;
}

/**
 * 我的通知：按 messageKey + args 翻译展示，支持全部已读。
 */
export default function NotificationsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const [page, setPage] = useState(1);

  const notifications = useQuery({
    queryKey: ['notifications', page],
    queryFn: () => interactionApi.notifications({ page, pageSize: 10 }),
  });
  const markRead = useMutation({
    mutationFn: () => interactionApi.markRead(),
    onSuccess: () => {
      message.success(t('common.success'));
      void notifications.refetch();
    },
    onError: showError,
  });

  const parseArgs = (raw?: string | null): Record<string, unknown> => {
    if (!raw) return {};
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  };

  return (
    <div className="page-card">
      <Space style={{ marginBottom: 12 }} wrap>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('menu.notifications')}
        </Typography.Title>
        <Button size="small" onClick={() => markRead.mutate()} loading={markRead.isPending}>
          {t('common.markAllRead')}
        </Button>
      </Space>
      <List<NotificationRow>
        loading={notifications.isLoading}
        dataSource={(notifications.data?.list ?? []) as unknown as NotificationRow[]}
        pagination={{
          current: page,
          pageSize: 10,
          total: notifications.data?.total ?? 0,
          onChange: setPage,
        }}
        renderItem={(item) => (
          <List.Item>
            <List.Item.Meta
              title={
                <Space>
                  <Badge status={item.read ? 'default' : 'processing'} />
                  <span>{t(item.titleKey, { ...parseArgs(item.titleArgs), defaultValue: item.titleKey })}</span>
                  <Tag>{item.type}</Tag>
                </Space>
              }
              description={
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary">
                    {item.bodyKey ? t(item.bodyKey, { ...parseArgs(item.bodyArgs), defaultValue: item.bodyKey }) : ''}
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {item.createdAt.slice(0, 19).replace('T', ' ')}
                  </Typography.Text>
                </Space>
              }
            />
          </List.Item>
        )}
      />
    </div>
  );
}
