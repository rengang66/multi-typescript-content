import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DataScopeService } from '../data-scope/data-scope.service';
import { SensitiveWordService } from '../sensitive-word/sensitive-word.service';
import { NotifyService } from '../notify/notify.service';
import { AuthUser } from '../../common/types';
import { parseJson, stringifyJson } from '../../common/utils/json-field';
import { stripTags } from '../../common/utils/sanitize';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import {
  AUDIT_MODE,
  AUDIT_RESULT,
  AUDIT_SCOPE,
  AUDIT_TASK_STATUS,
  CONTENT_STATUS,
  DATA_SCOPE,
} from '../../common/constants/status';
import { assertTransit } from '../content/content-state-machine';
import {
  AuditActionDto,
  AuditFlowNodeDto,
  CreateAuditFlowDto,
  QueryPendingAuditDto,
  UpdateAuditFlowDto,
} from './dto/audit.dto';

/** 审核流程节点结构 */
interface AuditFlowNode {
  node: string;
  name?: string;
  mode: string;
  approvers: string[];
  timeoutHours?: number;
}

/**
 * 审核服务：流程匹配、提交、会签/或签推进、驳回与超时提醒。
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly sensitiveWordService: SensitiveWordService,
    private readonly notifyService: NotifyService,
  ) {}

  /**
   * 提交审核：敏感词校验 → 匹配流程 → 创建首个审核任务。
   * @param contentId 内容 id
   * @param user 当前用户
   */
  async submit(contentId: string, user: AuthUser) {
    const scopeWhere = await this.dataScope.buildWhere(user, {});
    const content = await this.prisma.content.findFirst({
      where: { AND: [{ id: contentId, deletedAt: null }, scopeWhere] },
      include: { category: true },
    });
    if (!content) throw new NotFoundException('内容不存在或无权访问');
    const submittableStatuses: string[] = [CONTENT_STATUS.DRAFT, CONTENT_STATUS.REJECTED, CONTENT_STATUS.PENDING];
    if (!submittableStatuses.includes(content.status)) {
      throw new BadRequestException('仅草稿或已驳回内容可提交审核');
    }
    if (content.status !== CONTENT_STATUS.PENDING) {
      assertTransit(content.status, CONTENT_STATUS.PENDING);
    }
    assertTransit(CONTENT_STATUS.PENDING, CONTENT_STATUS.AUDITING);

    this.sensitiveWordService.assertNoHighLevel(
      `${content.title} ${content.summary ?? ''} ${stripTags(content.body ?? '')}`,
    );

    const flow = await this.matchFlow(content.categoryId, content.modelId);
    if (!flow) throw new BadRequestException('未匹配到审核流程，请先在「审核流程」中配置');
    const nodes = parseJson<AuditFlowNode[]>(flow.nodes, []);
    const first = nodes[0];
    if (!first) throw new BadRequestException('审核流程未配置节点');

    const timeoutAt = first.timeoutHours
      ? new Date(Date.now() + first.timeoutHours * 3600 * 1000)
      : new Date(Date.now() + 24 * 3600 * 1000);

    const task = await this.prisma.$transaction(async (tx) => {
      await tx.content.update({
        where: { id: contentId },
        data: { status: CONTENT_STATUS.AUDITING, currentAuditNode: first.node, updatedBy: user.id },
      });
      return tx.auditTask.create({
        data: {
          contentId,
          flowId: flow.id,
          node: first.node,
          mode: first.mode,
          approvers: JSON.stringify(first.approvers),
          status: AUDIT_TASK_STATUS.PENDING,
          timeoutAt,
        },
      });
    });

    const approverIds = await this.resolveApproverUserIds(first.approvers);
    if (approverIds.length) {
      await this.notifyService.send(approverIds, 'audit.task', {
        contentTitle: content.title,
        nodeName: first.name ?? first.node,
        contentId,
      });
    }
    return { success: true, contentId, node: first.node, taskId: task.id };
  }

  /**
   * 待审核列表（仅返回当前用户可审核的内容）。
   * @param query 查询条件
   * @param user 当前用户
   */
  async pending(query: QueryPendingAuditDto, user: AuthUser) {
    const params = parsePagination(query.page, query.pageSize);
    const tasks = await this.prisma.auditTask.findMany({
      where: { status: AUDIT_TASK_STATUS.PENDING },
      include: {
        content: {
          include: { category: { select: { id: true, name: true } }, model: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    const categoryScope = user.dataScope === DATA_SCOPE.CATEGORY ? await this.dataScope.resolveCategoryIds(user.categoryIds) : [];
    const filtered = tasks.filter((task) => {
      const content = task.content;
      if (!content || content.deletedAt) return false;
      if (!this.isApprover(this.parseApprovers(task.approvers), user)) return false;
      if (query.keyword && !content.title.includes(query.keyword)) return false;
      return this.canAccess(user, content, categoryScope);
    });
    const list = filtered.slice(params.skip, params.skip + params.take).map((task) => ({
      taskId: task.id,
      node: task.node,
      mode: task.mode,
      timeoutAt: task.timeoutAt,
      createdAt: task.createdAt,
      content: {
        id: task.content.id,
        title: task.content.title,
        summary: task.content.summary,
        status: task.content.status,
        categoryName: task.content.category?.name ?? '',
        modelName: task.content.model?.name ?? '',
        createdBy: task.content.createdBy,
        updatedAt: task.content.updatedAt,
      },
    }));
    return buildPageResult(filtered.length, list, params);
  }

  /**
   * 审核通过：按 SIGN/OR 推进节点，末节点通过置 APPROVED。
   * @param contentId 内容 id
   * @param user 当前用户
   * @param dto 审核意见
   */
  async pass(contentId: string, user: AuthUser, dto: AuditActionDto) {
    const task = await this.prisma.auditTask.findFirst({
      where: { contentId, status: AUDIT_TASK_STATUS.PENDING },
      orderBy: { createdAt: 'asc' },
    });
    if (!task) throw new BadRequestException('没有待处理的审核任务');
    const approvers = this.parseApprovers(task.approvers);
    if (!this.isApprover(approvers, user)) throw new ForbiddenException('你不是当前节点的审核人');

    const approved = new Set(this.parseApprovers(task.approvedBy));
    approved.add(user.id);
    const expected = await this.resolveApproverUserIds(approvers);
    const completed =
      user.roleCodes.includes('SUPER_ADMIN') || task.mode === AUDIT_MODE.OR || expected.every((id) => approved.has(id));

    await this.prisma.auditRecord.create({
      data: {
        contentId,
        flowNode: task.node,
        auditorId: user.id,
        result: AUDIT_RESULT.PASS,
        comment: dto.comment,
      },
    });

    if (!completed) {
      await this.prisma.auditTask.update({
        where: { id: task.id },
        data: { approvedBy: JSON.stringify([...approved]) },
      });
      return { success: true, completed: false, node: task.node };
    }

    const flow = await this.prisma.auditFlow.findUnique({ where: { id: task.flowId } });
    const nodes = parseJson<AuditFlowNode[]>(flow?.nodes ?? null, []);
    const currentIndex = nodes.findIndex((node) => node.node === task.node);
    const next = currentIndex >= 0 ? nodes[currentIndex + 1] : undefined;
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw new NotFoundException('内容不存在');

    await this.prisma.$transaction(async (tx) => {
      await tx.auditTask.update({
        where: { id: task.id },
        data: { status: AUDIT_TASK_STATUS.DONE, approvedBy: JSON.stringify([...approved]) },
      });
      if (next) {
        const timeoutAt = next.timeoutHours
          ? new Date(Date.now() + next.timeoutHours * 3600 * 1000)
          : new Date(Date.now() + 24 * 3600 * 1000);
        await tx.auditTask.create({
          data: {
            contentId,
            flowId: task.flowId,
            node: next.node,
            mode: next.mode,
            approvers: JSON.stringify(next.approvers),
            status: AUDIT_TASK_STATUS.PENDING,
            timeoutAt,
          },
        });
        await tx.content.update({ where: { id: contentId }, data: { currentAuditNode: next.node } });
      } else {
        assertTransit(content.status, CONTENT_STATUS.APPROVED);
        await tx.content.update({
          where: { id: contentId },
          data: { status: CONTENT_STATUS.APPROVED, currentAuditNode: null },
        });
      }
    });

    if (next) {
      const approverIds = await this.resolveApproverUserIds(next.approvers);
      if (approverIds.length) {
        await this.notifyService.send(approverIds, 'audit.task', {
          contentTitle: content.title,
          nodeName: next.name ?? next.node,
          contentId,
        });
      }
    } else {
      await this.notifyService.send([content.createdBy], 'audit.result', {
        contentTitle: content.title,
        result: '审核通过',
        comment: dto.comment ?? '',
      });
    }
    return { success: true, completed: true, nextNode: next?.node ?? null };
  }

  /**
   * 审核驳回：任务取消、内容置 REJECTED 并通知作者。
   * @param contentId 内容 id
   * @param user 当前用户
   * @param dto 驳回意见
   */
  async reject(contentId: string, user: AuthUser, dto: AuditActionDto) {
    const task = await this.prisma.auditTask.findFirst({
      where: { contentId, status: AUDIT_TASK_STATUS.PENDING },
      orderBy: { createdAt: 'asc' },
    });
    if (!task) throw new BadRequestException('没有待处理的审核任务');
    if (!this.isApprover(this.parseApprovers(task.approvers), user)) {
      throw new ForbiddenException('你不是当前节点的审核人');
    }
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw new NotFoundException('内容不存在');
    assertTransit(content.status, CONTENT_STATUS.REJECTED);

    await this.prisma.$transaction(async (tx) => {
      await tx.auditTask.update({ where: { id: task.id }, data: { status: AUDIT_TASK_STATUS.CANCELLED } });
      await tx.content.update({
        where: { id: contentId },
        data: { status: CONTENT_STATUS.REJECTED, currentAuditNode: null },
      });
      await tx.auditRecord.create({
        data: {
          contentId,
          flowNode: task.node,
          auditorId: user.id,
          result: AUDIT_RESULT.REJECT,
          comment: dto.comment,
        },
      });
    });

    await this.notifyService.send([content.createdBy], 'audit.result', {
      contentTitle: content.title,
      result: '审核驳回',
      comment: dto.comment ?? '',
    });
    return { success: true };
  }

  /**
   * 审核记录与任务历史。
   * @param contentId 内容 id
   * @param user 当前用户
   */
  async records(contentId: string, user: AuthUser) {
    const scopeWhere = await this.dataScope.buildWhere(user, {});
    const content = await this.prisma.content.findFirst({
      where: { AND: [{ id: contentId, deletedAt: null }, scopeWhere] },
      select: { id: true },
    });
    if (!content) throw new NotFoundException('内容不存在或无权访问');
    const [records, tasks] = await this.prisma.$transaction([
      this.prisma.auditRecord.findMany({ where: { contentId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.auditTask.findMany({ where: { contentId }, orderBy: { createdAt: 'asc' } }),
    ]);
    return {
      records: records.map((item) => ({ ...item, resultLabel: item.result === AUDIT_RESULT.PASS ? '通过' : '驳回' })),
      tasks: tasks.map((item) => ({
        ...item,
        approvers: this.parseApprovers(item.approvers),
        approvedBy: this.parseApprovers(item.approvedBy),
      })),
    };
  }

  /** 审核流程列表 */
  listFlows() {
    return this.prisma.auditFlow.findMany({ orderBy: { createdAt: 'asc' } });
  }

  /**
   * 新建审核流程。
   * @param dto 流程数据
   */
  async createFlow(dto: CreateAuditFlowDto) {
    return this.prisma.auditFlow.create({
      data: {
        name: dto.name,
        scopeType: dto.scopeType,
        scopeId: dto.scopeType === AUDIT_SCOPE.DEFAULT ? null : dto.scopeId ?? null,
        nodes: JSON.stringify(dto.nodes),
      },
    });
  }

  /**
   * 更新审核流程。
   * @param id 流程 id
   * @param dto 流程数据
   */
  async updateFlow(id: string, dto: UpdateAuditFlowDto) {
    const flow = await this.prisma.auditFlow.findUnique({ where: { id } });
    if (!flow) throw new NotFoundException('审核流程不存在');
    return this.prisma.auditFlow.update({
      where: { id },
      data: {
        name: dto.name,
        scopeType: dto.scopeType,
        scopeId: dto.scopeType === AUDIT_SCOPE.DEFAULT ? null : dto.scopeId ?? null,
        nodes: JSON.stringify(dto.nodes),
      },
    });
  }

  /**
   * 删除审核流程。
   * @param id 流程 id
   */
  async removeFlow(id: string) {
    const flow = await this.prisma.auditFlow.findUnique({ where: { id } });
    if (!flow) throw new NotFoundException('审核流程不存在');
    const running = await this.prisma.auditTask.count({
      where: { flowId: id, status: AUDIT_TASK_STATUS.PENDING },
    });
    if (running > 0) throw new BadRequestException('流程存在进行中的审核任务，无法删除');
    await this.prisma.auditFlow.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 扫描超时任务并发送提醒（scheduler 调用，幂等）。
   */
  async remindTimeoutTasks(): Promise<number> {
    const now = new Date();
    const tasks = await this.prisma.auditTask.findMany({
      where: { status: AUDIT_TASK_STATUS.PENDING, timeoutAt: { lt: now }, remindedAt: null },
      include: { content: { select: { title: true } } },
    });
    for (const task of tasks) {
      const approverIds = await this.resolveApproverUserIds(this.parseApprovers(task.approvers));
      if (approverIds.length) {
        await this.notifyService.send(approverIds, 'audit.task', {
          contentTitle: task.content?.title ?? '',
          nodeName: task.node,
          contentId: task.contentId,
          timeout: true,
        });
      }
      await this.prisma.auditTask.update({ where: { id: task.id }, data: { remindedAt: now } });
    }
    return tasks.length;
  }

  /**
   * 按 category → model → DEFAULT 顺序匹配审核流程。
   * @param categoryId 栏目 id
   * @param modelId 模型 id
   */
  private async matchFlow(categoryId: string, modelId: string) {
    const flows = await this.prisma.auditFlow.findMany({ orderBy: { createdAt: 'asc' } });
    const byCategory = flows.find((flow) => flow.scopeType === AUDIT_SCOPE.CATEGORY && flow.scopeId === categoryId);
    if (byCategory) return byCategory;
    const byModel = flows.find((flow) => flow.scopeType === AUDIT_SCOPE.MODEL && flow.scopeId === modelId);
    if (byModel) return byModel;
    return flows.find((flow) => flow.scopeType === AUDIT_SCOPE.DEFAULT) ?? null;
  }

  /**
   * 解析 JSON 数组为字符串数组。
   * @param raw JSON 文本
   */
  private parseApprovers(raw: string | null | undefined): string[] {
    return parseJson<string[]>(raw, []);
  }

  /**
   * 判断用户是否属于审批人集合（USER: / ROLE:）。
   * @param approvers 审批人标识
   * @param user 当前用户
   */
  private isApprover(approvers: string[], user: AuthUser): boolean {
    // 超级管理员可代为处理任一节点，避免流程阻塞
    if (user.roleCodes.includes('SUPER_ADMIN')) return true;
    return approvers.some((item) => {
      if (item === `USER:${user.id}`) return true;
      if (item.startsWith('ROLE:') && user.roleCodes.includes(item.slice(5))) return true;
      return false;
    });
  }

  /**
   * 把审批人标识解析为真实用户 id。
   * @param approvers 审批人标识
   */
  private async resolveApproverUserIds(approvers: string[]): Promise<string[]> {
    const userIds = approvers.filter((item) => item.startsWith('USER:')).map((item) => item.slice(5));
    const roleCodes = approvers.filter((item) => item.startsWith('ROLE:')).map((item) => item.slice(5));
    if (roleCodes.length) {
      const users = await this.prisma.userRole.findMany({
        where: { role: { code: { in: roleCodes } }, user: { deletedAt: null, status: 'ACTIVE' } },
        select: { userId: true },
      });
      users.forEach((item) => userIds.push(item.userId));
    }
    return [...new Set(userIds)];
  }

  /**
   * 判断内容是否在用户数据范围内。
   * @param user 当前用户
   * @param content 内容
   * @param categoryScope 已展开的栏目范围
   */
  private canAccess(user: AuthUser, content: Record<string, any>, categoryScope: string[]): boolean {
    if (user.roleCodes.includes('SUPER_ADMIN') || user.dataScope === DATA_SCOPE.ALL) return true;
    if (user.dataScope === DATA_SCOPE.SITE) return user.siteIds.includes(content.siteId);
    if (user.dataScope === DATA_SCOPE.CATEGORY) return categoryScope.includes(content.categoryId);
    return content.createdBy === user.id;
  }

  /**
   * 序列化审核节点（供前端表单提交）。
   * @param nodes 节点定义
   */
  serializeNodes(nodes: AuditFlowNodeDto[]): string {
    return stringifyJson(nodes) ?? '[]';
  }
}
