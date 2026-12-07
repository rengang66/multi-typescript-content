import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AcAutomaton, AcMatch } from '../../common/utils/ac-automaton';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { SENSITIVE_LEVEL } from '../../common/constants/status';
import {
  CreateSensitiveWordDto,
  ImportSensitiveWordsDto,
  QuerySensitiveWordDto,
  UpdateSensitiveWordDto,
} from './dto/sensitive-word.dto';

/** 敏感词命中结果 */
export interface SensitiveCheckResult {
  word: string;
  index: number;
  level: string;
  category: string | null;
}

/**
 * 敏感词服务：AC 自动机单例，词库变更后立即重建。
 */
@Injectable()
export class SensitiveWordService implements OnModuleInit {
  private readonly automaton = new AcAutomaton();
  private readonly levelMap = new Map<string, { level: string; category: string | null }>();

  constructor(private readonly prisma: PrismaService) {}

  /** 启动时加载词库 */
  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  /** 重新加载并重建自动机 */
  async reload(): Promise<void> {
    const words = await this.prisma.sensitiveWord.findMany();
    this.levelMap.clear();
    words.forEach((item) => this.levelMap.set(item.word, { level: item.level, category: item.category }));
    this.automaton.build(words.map((item) => item.word));
  }

  /**
   * 扫描文本并返回命中详情。
   * @param text 待扫描文本
   */
  check(text: string): SensitiveCheckResult[] {
    const matches: AcMatch[] = this.automaton.match(text ?? '');
    return matches.map((match) => {
      const meta = this.levelMap.get(match.word);
      return {
        word: match.word,
        index: match.index,
        level: meta?.level ?? SENSITIVE_LEVEL.NORMAL,
        category: meta?.category ?? null,
      };
    });
  }

  /**
   * 存在 HIGH 级敏感词时抛 400。
   * @param text 待检查文本
   */
  assertNoHighLevel(text: string): void {
    const hits = this.check(text).filter((item) => item.level === SENSITIVE_LEVEL.HIGH);
    if (hits.length) {
      const words = [...new Set(hits.map((item) => item.word))].join('、');
      throw new BadRequestException(`内容包含违禁词：${words}`);
    }
  }

  /**
   * 分页查询词库。
   * @param query 查询条件
   */
  async list(query: QuerySensitiveWordDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Record<string, unknown> = {};
    if (query.keyword) where.word = { contains: query.keyword };
    if (query.level) where.level = query.level;
    const [total, list] = await this.prisma.$transaction([
      this.prisma.sensitiveWord.count({ where }),
      this.prisma.sensitiveWord.findMany({ where, orderBy: { id: 'desc' }, skip: params.skip, take: params.take }),
    ]);
    return buildPageResult(total, list, params);
  }

  /** 新建敏感词 */
  async create(dto: CreateSensitiveWordDto) {
    const exists = await this.prisma.sensitiveWord.findUnique({ where: { word: dto.word } });
    if (exists) throw new BadRequestException('敏感词已存在');
    const record = await this.prisma.sensitiveWord.create({
      data: { word: dto.word, category: dto.category, level: dto.level ?? SENSITIVE_LEVEL.NORMAL },
    });
    await this.reload();
    return record;
  }

  /** 更新敏感词 */
  async update(id: string, dto: UpdateSensitiveWordDto) {
    const record = await this.prisma.sensitiveWord.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('敏感词不存在');
    const updated = await this.prisma.sensitiveWord.update({
      where: { id },
      data: { word: dto.word ?? record.word, category: dto.category, level: dto.level },
    });
    await this.reload();
    return updated;
  }

  /** 删除敏感词 */
  async remove(id: string) {
    const record = await this.prisma.sensitiveWord.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('敏感词不存在');
    await this.prisma.sensitiveWord.delete({ where: { id } });
    await this.reload();
    return { success: true };
  }

  /**
   * 批量导入敏感词（去重、跳过空值）。
   * @param dto 导入参数
   */
  async import(dto: ImportSensitiveWordsDto) {
    const words = [...new Set(dto.words.map((item) => item.trim()).filter(Boolean))];
    let created = 0;
    let skipped = 0;
    for (const word of words) {
      const exists = await this.prisma.sensitiveWord.findUnique({ where: { word } });
      if (exists) {
        skipped += 1;
        continue;
      }
      await this.prisma.sensitiveWord.create({
        data: { word, category: dto.category, level: dto.level ?? SENSITIVE_LEVEL.NORMAL },
      });
      created += 1;
    }
    await this.reload();
    return { created, skipped, total: words.length };
  }
}
