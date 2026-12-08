import { useState } from 'react';
import { App, Button, Card, Col, Input, Modal, Row, Select, Space, Typography, Upload } from 'antd';
import { CopyOutlined, DeleteOutlined, UploadOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { mediaApi } from '../api';
import Permission from '../components/Permission';
import { useApiError } from '../utils/error';

interface MediaRow {
  id: string;
  name: string;
  type: string;
  url: string;
  thumbUrl?: string | null;
  size: number;
  mimeType: string;
}

/**
 * 媒体库：上传、浏览、复制链接与引用保护删除。
 */
export default function MediaPage(): React.ReactElement {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const showError = useApiError();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [type, setType] = useState<string | undefined>();
  const [folderId, setFolderId] = useState<string | undefined>();
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [uploading, setUploading] = useState(false);

  const media = useQuery({
    queryKey: ['media', page, type, folderId],
    queryFn: () => mediaApi.list({ page, pageSize: 12, type, folderId }),
  });
  const folders = useQuery({ queryKey: ['media-folders'], queryFn: () => mediaApi.folders() });
  const remove = useMutation({
    mutationFn: (id: string) => mediaApi.remove(id),
    onSuccess: () => {
      message.success(t('common.success'));
      void media.refetch();
    },
    onError: showError,
  });
  const createFolder = useMutation({
    mutationFn: () => mediaApi.createFolder({ name: folderName, parentId: folderId }),
    onSuccess: () => {
      message.success(t('common.success'));
      setFolderOpen(false);
      setFolderName('');
      void queryClient.invalidateQueries({ queryKey: ['media-folders'] });
    },
    onError: showError,
  });

  /**
   * 上传文件并刷新列表。
   * @param file 文件
   */
  const upload = async (file: File): Promise<void> => {
    setUploading(true);
    try {
      await mediaApi.upload(file, folderId);
      message.success(t('media.uploadSuccess'));
      void media.refetch();
    } catch (error) {
      showError(error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="page-card">
      <Typography.Title level={4}>{t('menu.media')}</Typography.Title>
      <div className="toolbar">
        <Select
          allowClear
          style={{ width: 150 }}
          placeholder={t('media.type')}
          value={type}
          onChange={(value) => {
            setType(value);
            setPage(1);
          }}
          options={['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'].map((value) => ({ value, label: value }))}
        />
        <Select
          allowClear
          style={{ width: 180 }}
          placeholder={t('media.folder')}
          value={folderId}
          onChange={(value) => {
            setFolderId(value);
            setPage(1);
          }}
          options={(folders.data ?? []).map((folder) => ({ value: String(folder.id), label: String(folder.name) }))}
        />
        <Permission code="media:media:upload">
          <Upload
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
            showUploadList={false}
            beforeUpload={(file) => {
              void upload(file);
              return false;
            }}
          >
            <Button type="primary" icon={<UploadOutlined />} loading={uploading}>
              {t('common.upload')}
            </Button>
          </Upload>
        </Permission>
        <Permission code="media:folder:manage">
          <Button onClick={() => setFolderOpen(true)}>{t('menu.media')} +</Button>
        </Permission>
        <Button onClick={() => void media.refetch()}>{t('common.refresh')}</Button>
      </div>

      <Row gutter={[16, 16]}>
        {((media.data?.list ?? []) as unknown as MediaRow[]).map((item) => (
          <Col xs={12} md={8} lg={6} key={item.id}>
            <Card
              size="small"
              cover={
                item.type === 'IMAGE' ? (
                  <img className="media-thumb" src={item.thumbUrl ?? item.url} alt={item.name} />
                ) : (
                  <div className="media-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {item.type}
                  </div>
                )
              }
              actions={[
                <CopyOutlined
                  key="copy"
                  onClick={() => {
                    void navigator.clipboard.writeText(item.url);
                    message.success(t('common.copied'));
                  }}
                />,
                <Permission key="delete" code="media:media:delete">
                  <DeleteOutlined
                    onClick={() =>
                      modal.confirm({
                        title: t('common.confirmDelete'),
                        content: t('media.deleteInUse'),
                        onOk: () => remove.mutate(item.id),
                      })
                    }
                  />
                </Permission>,
              ]}
            >
              <Typography.Text ellipsis style={{ fontSize: 12 }}>
                {item.name}
              </Typography.Text>
            </Card>
          </Col>
        ))}
      </Row>

      <Space style={{ marginTop: 16 }}>
        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Prev
        </Button>
        <Typography.Text>
          {page} / {Math.max(1, Math.ceil((media.data?.total ?? 0) / 12))}
        </Typography.Text>
        <Button
          disabled={(media.data?.total ?? 0) <= page * 12}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </Space>

      <Modal
        open={folderOpen}
        title={t('media.folder')}
        onCancel={() => setFolderOpen(false)}
        onOk={() => createFolder.mutate()}
        confirmLoading={createFolder.isPending}
      >
        <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} />
      </Modal>
    </div>
  );
}
