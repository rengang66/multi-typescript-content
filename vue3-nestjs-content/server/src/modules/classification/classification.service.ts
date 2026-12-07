import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildTree, wouldCreateCycle } from '../../common/utils/tree';
import { CreateClassificationDto, UpdateClassificationDto } from './dto/classification.dto';

/**
 * 分类服务：内存建树、层级校验防环、删除保护。
 */
@Injectable()
export class ClassificationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分类树（含内容数量）。
   */
  async tree() {
    return buildTree(await this.flatNodes());
  }

  /**
   * 分类扁平列表（含内容数量，便于前端树选择器搜索）。
   */
  async list() {
    return this.flatNodes();
  }

  /**
   * 新建分类。
   * @param dto 分类信息
   */
  async create(dto: CreateClassificationDto) {
    if (dto.parentId) await this.ensureExists(dto.parentId, '父分类不存在');
    return this.prisma.classification.create({
      data: { name: dto.name.trim(), parentId: dto.parentId ?? null, sort: dto.sort ?? 0 },
    });
  }

  /**
   * 更新分类（移动父节点时校验成环）。
   * @param id 分类 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateClassificationDto) {
    const current = await this.ensureExists(id);
    if (dto.parentId !== undefined) {
      if (dto.parentId !== null) {
        await this.ensureExists(dto.parentId, '父分类不存在');
        const all = await this.prisma.classification.findMany({ select: { id: true, parentId: true } });
        if (wouldCreateCycle(all, id, dto.parentId)) {
          throw new BadRequestException('不能把分类移动到自身或子分类下');
        }
      }
    }
    return this.prisma.classification.update({
      where: { id },
      data: {
        name: dto.name?.trim() ?? current.name,
        parentId: dto.parentId === undefined ? current.parentId : dto.parentId,
        sort: dto.sort ?? current.sort,
      },
    });
  }

  /**
   * 删除分类（存在子分类或内容时拒绝）。
   * @param id 分类 id
   */
  async remove(id: string) {
    await this.ensureExists(id);
    const [childCount, contentCount] = await this.prisma.$transaction([
      this.prisma.classification.count({ where: { parentId: id } }),
      this.prisma.contentClassification.count({ where: { classificationId: id, content: { deletedAt: null } } }),
    ]);
    if (childCount > 0) throw new BadRequestException('分类下存在子分类，无法删除');
    if (contentCount > 0) throw new BadRequestException(`分类下存在 ${contentCount} 条内容，无法删除`);
    await this.prisma.classification.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 查询全部分类并附带未删除内容数量。
   */
  private async flatNodes() {
    const rows = await this.prisma.classification.findMany({
      include: {
        _count: { select: { contents: { where: { content: { deletedAt: null } } } } },
      },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      parentId: row.parentId,
      name: row.name,
      sort: row.sort,
      createdAt: row.createdAt,
      contentCount: row._count.contents,
    }));
  }

  /**
   * 校验分类存在。
   * @param id 分类 id
   * @param message 自定义错误消息
   */
  private async ensureExists(id: string, message = '分类不存在') {
    const classification = await this.prisma.classification.findUnique({ where: { id } });
    if (!classification) throw new NotFoundException(message);
    return classification;
  }
}
