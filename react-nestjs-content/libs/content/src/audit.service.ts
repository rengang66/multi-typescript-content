import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BusinessException, bizError, stripHtml, type AuthUser } from '../../common/src';
import { CONTENT_ERRORS, CONTENT_STATUS } from './content.constants';
import { ContentPrismaService } from './prisma/content.prisma.service';
import { ContentStateService } from './content-state.service';
import { SensitiveService } from './sensitive.service';
import { VersionService } from './version.service';

/** 审核流节点定义 */
interface FlowNode {
  id: string;
  order: number;
  mode: string;
  auditorType: string;
  auditorIds: string;
  timeoutHours: number | null;
}

/**
 * 审核引擎：提交、会签/或签推进、驳回、超时提醒与审核记录。
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: ContentPrismaService,
    private readonly state: ContentStateService,
    private readonly sensitive: SensitiveService,
    private readonly versions: VersionService,
    private readonly events: EventEmitter2,
  ) {}

  /** 审核流程列表（含节点） */
  async listFlows() {
    return this.prisma.auditFlow.findMany({ include: { nodes: { orderBy: { order: 'asc' } } } });
  }

  /**
   * 创建审核流程。
   * @param input 流程定义
   */
  async createFlow(input: {
    name: string;
    scope: string;
    nodes: Array<{ mode: string; auditorType: string; auditorIds: string[]; timeoutHours?: number }>;
  }) {
    if (!input.nodes.length) throw bizError.badRequest('error.content.auditFlowEmpty');
    const flow = await this.prisma.write(() =>
      this.prisma.auditFlow.create({
        data: {
          name: input.name,
          scope: input.scope,
          nodes: {
            create: input.nodes.map((node, index) => ({
              order: index + 1,
              mode: node.mode,
              auditorType: node.auditorType,
              auditorIds: JSON.stringify(node.auditorIds),
              timeoutHours: node.timeoutHours ?? null,
            })),
          },
        },
      }),
    );
    return { id: flow.id };
  }

  /**
   * 提交审核：敏感词拦截、保存版本、生成首节点任务。
   * @param contentId 内容 id
   * @param user 当前用户
   */
  async submit(contentId: string, user: AuthUser) {
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content || content.deletedAt) throw bizError.notFound('error.content.notFound');
    if (![CONTENT_STATUS.DRAFT, CONTENT_STATUS.REJECTED].includes(content.status as 'DRAFT')) {
      throw new BusinessException(CONTENT_ERRORS.INVALID_TRANSITION, 'error.content.invalidTransition', 400, {
        from: content.status,
        to: CONTENT_STATUS.PENDING,
      });
    }

    this.sensitive.assertNotBlocked(`${content.title} ${stripHtml(content.body)}`);

    const tagIds = (await this.prisma.contentTag.findMany({ where: { contentId } })).map((item) => item.tagId);
    await this.versions.saveVersion(contentId, user.id, tagIds);
    await this.state.changeStatus(contentId, CONTENT_STATUS.PENDING);

    const flow = await this.matchFlow(content.siteId, content.categoryId, content.type);
    if (!flow || flow.nodes.length === 0) {
      // 无匹配流程：走合法两步迁移自动通过，并留下系统审核记录
      await this.state.changeStatus(contentId, CONTENT_STATUS.AUDITING);
      const contentAfter = await this.prisma.content.findUnique({ where: { id: contentId } });
      await this.prisma.write(() =>
        this.prisma.auditRecord.create({
          data: {
            taskId: `auto-${contentId}`,
            contentId,
            nodeId: 'auto',
            auditorId: 'system',
            result: 'APPROVE',
            comment: 'auto approve (no audit flow)',
          },
        }),
      );
      await this.state.changeStatus(contentId, CONTENT_STATUS.APPROVED);
      return { status: CONTENT_STATUS.APPROVED, autoApproved: true, version: contentAfter?.currentVersion };
    }

    const firstNode = flow.nodes[0];
    await this.createTask(contentId, flow.id, firstNode);
    await this.state.changeStatus(contentId, CONTENT_STATUS.AUDITING);
    this.notifyAuditors(firstNode, content.title, contentId);

    return { status: CONTENT_STATUS.AUDITING, flowId: flow.id, nodeOrder: firstNode.order };
  }

  /**
   * 审核通过（会签需全部通过，或签单人通过即推进）。
   * @param taskId 任务 id
   * @param user 当前用户
   * @param comment 意见
   */
  async approve(taskId: string, user: AuthUser, comment?: string) {
    const task = await this.loadPendingTask(taskId);
    const content = await this.prisma.content.findUnique({ where: { id: task.contentId } });
    if (!content) throw bizError.notFound('error.content.notFound');
    const node = await this.prisma.auditNode.findUnique({ where: { id: task.nodeId } });
    if (!node) throw new BusinessException(CONTENT_ERRORS.AUDIT_TASK_INVALID, 'error.content.auditNodeMissing', 400);

    await this.prisma.write(() =>
      this.prisma.auditRecord.create({
        data: {
          taskId,
          contentId: task.contentId,
          nodeId: task.nodeId,
          auditorId: user.id,
          result: 'APPROVE',
          comment: comment ?? null,
        },
      }),
    );

    if (node.mode === 'COUNTERSIGN') {
      const required = this.parseAuditorIds(node.auditorIds).length || 1;
      const approved = await this.prisma.auditRecord.count({
        where: { contentId: task.contentId, nodeId: task.nodeId, result: 'APPROVE' },
      });
      if (approved < required) {
        return { waiting: true, approved, required };
      }
    }

    await this.prisma.write(() => this.prisma.auditTask.update({ where: { id: taskId }, data: { status: 'DONE' } }));

    const nextNode = await this.prisma.auditNode.findFirst({
      where: { flowId: task.flowId, order: { gt: task.order } },
      orderBy: { order: 'asc' },
    });
    if (nextNode) {
      await this.createTask(task.contentId, task.flowId, nextNode);
      this.notifyAuditors(nextNode, content.title, task.contentId);
      return { advanced: true, nodeOrder: nextNode.order };
    }

    await this.state.changeStatus(task.contentId, CONTENT_STATUS.APPROVED);
    this.events.emit('notification.dispatch', {
      userIds: [content.creatorId],
      type: 'audit.result',
      titleKey: 'notification.auditApproved.title',
      titleArgs: { title: content.title },
      bodyKey: 'notification.auditApproved.body',
    });
    return { approved: true };
  }

  /**
   * 驳回：任务取消、内容置 REJECTED 并通知作者。
   * @param taskId 任务 id
   * @param user 当前用户
   * @param comment 驳回意见
   */
  async reject(taskId: string, user: AuthUser, comment: string) {
    const task = await this.loadPendingTask(taskId);
    const content = await this.prisma.content.findUnique({ where: { id: task.contentId } });
    if (!content) throw bizError.notFound('error.content.notFound');

    await this.prisma.write(async () => {
      await this.prisma.auditRecord.create({
        data: {
          taskId,
          contentId: task.contentId,
          nodeId: task.nodeId,
          auditorId: user.id,
          result: 'REJECT',
          comment,
        },
      });
      await this.prisma.auditTask.updateMany({
        where: { contentId: task.contentId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
    });
    await this.state.changeStatus(task.contentId, CONTENT_STATUS.REJECTED);
    this.events.emit('notification.dispatch', {
      userIds: [content.creatorId],
      type: 'audit.result',
      titleKey: 'notification.auditRejected.title',
      titleArgs: { title: content.title },
      bodyKey: 'notification.auditRejected.body',
      bodyArgs: { comment },
    });
    return { rejected: true };
  }

  /**
   * 待审核任务列表（含内容标题快照）。
   * @param status 任务状态，默认 PENDING
   */
  async listTasks(status = 'PENDING') {
    const tasks = await this.prisma.auditTask.findMany({ where: { status }, orderBy: { createdAt: 'asc' } });
    const contents = tasks.length
      ? await this.prisma.content.findMany({ where: { id: { in: tasks.map((task) => task.contentId) } } })
      : [];
    const map = new Map(contents.map((content) => [content.id, content]));
    return tasks.map((task) => {
      const content = map.get(task.contentId);
      return {
        ...task,
        contentTitle: content?.title ?? '',
        contentStatus: content?.status ?? '',
        siteId: content?.siteId,
        categoryId: content?.categoryId,
        creatorId: content?.creatorId,
      };
    });
  }

  /**
   * 审核记录查询。
   * @param contentId 内容 id，可选
   */
  async listRecords(contentId?: string) {
    return this.prisma.auditRecord.findMany({
      where: contentId ? { contentId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  /**
   * 超时任务提醒（仅一次，由 scheduler 调用）。
   */
  async handleTimeouts(): Promise<number> {
    const now = new Date();
    const tasks = await this.prisma.auditTask.findMany({
      where: { status: 'PENDING', dueAt: { lt: now }, reminded: false },
    });
    for (const task of tasks) {
      await this.prisma.write(() =>
        this.prisma.auditTask.update({ where: { id: task.id }, data: { reminded: true } }),
      );
      const node = await this.prisma.auditNode.findUnique({ where: { id: task.nodeId } });
      if (node) this.notifyAuditors(node, `任务 ${task.id} 已超时`, task.contentId);
    }
    if (tasks.length > 0) this.logger.warn(`审核超时提醒 ${tasks.length} 条`);
    return tasks.length;
  }

  /**
   * 生成审核任务（含超时时间）。
   * @param contentId 内容 id
   * @param flowId 流程 id
   * @param node 节点
   */
  private async createTask(contentId: string, flowId: string, node: FlowNode): Promise<void> {
    const dueAt = node.timeoutHours ? new Date(Date.now() + node.timeoutHours * 60 * 60 * 1000) : null;
    await this.prisma.write(() =>
      this.prisma.auditTask.create({
        data: { contentId, flowId, nodeId: node.id, order: node.order, status: 'PENDING', dueAt },
      }),
    );
  }

  /**
   * 按 scope 匹配审核流程（支持 * 与 JSON 条件）。
   * @param siteId 站点
   * @param categoryId 栏目
   * @param type 内容类型
   */
  private async matchFlow(siteId: string, categoryId: string, type: string) {
    const flows = await this.prisma.auditFlow.findMany({ include: { nodes: { orderBy: { order: 'asc' } } } });
    for (const flow of flows) {
      if (flow.scope === '*') return flow;
      try {
        const scope = JSON.parse(flow.scope) as { siteId?: string; categoryId?: string; type?: string };
        if (
          (!scope.siteId || scope.siteId === siteId) &&
          (!scope.categoryId || scope.categoryId === categoryId) &&
          (!scope.type || scope.type === type)
        ) {
          return flow;
        }
      } catch {
        if (flow.scope === siteId || flow.scope === categoryId || flow.scope === type) return flow;
      }
    }
    return null;
  }

  /**
   * 发送审核任务通知给节点审核人。
   * @param node 节点
   * @param contentTitle 内容标题
   * @param contentId 内容 id
   */
  private notifyAuditors(node: FlowNode, contentTitle: string, contentId: string): void {
    const auditors = this.parseAuditorIds(node.auditorIds);
    this.events.emit('notification.dispatch', {
      userIds: auditors,
      type: 'audit.task.created',
      titleKey: 'notification.auditTask.title',
      titleArgs: { title: contentTitle },
      bodyKey: 'notification.auditTask.body',
      bodyArgs: { contentId },
    });
  }

  /**
   * 解析节点审核人 id 列表。
   * @param raw JSON 文本
   */
  private parseAuditorIds(raw: string): string[] {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }

  /**
   * 读取 PENDING 任务，否则报 20006。
   * @param taskId 任务 id
   */
  private async loadPendingTask(taskId: string) {
    const task = await this.prisma.auditTask.findUnique({ where: { id: taskId } });
    if (!task || task.status !== 'PENDING') {
      throw new BusinessException(CONTENT_ERRORS.AUDIT_TASK_INVALID, 'error.content.auditTaskInvalid', 400, {
        taskId,
      });
    }
    return task;
  }
}
