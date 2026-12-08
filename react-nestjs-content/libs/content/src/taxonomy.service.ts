import { Injectable } from '@nestjs/common';
import { bizError } from '../../common/src';
import { ContentPrismaService } from './prisma/content.prisma.service';

/** 分类树节点 */
interface ClassificationNode {
  id: string;
  parentId: string | null;
  name: string;
  path: string;
  sort: number;
  children: ClassificationNode[];
}

/**
 * 分类与标签服务（内容侧分类树、标签库）。
 */
@Injectable()
export class TaxonomyService {
  constructor(private readonly prisma: ContentPrismaService) {}

  /** 分类树 */
  async classificationTree(): Promise<ClassificationNode[]> {
    const list = await this.prisma.classification.findMany({ orderBy: { sort: 'asc' } });
    const childrenOf = (parentId: string | null): ClassificationNode[] =>
      list
        .filter((item) => (item.parentId ?? null) === parentId)
        .map((item) => ({ ...item, children: childrenOf(item.id) }));
    return childrenOf(null);
  }

  /**
   * 创建分类（物化路径）。
   * @param input 分类信息
   */
  async createClassification(input: { name: string; parentId?: string; sort?: number }) {
    const parentPath = input.parentId
      ? (await this.prisma.classification.findUnique({ where: { id: input.parentId } }))?.path
      : '';
    if (input.parentId && !parentPath) throw bizError.notFound('error.content.classificationNotFound');

    const created = await this.prisma.write(() =>
      this.prisma.classification.create({
        data: {
          name: input.name,
          parentId: input.parentId ?? null,
          sort: input.sort ?? 0,
          path: '',
        },
      }),
    );
    const path = parentPath ? `${parentPath}/${created.id}` : `/${created.id}`;
    await this.prisma.write(() =>
      this.prisma.classification.update({ where: { id: created.id }, data: { path } }),
    );
    return { id: created.id, path };
  }

  /**
   * 标签列表。
   * @param keyword 关键字
   */
  async listTags(keyword?: string) {
    return this.prisma.tag.findMany({
      where: keyword ? { name: { contains: keyword } } : undefined,
      orderBy: { useCount: 'desc' },
      take: 200,
    });
  }

  /**
   * 创建标签（同名幂等）。
   * @param name 标签名
   */
  async createTag(name: string) {
    const exists = await this.prisma.tag.findUnique({ where: { name } });
    if (exists) return { id: exists.id };
    const tag = await this.prisma.write(() => this.prisma.tag.create({ data: { name } }));
    return { id: tag.id };
  }

  /**
   * 删除标签（被引用时拒绝）。
   * @param id 标签 id
   */
  async removeTag(id: string) {
    const used = await this.prisma.contentTag.count({ where: { tagId: id } });
    if (used > 0) throw bizError.conflict('error.content.tagInUse');
    await this.prisma.write(() => this.prisma.tag.delete({ where: { id } }));
    return { success: true };
  }
}
