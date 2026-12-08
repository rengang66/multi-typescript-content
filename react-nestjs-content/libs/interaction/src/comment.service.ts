import { Injectable } from '@nestjs/common';
import { CONFIG_KEYS, SystemConfigService } from '../../config/src';
import { SensitiveService } from '../../content/src';
import { bizError, pageArgs, pageResult, type PageQuery } from '../../common/src';
import { InteractionPrismaService } from './prisma/interaction.prisma.service';

/** interaction 错误码（5xxxx 段） */
export const INTERACTION_ERRORS = {
  COMMENT_NOT_FOUND: 50001,
  REPORT_NOT_FOUND: 50002,
} as const;

/**
 * 评论服务：按站点配置的评论模式决定初始状态，正文经敏感词检测。
 */
@Injectable()
export class CommentService {
  constructor(
    private readonly prisma: InteractionPrismaService,
    private readonly config: SystemConfigService,
    private readonly sensitive: SensitiveService,
  ) {}

  /**
   * 评论分页。
   * @param query 过滤条件
   */
  async list(query: PageQuery & { contentId?: string; status?: string }) {
    const where = {
      ...(query.contentId ? { contentId: query.contentId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [list, total] = await Promise.all([
      this.prisma.comment.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.comment.count({ where }),
    ]);
    return pageResult(list, total, query);
  }

  /**
   * 新增评论（PRE_AUDIT → PENDING；POST_AUDIT → APPROVED），命中 block 敏感词直接拒绝。
   * @param input 评论内容
   */
  async create(input: { contentId: string; content: string; userId: string; parentId?: string; ip?: string }) {
    const check = this.sensitive.check(input.content);
    if (check.blocked) {
      throw bizError.badRequest('error.interaction.commentBlocked', {
        words: check.hits.filter((hit) => hit.block).map((hit) => hit.word),
      });
    }
    const mode = this.config.get(CONFIG_KEYS.commentMode, 'PRE_AUDIT');
    const status = mode === 'POST_AUDIT' ? 'APPROVED' : 'PENDING';
    const comment = await this.prisma.write(() =>
      this.prisma.comment.create({
        data: {
          contentId: input.contentId,
          content: input.content,
          userId: input.userId,
          parentId: input.parentId ?? null,
          ip: input.ip ?? null,
          status,
        },
      }),
    );
    return { id: comment.id, status };
  }

  /**
   * 审核通过。
   * @param id 评论 id
   */
  async approve(id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw bizError.notFound('error.interaction.commentNotFound');
    await this.prisma.write(() => this.prisma.comment.update({ where: { id }, data: { status: 'APPROVED' } }));
    return { success: true };
  }

  /**
   * 屏蔽评论。
   * @param id 评论 id
   */
  async block(id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw bizError.notFound('error.interaction.commentNotFound');
    await this.prisma.write(() => this.prisma.comment.update({ where: { id }, data: { status: 'BLOCKED' } }));
    return { success: true };
  }

  /**
   * 回复评论（生成 APPROVED 子评论）。
   * @param id 父评论 id
   * @param input 回复内容与操作人
   */
  async reply(id: string, input: { content: string; userId: string }) {
    const parent = await this.prisma.comment.findUnique({ where: { id } });
    if (!parent) throw bizError.notFound('error.interaction.commentNotFound');
    const check = this.sensitive.check(input.content);
    if (check.blocked) throw bizError.badRequest('error.interaction.commentBlocked');
    const comment = await this.prisma.write(() =>
      this.prisma.comment.create({
        data: {
          contentId: parent.contentId,
          parentId: parent.id,
          userId: input.userId,
          content: input.content,
          status: 'APPROVED',
        },
      }),
    );
    return { id: comment.id };
  }

  /**
   * 处理举报。
   * @param id 举报 id
   * @param status 处理结果
   * @param handlerId 处理人
   */
  async handleReport(id: string, status: 'HANDLED' | 'IGNORED', handlerId: string) {
    const report = await this.prisma.commentReport.findUnique({ where: { id } });
    if (!report) throw bizError.notFound('error.interaction.reportNotFound');
    await this.prisma.write(() => this.prisma.commentReport.update({ where: { id }, data: { status, handlerId } }));
    return { success: true };
  }
}
