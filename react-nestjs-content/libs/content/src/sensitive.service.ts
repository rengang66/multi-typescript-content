import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AcAutomaton, BusinessException, type AcMatch } from '../../common/src';
import { CONTENT_ERRORS } from './content.constants';
import { ContentPrismaService } from './prisma/content.prisma.service';

/** 敏感词上下文（提交审核时用于 block 判定） */
interface WordRule {
  block: boolean;
  level: number;
}

/** 检查结果 */
export interface SensitiveCheckResult {
  blocked: boolean;
  hits: Array<{ word: string; positions: number[]; block: boolean; level: number }>;
}

/**
 * 敏感词服务：启动构建 AC 自动机，词库变更后热重建。
 */
@Injectable()
export class SensitiveService implements OnModuleInit {
  private readonly logger = new Logger(SensitiveService.name);
  private readonly automaton = new AcAutomaton();
  private rules = new Map<string, WordRule>();

  constructor(
    private readonly prisma: ContentPrismaService,
    private readonly events: EventEmitter2,
  ) {}

  /** 启动加载词库 */
  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  /** 从数据库重建词库（增删改后调用） */
  async reload(): Promise<void> {
    const words = await this.prisma.sensitiveWord.findMany();
    this.rules = new Map(words.map((word) => [word.word.toLowerCase(), { block: word.block, level: word.level }]));
    this.automaton.build(words.map((word) => word.word));
    this.logger.log(`敏感词库已加载：${words.length} 个`);
  }

  /**
   * 检测文本并返回命中详情。
   * @param text 待检测文本
   */
  check(text: string): SensitiveCheckResult {
    const matches: AcMatch[] = this.automaton.match(text);
    const grouped = new Map<string, number[]>();
    for (const match of matches) {
      const list = grouped.get(match.word) ?? [];
      list.push(match.index);
      grouped.set(match.word, list);
    }
    const hits = Array.from(grouped.entries()).map(([word, positions]) => {
      const rule = this.rules.get(word.toLowerCase()) ?? { block: false, level: 1 };
      return { word, positions, block: rule.block, level: rule.level };
    });
    return { blocked: hits.some((hit) => hit.block), hits };
  }

  /**
   * 提交审核前断言：命中 block 级敏感词直接 400 SENSITIVE_BLOCKED。
   * @param text 待检测文本
   */
  assertNotBlocked(text: string): void {
    const result = this.check(text);
    if (result.blocked) {
      throw new BusinessException(
        CONTENT_ERRORS.SENSITIVE_BLOCKED,
        'error.content.sensitiveBlocked',
        400,
        { words: result.hits.filter((hit) => hit.block).map((hit) => hit.word) },
      );
    }
  }

  /** 词库变更后重建并广播（供其它模块监听） */
  async rebuildAndNotify(): Promise<void> {
    await this.reload();
    this.events.emit('sensitive.changed');
  }

  /** 当前词库大小 */
  get size(): number {
    return this.automaton.size;
  }
}
