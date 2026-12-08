import { Injectable } from '@nestjs/common';
import { bizError } from '../../common/src';
import { ContentPrismaService } from './prisma/content.prisma.service';
import { SensitiveService } from './sensitive.service';

/**
 * 敏感词库管理服务。
 */
@Injectable()
export class SensitiveWordService {
  constructor(
    private readonly prisma: ContentPrismaService,
    private readonly sensitive: SensitiveService,
  ) {}

  /** 词库列表 */
  async list() {
    return this.prisma.sensitiveWord.findMany({ orderBy: { word: 'asc' }, take: 500 });
  }

  /**
   * 新增敏感词并重建自动机。
   * @param input 敏感词
   */
  async create(input: { word: string; category?: string; level?: number; block?: boolean }) {
    const exists = await this.prisma.sensitiveWord.findUnique({ where: { word: input.word } });
    if (exists) throw bizError.conflict('error.content.sensitiveWordExists');
    const word = await this.prisma.write(() =>
      this.prisma.sensitiveWord.create({
        data: {
          word: input.word,
          category: input.category ?? null,
          level: input.level ?? 1,
          block: input.block ?? false,
        },
      }),
    );
    await this.sensitive.rebuildAndNotify();
    return { id: word.id };
  }

  /**
   * 删除敏感词并重建自动机。
   * @param id 敏感词 id
   */
  async remove(id: string) {
    await this.prisma.write(() => this.prisma.sensitiveWord.delete({ where: { id } }));
    await this.sensitive.rebuildAndNotify();
    return { success: true };
  }

  /**
   * 批量导入敏感词（幂等）。
   * @param words 词条
   */
  async importWords(words: Array<{ word: string; block?: boolean; level?: number }>) {
    let created = 0;
    await this.prisma.write(async () => {
      for (const item of words) {
        const exists = await this.prisma.sensitiveWord.findUnique({ where: { word: item.word } });
        if (exists) continue;
        await this.prisma.sensitiveWord.create({
          data: { word: item.word, block: item.block ?? false, level: item.level ?? 1 },
        });
        created += 1;
      }
    });
    await this.sensitive.rebuildAndNotify();
    return { created };
  }
}
