import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { BusinessException, bizError, pageArgs, pageResult, type PageQuery } from '../../common/src';
import { AuthPrismaService } from './prisma/auth.prisma.service';
import { AUTH_ERRORS } from './auth.constants';

/** 用户列表行（含角色） */
interface UserRow {
  id: string;
  username: string;
  realName: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  locale: string;
  createdAt: Date;
  roles: Array<{ id: string; code: string; name: string }>;
}

/**
 * 用户管理服务。
 */
@Injectable()
export class UserService {
  constructor(private readonly prisma: AuthPrismaService) {}

  /**
   * 分页查询用户。
   * @param query 分页与过滤条件
   */
  async list(query: PageQuery & { keyword?: string; status?: string }): Promise<{
    list: UserRow[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { username: { contains: query.keyword } },
              { realName: { contains: query.keyword } },
              { email: { contains: query.keyword } },
            ],
          }
        : {}),
    };
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.user.count({ where }),
    ]);

    const userIds = users.map((user) => user.id);
    const userRoles = userIds.length
      ? await this.prisma.userRole.findMany({ where: { userId: { in: userIds } } })
      : [];
    const roleIds = Array.from(new Set(userRoles.map((item) => item.roleId)));
    const roles = roleIds.length ? await this.prisma.role.findMany({ where: { id: { in: roleIds } } }) : [];
    const roleMap = new Map(roles.map((role) => [role.id, role]));

    const list = users.map((user) => ({
      id: user.id,
      username: user.username,
      realName: user.realName,
      email: user.email,
      phone: user.phone,
      status: user.status,
      locale: user.locale,
      createdAt: user.createdAt,
      roles: userRoles
        .filter((item) => item.userId === user.id)
        .map((item) => {
          const role = roleMap.get(item.roleId);
          return role ? { id: role.id, code: role.code, name: role.name } : null;
        })
        .filter((role): role is { id: string; code: string; name: string } => role !== null),
    }));

    return pageResult(list, total, query);
  }

  /**
   * 创建用户。
   * @param input 用户信息
   */
  async create(input: {
    username: string;
    password?: string;
    realName: string;
    email?: string;
    phone?: string;
    status?: string;
    roleIds: string[];
  }): Promise<{ id: string }> {
    const exists = await this.prisma.user.findUnique({ where: { username: input.username } });
    if (exists) {
      throw new BusinessException(AUTH_ERRORS.USERNAME_EXISTS, 'error.auth.usernameExists', 409);
    }
    const passwordHash = await bcrypt.hash(input.password ?? 'ChangeMe@123', 12);
    const user = await this.prisma.write(() =>
      this.prisma.user.create({
        data: {
          username: input.username,
          passwordHash,
          realName: input.realName,
          email: input.email,
          phone: input.phone,
          status: input.status ?? 'ACTIVE',
          passwordChangedAt: new Date(),
          roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
        },
      }),
    );
    return { id: user.id };
  }

  /**
   * 更新用户与角色。
   * @param id 用户 id
   * @param input 更新内容
   */
  async update(
    id: string,
    input: {
      realName?: string;
      email?: string;
      phone?: string;
      status?: string;
      locale?: string;
      roleIds?: string[];
    },
  ): Promise<{ success: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw bizError.notFound('error.auth.userNotFound');

    await this.prisma.write(async () => {
      await this.prisma.user.update({
        where: { id },
        data: {
          realName: input.realName,
          email: input.email,
          phone: input.phone,
          status: input.status,
          locale: input.locale,
        },
      });
      if (input.roleIds) {
        await this.prisma.userRole.deleteMany({ where: { userId: id } });
        if (input.roleIds.length > 0) {
          await this.prisma.userRole.createMany({
            data: input.roleIds.map((roleId) => ({ userId: id, roleId })),
          });
        }
      }
    });
    return { success: true };
  }

  /**
   * 删除用户（同时清理角色关系与 Refresh Token）。
   * @param id 用户 id
   * @param operatorId 操作人 id（禁止删除自己）
   */
  async remove(id: string, operatorId: string): Promise<{ success: boolean }> {
    if (id === operatorId) {
      throw bizError.badRequest('error.auth.cannotDeleteSelf');
    }
    await this.prisma.write(async () => {
      await this.prisma.userRole.deleteMany({ where: { userId: id } });
      await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
      await this.prisma.user.delete({ where: { id } });
    });
    return { success: true };
  }
}
