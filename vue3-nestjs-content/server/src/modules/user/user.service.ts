import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { USER_STATUS } from '../../common/constants/status';
import { AssignRolesDto, CreateUserDto, QueryUserDto, UpdateUserDto } from './dto/user.dto';

/** 用户对外字段选择：排除密码哈希 */
const USER_SELECT = {
  id: true,
  username: true,
  nickname: true,
  email: true,
  phone: true,
  avatar: true,
  status: true,
  failCount: true,
  lockedUntil: true,
  createdAt: true,
  updatedAt: true,
  roles: { include: { role: { select: { id: true, code: true, name: true } } } },
};

/**
 * 用户管理服务：CRUD、角色分配、密码重置。
 */
@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询用户。
   * @param query 查询条件
   */
  async list(query: QueryUserDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Record<string, unknown> = { deletedAt: null };
    if (query.keyword) {
      where.OR = [
        { username: { contains: query.keyword } },
        { nickname: { contains: query.keyword } },
        { email: { contains: query.keyword } },
      ];
    }
    if (query.status) where.status = query.status;
    if (query.roleId) where.roles = { some: { roleId: query.roleId } };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, select: USER_SELECT, orderBy: { createdAt: 'desc' }, skip: params.skip, take: params.take }),
    ]);
    return buildPageResult(
      total,
      rows.map((row) => ({
        ...row,
        roles: row.roles.map((item) => item.role),
      })),
      params,
    );
  }

  /**
   * 用户详情。
   * @param id 用户 id
   */
  async detail(id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: USER_SELECT });
    if (!user) throw new NotFoundException('用户不存在');
    return { ...user, roles: user.roles.map((item) => item.role) };
  }

  /**
   * 新建用户。
   * @param dto 用户信息
   */
  async create(dto: CreateUserDto) {
    const exists = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (exists) throw new BadRequestException('用户名已存在');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        passwordHash,
        nickname: dto.nickname ?? dto.username,
        email: dto.email,
        phone: dto.phone,
        status: dto.status ?? USER_STATUS.ACTIVE,
        roles: dto.roleIds?.length ? { create: dto.roleIds.map((roleId) => ({ roleId })) } : undefined,
      },
      select: USER_SELECT,
    });
    return { ...user, roles: user.roles.map((item) => item.role) };
  }

  /**
   * 更新用户。
   * @param id 用户 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateUserDto) {
    await this.ensureExists(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          nickname: dto.nickname,
          email: dto.email,
          phone: dto.phone,
          status: dto.status,
        },
      });
      if (dto.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        if (dto.roleIds.length) {
          await tx.userRole.createMany({ data: dto.roleIds.map((roleId) => ({ userId: id, roleId })) });
        }
      }
    });
    return this.detail(id);
  }

  /**
   * 软删除用户。
   * @param id 用户 id
   */
  async remove(id: string, operatorId: string) {
    if (id === operatorId) throw new BadRequestException('不能删除当前登录账号');
    await this.ensureExists(id);
    await this.prisma.user.update({ where: { id }, data: { deletedAt: new Date(), status: USER_STATUS.DISABLED } });
    return { success: true };
  }

  /**
   * 重置用户密码并解锁。
   * @param id 用户 id
   * @param password 新密码
   */
  async resetPassword(id: string, password: string) {
    await this.ensureExists(id);
    const passwordHash = await bcrypt.hash(password, 10);
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash, failCount: 0, lockedUntil: null, status: USER_STATUS.ACTIVE },
    });
    return { success: true };
  }

  /**
   * 重新分配角色。
   * @param id 用户 id
   * @param dto 角色 id 列表
   */
  async assignRoles(id: string, dto: AssignRolesDto) {
    await this.ensureExists(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      if (dto.roleIds.length) {
        await tx.userRole.createMany({ data: dto.roleIds.map((roleId) => ({ userId: id, roleId })) });
      }
    });
    return this.detail(id);
  }

  /**
   * 校验用户存在。
   * @param id 用户 id
   */
  private async ensureExists(id: string): Promise<void> {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException('用户不存在');
  }
}
