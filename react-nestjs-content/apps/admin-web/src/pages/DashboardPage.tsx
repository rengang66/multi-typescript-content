import { Card, Col, Row, Statistic, Typography, Button, Space, List, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { useTranslation } from 'react-i18next';
import { analyticsApi, auditApi, contentApi } from '../api';
import { useAuthStore } from '../stores/auth';

interface TrendRow {
  date: string;
  events: number;
  publishes: number;
}

/**
 * 仪表盘：核心指标、趋势图与待办入口。
 */
export default function DashboardPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const hasPermission = useAuthStore((state) => state.hasPermission);

  const dashboard = useQuery({
    queryKey: ['dashboard', '7d'],
    queryFn: () => analyticsApi.dashboard('7d'),
    enabled: hasPermission('analytics:dashboard:view'),
  });
  const contents = useQuery({
    queryKey: ['contents-count'],
    queryFn: () => contentApi.list({ page: 1, pageSize: 1 }),
    enabled: hasPermission('content:content:view'),
  });
  const tasks = useQuery({
    queryKey: ['audit-tasks-dashboard'],
    queryFn: () => auditApi.tasks('PENDING'),
    enabled: hasPermission('content:audit:view'),
  });

  const trend = (dashboard.data?.trend as TrendRow[] | undefined) ?? [];
  const production = dashboard.data?.production as
    | { publishCount: number; auditCount: number; approveCount: number; rejectCount: number }
    | undefined;

  const option = {
    tooltip: { trigger: 'axis' },
    legend: { data: [t('analytics.events'), t('analytics.publishes')] },
    grid: { left: 40, right: 16, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: trend.map((item) => item.date) },
    yAxis: { type: 'value' },
    series: [
      {
        name: t('analytics.events'),
        type: 'line',
        smooth: true,
        areaStyle: { opacity: 0.15 },
        data: trend.map((item) => item.events),
      },
      {
        name: t('analytics.publishes'),
        type: 'bar',
        barWidth: 12,
        data: trend.map((item) => item.publishes),
      },
    ],
  };

  return (
    <div>
      <Typography.Title level={4}>{t('dashboard.title')}</Typography.Title>
      <Typography.Paragraph type="secondary">
        {t('login.subtitle')} · {user?.username}
      </Typography.Paragraph>

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title={t('menu.contentList')} value={contents.data?.total ?? 0} loading={contents.isLoading} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title={t('audit.tasks')} value={tasks.data?.length ?? 0} loading={tasks.isLoading} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title={t('analytics.publishes')} value={production?.publishCount ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title={t('analytics.events')} value={dashboard.data?.compare ? (dashboard.data.compare as { events: number }).events : 0} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card title={`${t('analytics.range')}: 7d`}>
            {trend.length > 0 ? <ReactECharts option={option} style={{ height: 320 }} /> : <Typography.Text type="secondary">{t('common.noData')}</Typography.Text>}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title={t('audit.tasks')}>
            <List
              size="small"
              dataSource={(tasks.data ?? []).slice(0, 6)}
              locale={{ emptyText: t('audit.empty') }}
              renderItem={(item) => (
                <List.Item
                  actions={[
                    <Button key="go" size="small" type="link" onClick={() => navigate('/mobile-audit')}>
                      {t('common.detail')}
                    </Button>,
                  ]}
                >
                  <Space direction="vertical" size={0}>
                    <span>{String(item.contentTitle ?? item.contentId)}</span>
                    <Tag color="orange">{String(item.status ?? '')}</Tag>
                  </Space>
                </List.Item>
              )}
            />
            <Button block style={{ marginTop: 12 }} onClick={() => navigate('/contents/new')}>
              {t('menu.contentCreate')}
            </Button>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
