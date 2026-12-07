import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SensitiveWordService } from '../sensitive-word/sensitive-word.service';
import { SystemConfigService } from '../config/system-config.service';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { stripTags } from '../../common/utils/sanitize';
import { COMMENT_AUDIT_MODE, COMMENT_STATUS, SENSITIVE_LEVEL } from '../../common/constants/status';
import {
  CreateCommentDto,
  HandleCommentReportDto,
  QueryCommentDto,
  QueryCommentReportDto,
  ReplyCommentDto,
  UpdateCommentStatusDto,
} from './dto/comment.dto';

/** 举报状态常量（schema 中以 String 存储） */
const REPORT_STATUS = {
  PENDING: 'PENDING',
  HANDLED: 'HANDLED',
  IGNORED: 'IGNORED',
} as const;

/**
 * 评论服务：公开提交、审核、回复、软删、举报与后台查询。
 */
@Injectable()
export class CommentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sensitiveWordService: SensitiveWordService,
    private readonly systemConfigService: SystemConfigService,
  ) {}

  /**
   * 公开提交评论：校验内容/父评论、过滤敏感词，按 comment.auditMode 决定初始状态。
   * @param dto 评论内容
   * @param userId 当前登录用户 id（未登录为空）
   */
  async create(dto: CreateCommentDto, userId?: string) {
    const content = await this.prisma.content.findFirst({
      where: { id: dto.contentId, deletedAt: null },
      select: { id: true },
    });
    if (!content) throw new NotFoundException('内容不存在');

    if (dto.parentId) {
      const parent = await this.prisma.comment.findUnique({
        where: { id: dto.parentId },
        select: { id: true, contentId: true },
      });
      if (!parent) throw new NotFoundException('回复的评论不存在');
      if (parent.contentId !== dto.contentId) throw new BadRequestException('父评论与内容不匹配');
    }

    const body = stripTags(dto.body).trim();
    if (!body) throw new BadRequestException('评论内容不能为空');

    const hits = this.sensitiveWordService.check(body);
    const highHits = hits.filter((hit) => hit.level === SENSITIVE_LEVEL.HIGH);
    if (highHits.length) {
      const words = [...new Set(highHits.map((hit) => hit.word))].join('、');
      throw new BadRequestException(`评论包含违禁词：${words}`);
    }

    const auditMode = this.systemConfigService.get('comment.auditMode', COMMENT_AUDIT_MODE.PRE);
    const status = auditMode === COMMENT_AUDIT_MODE.POST ? COMMENT_STATUS.APPROVED : COMMENT_STATUS.PENDING;

    return this.prisma.comment.create({
      data: {
        contentId: dto.contentId,
        parentId: dto.parentId ?? null,
        userId: userId ?? null,
        nickname: dto.nickname ?? '匿名用户',
        body,
        status,
      },
    });
  }

  /**
   * 后台分页查询评论（含内容标题与举报数量）。
   * @param query 查询条件
   */
  async list(query: QueryCommentDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Prisma.CommentWhereInput = {};
    if (query.contentId) where.contentId = query.contentId;
    if (query.status) where.status = query.status;
    if (query.keyword) {
      where.OR = [{ body: { contains: query.keyword } }, { nickname: { contains: query.keyword } }];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.comment.count({ where }),
      this.prisma.comment.findMany({
        where,
        include: {
          content: { select: { id: true, title: true } },
          _count: { select: { reports: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);

    return buildPageResult(
      total,
      rows.map((row) => ({
        id: row.id,
        contentId: row.contentId,
        contentTitle: row.content.title,
        parentId: row.parentId,
        userId: row.userId,
        nickname: row.nickname,
        body: row.body,
        status: row.status,
        reportCount: row._count.reports,
        createdAt: row.createdAt,
      })),
      params,
    );
  }

  /**
   * 审核/屏蔽评论：修改状态。
   * @param id 评论 id
   * @param dto 目标状态
   */
  async updateStatus(id: string, dto: UpdateCommentStatusDto) {
    const comment = await this.prisma.comment.findUnique({ where: { id }, select: { id: true } });
    if (!comment) throw new NotFoundException('评论不存在');
    return this.prisma.comment.update({ where: { id }, data: { status: dto.status } });
  }

  /**
   * 管理员回复评论：生成子评论，默认直接通过。
   * @param id 父评论 id
   * @param dto 回复内容
   * @param userId 管理员 id
   */
  async reply(id: string, dto: ReplyCommentDto, userId: string) {
    const parent = await this.prisma.comment.findUnique({
      where: { id },
      select: { id: true, contentId: true },
    });
    if (!parent) throw new NotFoundException('评论不存在');

    const body = stripTags(dto.body).trim();
    if (!body) throw new BadRequestException('回复内容不能为空');

    return this.prisma.comment.create({
      data: {
        contentId: parent.contentId,
        parentId: parent.id,
        userId,
        nickname: dto.nickname ?? '管理员',
        body,
        status: dto.status ?? COMMENT_STATUS.APPROVED,
      },
    });
  }

  /**
   * 删除评论（软删：状态置 REJECTED）。
   * @param id 评论 id
   */
  async remove(id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id }, select: { id: true } });
    if (!comment) throw new NotFoundException('评论不存在');
    await this.prisma.comment.update({ where: { id }, data: { status: COMMENT_STATUS.REJECTED } });
    return { success: true };
  }

  /**
   * 公开举报评论。
   * @param commentId 评论 id
   * @param reason 举报原因
   */
  async report(commentId: string, reason?: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId }, select: { id: true } });
    if (!comment) throw new NotFoundException('评论不存在');
    return this.prisma.commentReport.create({
      data: { commentId, reason: reason ?? null, status: REPORT_STATUS.PENDING },
    });
  }

  /**
   * 分页查询举报记录。
   * @param query 查询条件
   */
  async listReports(query: QueryCommentReportDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Prisma.CommentReportWhereInput = {};
    if (query.status) where.status = query.status;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.commentReport.count({ where }),
      this.prisma.commentReport.findMany({
        where,
        include: {
          comment: { select: { id: true, contentId: true, body: true, status: true, nickname: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);

    return buildPageResult(
      total,
      rows.map((row) => ({
        id: row.id,
        commentId: row.commentId,
        reason: row.reason,
        status: row.status,
        createdAt: row.createdAt,
        comment: {
          id: row.comment.id,
          contentId: row.comment.contentId,
          body: row.comment.body,
          status: row.comment.status,
          nickname: row.comment.nickname,
        },
      })),
      params,
    );
  }

  /**
   * 处理举报（标记已处理/忽略）。
   * @param id 举报 id
   * @param dto 处理结果
   */
  async handleReport(id: string, dto: HandleCommentReportDto) {
    const report = await this.prisma.commentReport.findUnique({ where: { id }, select: { id: true } });
    if (!report) throw new NotFoundException('举报记录不存在');
    return this.prisma.commentReport.update({ where: { id }, data: { status: dto.status } });
  }
}
