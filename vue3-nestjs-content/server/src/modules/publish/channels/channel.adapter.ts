/** 渠道发布结果 */
export interface PublishResult {
  success: boolean;
  message?: string;
}

/** 渠道适配器入参 */
export interface ChannelContent {
  id: string;
  title: string;
  summary?: string | null;
  body?: string | null;
  coverUrl?: string | null;
  siteId: string;
  publishedAt?: Date | null;
}

/** 渠道适配器接口：新增渠道 = 新增实现 + 注册 */
export interface ChannelAdapter {
  code: string;
  publish(content: ChannelContent): Promise<PublishResult>;
  offline(content: ChannelContent): Promise<PublishResult>;
}

/** 渠道适配器数组注入 token */
export const CHANNEL_ADAPTERS = Symbol('CHANNEL_ADAPTERS');
