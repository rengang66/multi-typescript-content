import { useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { contentApi, publishApi } from '../api';
import RichEditor from '../components/RichEditor';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

/** 内容表单值 */
interface ContentFormValues {
  title?: string;
  subtitle?: string | null;
  summary?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  source?: string | null;
  siteId?: string;
  categoryId?: string;
  modelId?: string;
  type?: string;
  bodyFormat?: string;
  seoTitle?: string | null;
  seoKeywords?: string | null;
  seoDescription?: string | null;
  urlAlias?: string | null;
  weight?: number;
  isTop?: boolean;
  isRecommend?: boolean;
  publishAt?: dayjs.Dayjs | null;
  tagIds?: string[];
}

interface ModelField {
  id: string;
  fieldKey: string;
  name: string;
  fieldType: string;
  required: boolean;
  validationRule?: string | null;
}

interface ModelItem {
  id: string;
  name: string;
  code: string;
  fields: ModelField[];
}

interface CategoryRow {
  id: string;
  name: string;
  siteId: string;
  children?: CategoryRow[];
}

/**
 * 内容编辑：基础信息、动态字段、正文、版本与状态流转。
 */
export default function ContentEditPage(): React.ReactElement {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<ContentFormValues>();
  const [body, setBody] = useState('');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [extValues, setExtValues] = useState<Record<string, unknown>>({});
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [diffFrom, setDiffFrom] = useState<number>();
  const [diffTo, setDiffTo] = useState<number>();
  const [diffRows, setDiffRows] = useState<Array<{ field: string; from: unknown; to: unknown; kind: string }>>([]);

  const detail = useQuery({
    queryKey: ['content', id],
    queryFn: () => contentApi.detail(id as string),
    enabled: Boolean(id),
  });
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => publishApi.sites() });
  const models = useQuery({ queryKey: ['models'], queryFn: () => contentApi.models() });
  const tags = useQuery({ queryKey: ['tags'], queryFn: () => contentApi.tags() });

  const siteId = Form.useWatch('siteId', form) as string | undefined;
  const modelId = Form.useWatch('modelId', form) as string | undefined;
  const categories = useQuery({
    queryKey: ['categories', siteId],
    queryFn: () => publishApi.categories(siteId),
    enabled: Boolean(siteId),
  });

  const model = useMemo(
    () => (models.data ?? []).find((item) => item.id === modelId) as ModelItem | undefined,
    [modelId, models.data],
  );

  useEffect(() => {
    const data = detail.data;
    if (!data) return;
    form.setFieldsValue({
      title: data.title,
      subtitle: data.subtitle,
      summary: data.summary,
      coverUrl: data.coverUrl,
      author: data.author,
      source: data.source,
      siteId: data.siteId,
      categoryId: data.categoryId,
      modelId: data.modelId,
      type: data.type,
      bodyFormat: data.bodyFormat,
      seoTitle: data.seoTitle,
      seoKeywords: data.seoKeywords,
      seoDescription: data.seoDescription,
      urlAlias: data.urlAlias,
      weight: data.weight,
      isTop: data.isTop,
      isRecommend: data.isRecommend,
      publishAt: data.publishAt ? dayjs(data.publishAt) : undefined,
    });
    setBody(data.body ?? '');
    setTagIds(data.tagIds ?? []);
    setExtValues((data.extFields as Record<string, unknown>) ?? {});
  }, [detail.data, form]);

  /**
   * 把新输入的标签名转换为标签 id（自动创建）。
   * @param values 表单标签值（id 或名称）
   */
  const resolveTagIds = async (values: string[]): Promise<string[]> => {
    const existing = new Map((tags.data ?? []).map((tag) => [tag.id, tag.id]));
    const byName = new Map((tags.data ?? []).map((tag) => [tag.name, tag.id]));
    const result: string[] = [];
    for (const value of values) {
      if (existing.has(value)) {
        result.push(value);
        continue;
      }
      if (byName.has(value)) {
        result.push(byName.get(value) as string);
        continue;
      }
      const created = await contentApi.createTag(value);
      result.push(created.id);
    }
    return result;
  };

  /**
   * 组装提交给后端的 payload。
   */
  const buildPayload = async (): Promise<Record<string, unknown>> => {
    const values = form.getFieldsValue();
    return {
      ...values,
      publishAt: values.publishAt ? (values.publishAt as dayjs.Dayjs).toISOString() : null,
      body,
      extFields: extValues,
      tagIds: await resolveTagIds(tagIds),
    };
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = await buildPayload();
      if (id) {
        await contentApi.update(id, payload);
        return id;
      }
      const created = await contentApi.create(payload);
      return created.id;
    },
    onSuccess: (contentId) => {
      message.success(t('common.success'));
      void queryClient.invalidateQueries({ queryKey: ['contents'] });
      if (!id) navigate(`/contents/${contentId}`, { replace: true });
    },
    onError: showError,
  });

  const saveDraft = useMutation({
    mutationFn: async () => {
      const values = form.getFieldsValue();
      return contentApi.saveDraft(id as string, {
        title: values.title,
        subtitle: values.subtitle,
        summary: values.summary,
        coverUrl: values.coverUrl,
        body,
        bodyFormat: values.bodyFormat,
        extFields: extValues,
      });
    },
    onSuccess: () => {
      message.success(t('common.success'));
      void queryClient.invalidateQueries({ queryKey: ['content', id] });
    },
    onError: showError,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const contentId = await save.mutateAsync();
      return contentApi.submit(contentId);
    },
    onSuccess: () => {
      message.success(t('common.success'));
      void queryClient.invalidateQueries({ queryKey: ['content', id] });
      void queryClient.invalidateQueries({ queryKey: ['contents'] });
    },
    onError: showError,
  });

  const publish = useMutation({
    mutationFn: () => contentApi.publish(id as string),
    onSuccess: () => {
      message.success(t('common.success'));
      void queryClient.invalidateQueries({ queryKey: ['content', id] });
    },
    onError: showError,
  });

  const versions = useQuery({
    queryKey: ['versions', id],
    queryFn: () => contentApi.versions(id as string),
    enabled: Boolean(id) && versionsOpen,
  });

  const rollback = useMutation({
    mutationFn: (version: number) => contentApi.rollback(id as string, version),
    onSuccess: () => {
      message.success(t('common.success'));
      setVersionsOpen(false);
      void detail.refetch();
    },
    onError: showError,
  });

  /**
   * 对比两个版本。
   */
  const runDiff = async (): Promise<void> => {
    if (!id || !diffFrom || !diffTo) {
      message.warning(t('common.tips'));
      return;
    }
    try {
      setDiffRows(await contentApi.diff(id, diffFrom, diffTo));
      setDiffOpen(true);
    } catch (error) {
      showError(error);
    }
  };

  /**
   * 敏感词检测（标题 + 正文）。
   */
  const checkSensitive = async (): Promise<void> => {
    const values = form.getFieldsValue();
    try {
      const result = await contentApi.checkSensitive(`${String(values.title ?? '')} ${body}`);
      if (result.blocked) message.warning(`${t('content.sensitiveBlocked')}: ${result.hits.map((hit) => hit.word).join(', ')}`);
      else message.success(t('content.sensitivePass'));
    } catch (error) {
      showError(error);
    }
  };

  const flattenCategories = (rows: CategoryRow[], depth = 0): Array<{ value: string; label: string }> =>
    rows.flatMap((row) => [
      { value: row.id, label: `${'　'.repeat(depth)}${row.name}` },
      ...flattenCategories(row.children ?? [], depth + 1),
    ]);

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <Button onClick={() => navigate('/contents')}>{t('common.back')}</Button>
        {detail.data && <Tag color="blue">{detail.data.status}</Tag>}
        <Typography.Text type="secondary">
          {t('common.version')}: v{detail.data?.currentVersion ?? 1}
        </Typography.Text>
      </Space>

      <Form form={form} layout="vertical" initialValues={{ type: 'ARTICLE', bodyFormat: 'HTML', isOriginal: true, weight: 0 }}>
        <Card title={t('menu.contentList')}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="title" label={t('content.title')} rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="subtitle" label={t('content.subtitle')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="siteId" label={t('content.site')} rules={[{ required: true }]}>
                <Select options={(sites.data ?? []).map((site) => ({ value: site.id, label: site.name }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="categoryId" label={t('content.category')} rules={[{ required: true }]}>
                <Select options={flattenCategories((categories.data ?? []) as unknown as CategoryRow[])} />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="modelId" label={t('content.model')} rules={[{ required: true }]}>
                <Select options={(models.data ?? []).map((item) => ({ value: item.id, label: item.name }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item name="type" label={t('content.type')} rules={[{ required: true }]}>
                <Select
                  options={['ARTICLE', 'GALLERY', 'VIDEO', 'TOPIC', 'NOTICE', 'LINK'].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="summary" label={t('content.summary')}>
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="coverUrl" label={t('content.cover')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="author" label={t('content.author')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="source" label={t('content.source')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="tags" label={t('content.tags')}>
                <Select
                  mode="tags"
                  placeholder={t('content.selectTags')}
                  value={tagIds}
                  onChange={(values) => setTagIds(values as string[])}
                  options={(tags.data ?? []).map((tag) => ({ value: tag.id, label: tag.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="publishAt" label={t('content.publishAt')}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Space size={16} wrap>
                <Form.Item name="isTop" label={t('content.isTop')} valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item name="isRecommend" label={t('content.isRecommend')} valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item name="weight" label={t('content.weight')}>
                  <InputNumber />
                </Form.Item>
              </Space>
            </Col>
          </Row>

          {model && model.fields.length > 0 && (
            <>
              <Divider orientation="left">{t('content.extFields')}</Divider>
              <Row gutter={16}>
                {model.fields.map((field) => (
                  <Col xs={24} md={8} key={field.id}>
                    <Form.Item label={`${field.name}${field.required ? ' *' : ''}`}>
                      {field.fieldType === 'DATE' ? (
                        <DatePicker
                          showTime
                          style={{ width: '100%' }}
                          value={extValues[field.fieldKey] ? dayjs(String(extValues[field.fieldKey])) : null}
                          onChange={(value) =>
                            setExtValues((prev) => ({ ...prev, [field.fieldKey]: value ? value.toISOString() : undefined }))
                          }
                        />
                      ) : (
                        <Input
                          value={String(extValues[field.fieldKey] ?? '')}
                          onChange={(event) =>
                            setExtValues((prev) => ({ ...prev, [field.fieldKey]: event.target.value }))
                          }
                        />
                      )}
                    </Form.Item>
                  </Col>
                ))}
              </Row>
            </>
          )}

          <Divider orientation="left">{t('content.body')}</Divider>
          <RichEditor value={body} onChange={setBody} placeholder={t('content.body')} />

          <Divider orientation="left">SEO</Divider>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="seoTitle" label={t('content.seoTitle')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="seoKeywords" label={t('content.seoKeywords')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="urlAlias" label={t('content.urlAlias')}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="seoDescription" label={t('content.seoDescription')}>
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>

          <Space wrap>
            <Button type="primary" loading={save.isPending} onClick={() => save.mutate()}>
              {t('common.save')}
            </Button>
            {id && (
              <Button loading={saveDraft.isPending} onClick={() => saveDraft.mutate()}>
                {t('content.saveDraft')}
              </Button>
            )}
            <Permission code="content:content:submit">
              <Button loading={submit.isPending} onClick={() => submit.mutate()}>
                {t('common.submit')}
              </Button>
            </Permission>
            <Permission code="content:content:publish">
              <Button
                type="primary"
                ghost
                disabled={detail.data?.status !== 'APPROVED'}
                onClick={() =>
                  modal.confirm({ title: t('content.publishConfirm'), onOk: () => publish.mutate() })
                }
              >
                {t('common.publish')}
              </Button>
            </Permission>
            <Button onClick={() => void checkSensitive()}>{t('content.checkSensitive')}</Button>
            {id && (
              <Permission code="content:version:view">
                <Button onClick={() => setVersionsOpen(true)}>{t('common.versions')}</Button>
              </Permission>
            )}
          </Space>
        </Card>
      </Form>

      <Drawer open={versionsOpen} width={480} title={t('content.versionsTitle')} onClose={() => setVersionsOpen(false)}>
        <Space style={{ marginBottom: 12 }} wrap>
          <Select
            placeholder="from"
            style={{ width: 100 }}
            value={diffFrom}
            onChange={setDiffFrom}
            options={(versions.data ?? []).map((item) => ({ value: item.version, label: `v${item.version}` }))}
          />
          <Select
            placeholder="to"
            style={{ width: 100 }}
            value={diffTo}
            onChange={setDiffTo}
            options={(versions.data ?? []).map((item) => ({ value: item.version, label: `v${item.version}` }))}
          />
          <Button size="small" onClick={() => void runDiff()}>
            {t('common.diff')}
          </Button>
        </Space>
        <Table
          rowKey="id"
          size="small"
          pagination={false}
          loading={versions.isLoading}
          dataSource={versions.data ?? []}
          columns={[
            { title: t('common.version'), dataIndex: 'version', width: 80, render: (value: number) => `v${value}` },
            {
              title: t('common.createdAt'),
              dataIndex: 'createdAt',
              render: (value: string) => value.slice(0, 19).replace('T', ' '),
            },
            {
              title: t('common.actions'),
              render: (_, record) => (
                <Button
                  size="small"
                  onClick={() =>
                    modal.confirm({
                      title: t('content.rollbackConfirm'),
                      onOk: () => rollback.mutate(record.version),
                    })
                  }
                >
                  {t('common.rollback')}
                </Button>
              ),
            },
          ]}
        />
      </Drawer>

      <Modal open={diffOpen} width={720} title={t('common.diff')} footer={null} onCancel={() => setDiffOpen(false)}>
        <Table
          rowKey={(row) => `${row.field}-${row.kind}`}
          size="small"
          pagination={false}
          dataSource={diffRows}
          columns={[
            { title: '字段', dataIndex: 'field', width: 120 },
            {
              title: '旧值',
              dataIndex: 'from',
              render: (value: unknown) => (
                <Typography.Text delete type="danger">
                  {typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')}
                </Typography.Text>
              ),
            },
            {
              title: '新值',
              dataIndex: 'to',
              render: (value: unknown) => (
                <Typography.Text type="success">
                  {typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')}
                </Typography.Text>
              ),
            },
          ]}
        />
      </Modal>
    </div>
  );
}
