import { Module } from '@nestjs/common';
import { PublishController } from './publish.controller';
import { PublishService } from './publish.service';
import { CHANNEL_ADAPTERS } from './channels/channel.adapter';
import { WebChannel } from './channels/web.channel';
import { AppChannel } from './channels/app.channel';
import { MiniChannel } from './channels/mini.channel';
import { H5Channel } from './channels/h5.channel';
import { ThirdPartyChannel } from './channels/third-party.channel';

/** 发布模块：新增渠道仅需新增 Adapter 并加入注入数组 */
@Module({
  controllers: [PublishController],
  providers: [
    WebChannel,
    AppChannel,
    MiniChannel,
    H5Channel,
    ThirdPartyChannel,
    {
      provide: CHANNEL_ADAPTERS,
      inject: [WebChannel, AppChannel, MiniChannel, H5Channel, ThirdPartyChannel],
      useFactory: (...adapters: unknown[]) => adapters,
    },
    PublishService,
  ],
  exports: [PublishService],
})
export class PublishModule {}
