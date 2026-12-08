import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { ContentController } from './content.controller';
import { ContentModelService } from './content-model.service';
import { ContentModelValidator } from './content-model.validator';
import { ContentService } from './content.service';
import {
  ContentModelController,
  SensitiveWordController,
  TaxonomyController,
} from './content-misc.controllers';
import { ContentPrismaService } from './prisma/content.prisma.service';
import { ContentStateService } from './content-state.service';
import { ContentOutboxService } from './outbox.service';
import { SensitiveService } from './sensitive.service';
import { SensitiveWordService } from './sensitive-word.service';
import { TaxonomyService } from './taxonomy.service';
import { VersionService } from './version.service';

/**
 * 内容模块：内容 CRUD、版本、动态模型、审核、敏感词、FTS5 检索与 Outbox 事件写入。
 */
@Module({
  controllers: [
    ContentController,
    AuditController,
    ContentModelController,
    TaxonomyController,
    SensitiveWordController,
  ],
  providers: [
    ContentPrismaService,
    ContentService,
    ContentModelService,
    ContentModelValidator,
    ContentStateService,
    ContentOutboxService,
    VersionService,
    SensitiveService,
    SensitiveWordService,
    TaxonomyService,
    AuditService,
  ],
  exports: [
    ContentPrismaService,
    ContentService,
    ContentStateService,
    VersionService,
    AuditService,
    SensitiveService,
    ContentOutboxService,
  ],
})
export class ContentModule {}
