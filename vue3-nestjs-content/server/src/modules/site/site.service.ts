import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSiteDto, UpdateSiteDto } from './dto/site.dto';

/**
 * 站点管理服务。
 */
@Injectable()
export class SiteService {
  constructor(private readonly prisma: PrismaService) {}

  /** 站点列表（含栏目数） */
  async list() {
    const sites = await this.prisma.site.findMany({
      include: { _count: { select: { categories: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return sites.map((site) => ({
      id: site.id,
      name: site.name,
      code: site.code,
      domain: site.domain,
      status: site.status,
      categoryCount: site._count.categories,
      createdAt: site.createdAt,
    }));
  }

  /** 站点详情 */
  async detail(id: string) {
    const site = await this.prisma.site.findUnique({ where: { id } });
    if (!site) throw new NotFoundException('站点不存在');
    return site;
  }

  /**
   * 新建站点。
   * @param dto 站点信息
   */
  async create(dto: CreateSiteDto) {
    const exists = await this.prisma.site.findUnique({ where: { code: dto.code } });
    if (exists) throw new BadRequestException('站点编码已存在');
    return this.prisma.site.create({ data: dto });
  }

  /**
   * 更新站点。
   * @param id 站点 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateSiteDto) {
    await this.detail(id);
    return this.prisma.site.update({ where: { id }, data: dto });
  }

  /**
   * 删除站点（存在栏目时拒绝）。
   * @param id 站点 id
   */
  async remove(id: string) {
    await this.detail(id);
    const categoryCount = await this.prisma.category.count({ where: { siteId: id } });
    if (categoryCount > 0) throw new BadRequestException('站点下存在栏目，无法删除');
    await this.prisma.site.delete({ where: { id } });
    return { success: true };
  }
}
