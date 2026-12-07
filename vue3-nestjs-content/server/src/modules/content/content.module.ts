import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { VersionController } from './version.controller';
import { VersionService } from './version.service';
import { ImportExportService } from './import-export.service';
import { ContentModelModule } from '../content-model/content-model.module';
import { MediaModule } from '../media/media.module';
import { AuditModule } from '../audit/audit.module';
import { PublishModule } from '../publish/publish.module';

/** 内容模块 */
@Module({
  imports: [ContentModelModule, MediaModule, AuditModule, PublishModule],
  controllers: [ContentController, VersionController],
  providers: [ContentService, VersionService, ImportExportService],
  exports: [ContentService],
})
export class ContentModule {}
