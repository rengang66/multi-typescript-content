/**
 * 通知通道适配器接口：新增渠道 = 新增实现 + 在 NotifyModule 注册 provider，业务层只依赖接口。
 */

/** 通道发送入参 */
export interface NotifySendInput {
  /** 接收人 id */
  userId: string;
  /** 通知标题 */
  title: string;
  /** 通知正文（纯文本） */
  content: string;
  /** 接收人邮箱，无邮箱时为空 */
  email?: string | null;
}

/** 通道发送结果 */
export interface NotifySendResult {
  /** 是否发送成功 */
  success: boolean;
  /** 失败原因或附加说明 */
  message?: string;
}

/** 通知通道适配器 */
export interface NotifyChannel {
  /** 通道编码：INBOX / EMAIL / SMS */
  code: string;
  /**
   * 发送单条通知。
   * @param input 发送入参
   */
  send(input: NotifySendInput): Promise<NotifySendResult>;
}

/** 通知通道数组注入 token */
export const NOTIFY_CHANNELS = Symbol('NOTIFY_CHANNELS');
