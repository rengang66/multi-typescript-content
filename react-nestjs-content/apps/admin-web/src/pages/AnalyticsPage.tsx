import { useState } from 'react';
import { App, Button, Card, Col, DatePicker, Row, Select, Space, Table, Typography } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import ReactECharts from 'echarts-for-react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { analyticsApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface TrendRow {
  date: string;
  events: number;
  publishes: number;
}

/**
 * 数据分析：趋势、分布、产量与报表导出。
 */
export default function AnalyticsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const showError = useApiError();
  const [range, setRange] = useState('7d');
  const [reportType, setReportType] = useState<'CONTENT' | 'PRODUCTION' | 'EVENT'>('PRODUCTION');
  const [dates, setDates] = useState<[dayjs.Dayjs, dayjs.Dayjs]>([dayjs().subtract(7, 'day'), dayjs()]);
  const [format, setFormat] = useState<'XLSX' | 'CSV'>('XLSX');

  const dashboard = useQuery({ queryKey: ['analytics', range], queryFn: () => analyticsApi.dashboard(range) });
  const production = useQuery({
    queryKey: ['production'],
    queryFn: () => analyticsApi.production({ from: dayjs().subtract(30, 'day').format('YYYY-MM-DD') }),
  });
  const createReport = useMutation({
    mutationFn: () =>
      analyticsApi.createReport({
        type: reportType,
        from: dates[0].format('YYYY-MM-DD'),
        to: dates[1].format('YYYY-MM-DD'),
        format,
      }),
    onSuccess: (result) => {
      message.success(`${t('analytics.reportDone')}: ${result.name}`);
      window.open(result.url, '_blank');
    },
    onError: showError,
  });

  const trend = (dashboard.data?.trend as TrendRow[] | undefined) ?? [];
  const distribution =
    (dashboard.data?.distribution as Array<{ eventType: string; count: number }> | undefined) ?? [];

  const lineOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: [t('analytics.events'), t('analytics.publishes')] },
    grid: { left: 40, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: trend.map((item) => item.date) },
    yAxis: { type: 'value' },
    series: [
      { name: t('analytics.events'), type: 'line', smooth: true, data: trend.map((item) => item.events) },
      { name: t('analytics.publishes'), type: 'bar', barWidth: 14, data: trend.map((item) => item.publishes) },
    ],
  };
  const pieOption = {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        data: distribution.map((item) => ({ name: item.eventType, value: item.count })),
      },
    ],
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t('menu.analytics')}
        </Typography.Title>
        <Select
          value={range}
          style={{ width: 110 }}
          onChange={setRange}
          options={[
            { value: '7d', label: '7d' },
            { value: '30d', label: '30d' },
            { value: '90d', label: '90d' },
          ]}
        />
      </Space>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}>
          <Card title={t('analytics.range')}>
            <ReactECharts option={lineOption} style={{ height: 300 }} />
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card title={t('analytics.events')}>
            {distribution.length > 0 ? (
              <ReactECharts option={pieOption} style={{ height: 300 }} />
            ) : (
              <Typography.Text type="secondary">{t('common.noData')}</Typography.Text>
            )}
          </Card>
        </Col>
        <Col xs={24}>
          <Card
            title={t('analytics.production')}
            extra={
              <Permission code="analytics:report:export">
                <Space wrap>
                  <Select
                    size="small"
                    value={reportType}
                    style={{ width: 130 }}
                    onChange={setReportType}
                    options={['CONTENT', 'PRODUCTION', 'EVENT'].map((value) => ({ value, label: value }))}
                  />
                  <DatePicker.RangePicker
                    size="small"
                    value={dates}
                    onChange={(value) => {
                      if (value && value[0] && value[1]) setDates([value[0], value[1]]);
                    }}
                  />
                  <Select
                    size="small"
                    value={format}
                    style={{ width: 90 }}
                    onChange={setFormat}
                    options={[
                      { value: 'XLSX', label: 'XLSX' },
                      { value: 'CSV', label: 'CSV' },
                    ]}
                  />
                  <Button size="small" type="primary" loading={createReport.isPending} onClick={() => createReport.mutate()}>
                    {t('analytics.generateReport')}
                  </Button>
                </Space>
              </Permission>
            }
          >
            <Table
              size="small"
              rowKey={(row) => `${row.date}-${row.categoryId ?? ''}-${row.editorId ?? ''}`}
              loading={production.isLoading}
              dataSource={(production.data ?? []) as Array<Record<string, unknown>>}
              scroll={{ x: 700 }}
              pagination={{ pageSize: 8 }}
              columns={[
                { title: t('common.createdAt'), dataIndex: 'date', width: 120 },
                { title: t('content.category'), dataIndex: 'categoryId', ellipsis: true },
                { title: t('content.author'), dataIndex: 'editorId', ellipsis: true },
                { title: t('analytics.publishes'), dataIndex: 'publishCount', width: 110 },
                { title: t('audit.tasks'), dataIndex: 'auditCount', width: 110 },
                { title: t('common.approve'), dataIndex: 'approveCount', width: 90 },
                { title: t('common.reject'), dataIndex: 'rejectCount', width: 90 },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
