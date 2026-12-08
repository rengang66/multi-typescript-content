import { Module } from '@nestjs/common';
import { ConfigModule } from '../../config/src';
import { ContentModule } from '../../content/src';
import {
  AppChannelAdapter,
  H5ChannelAdapter,
  MiniAppChannelAdapter,
  ThirdPartyNoopAdapter,
  WebChannelAdapter,
} from './adapters/channels';
import { PublishPrismaService } from './prisma/publish.prisma.service';
import { PublishController, RecommendController, SiteController } from './publish.controller';
import { PublishService } from './publish.service';
import { RecommendService } from './recommend.service';
import { SiteService } from './site.service';

/**
 * 发布模块：站点栏目、渠道适配器、发布/重试/下线与推荐位。
 */
@Module({
  imports: [ConfigModule, ContentModule],
  controllers: [SiteController, PublishController, RecommendController],
  providers: [
    PublishPrismaService,
    SiteService,
    PublishService,
    RecommendService,
    WebChannelAdapter,
    AppChannelAdapter,
    MiniAppChannelAdapter,
    H5ChannelAdapter,
    ThirdPartyNoopAdapter,
  ],
  exports: [PublishPrismaService, PublishService, SiteService],
})
export class PublishModule {}
