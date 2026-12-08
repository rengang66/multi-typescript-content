import type { PublishChannel } from '../publish.constants';

/** 发布内容快照（跨模块冗余字段，避免跨库 JOIN） */
export interface ContentSnapshot {
  contentId: string;
  siteId: string;
  categoryId: string;
  title: string;
  summary: string | null;
  urlAlias: string | null;
  version: number;
  body?: string | null;
}

/** 发布记录最小形状 */
export interface PublishRecordLike {
  id: string;
  contentId: string;
  channel: string;
  version: number;
  retryCount: number;
}

/**
 * 渠道适配器接口：新增实现只需实现本接口并注册到 Registry。
 */
export interface PublishChannelAdapter {
  readonly channel: PublishChannel;
  /** 是否占位实现（THIRD_PARTY 等） */
  readonly placeholder?: boolean;
  publish(record: PublishRecordLike, snapshot: ContentSnapshot): Promise<void>;
  offline(contentId: string, version: number): Promise<void>;
  status(contentId: string): Promise<string>;
}
