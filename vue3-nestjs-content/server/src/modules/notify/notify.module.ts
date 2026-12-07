import { Global, Module } from '@nestjs/common';
import { NotifyController } from './notify.controller';
import { NotifyService } from './notify.service';
import { NOTIFY_CHANNELS } from '../../infra/notify/notify.channel';
import { InboxChannel } from '../../infra/notify/inbox.channel';
import { EmailChannel } from '../../infra/notify/email.channel';
import { SmsChannel } from '../../infra/notify/sms.channel';

/**
 * 消息通知模块（全局）：注册全部通知通道，并以数组形式提供 NOTIFY_CHANNELS。
 */
@Global()
@Module({
  controllers: [NotifyController],
  providers: [
    InboxChannel,
    EmailChannel,
    SmsChannel,
    {
      provide: NOTIFY_CHANNELS,
      useFactory: (inbox: InboxChannel, email: EmailChannel, sms: SmsChannel) => [inbox, email, sms],
      inject: [InboxChannel, EmailChannel, SmsChannel],
    },
    NotifyService,
  ],
  exports: [NotifyService],
})
export class NotifyModule {}
