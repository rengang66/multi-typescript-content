import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { NOTIFY_CHANNEL } from '../../common/constants/status';
import { NotifyChannel, NotifySendInput, NotifySendResult } from './notify.channel';

/** SMTP 配置结构（对应 configuration.ts 的 smtp 分组） */
interface SmtpOptions {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/**
 * 邮件通道：基于 nodemailer 发送纯文本邮件；SMTP 未配置时降级为失败结果，不抛异常。
 */
@Injectable()
export class EmailChannel implements NotifyChannel {
  /** 通道编码 */
  readonly code: string = NOTIFY_CHANNEL.EMAIL;
  private readonly logger = new Logger(EmailChannel.name);
  /** 懒加载的 SMTP 传输器 */
  private transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
  /** 懒加载的 SMTP 配置 */
  private smtp: SmtpOptions | null = null;

  constructor(private readonly config: ConfigService) {}

  /**
   * 解析 SMTP 传输器，未配置 SMTP_HOST 时返回 null。
   */
  private resolveTransporter(): { transporter: ReturnType<typeof nodemailer.createTransport>; smtp: SmtpOptions } | null {
    if (!this.smtp) {
      const smtp = this.config.get<SmtpOptions>('smtp');
      if (smtp?.host) this.smtp = smtp;
    }
    const smtp = this.smtp;
    if (!smtp) return null;
    const transporter =
      this.transporter ??
      nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      });
    this.transporter = transporter;
    return { transporter, smtp };
  }

  /**
   * 发送邮件通知；缺邮箱或 SMTP 未配置时返回失败结果。
   * @param input 发送入参
   */
  async send(input: NotifySendInput): Promise<NotifySendResult> {
    if (!input.email) {
      return { success: false, message: '接收人未配置邮箱' };
    }
    const resolved = this.resolveTransporter();
    if (!resolved) {
      this.logger.warn(`SMTP 未配置，跳过邮件通知（用户 ${input.userId}）`);
      return { success: false, message: 'SMTP 未配置' };
    }
    const from = resolved.smtp.from || resolved.smtp.user;
    try {
      await resolved.transporter.sendMail({
        from,
        to: input.email,
        subject: input.title,
        text: input.content,
      });
      return { success: true };
    } catch (error) {
      const message = `邮件发送失败：${(error as Error).message}`;
      this.logger.error(message);
      return { success: false, message };
    }
  }
}
