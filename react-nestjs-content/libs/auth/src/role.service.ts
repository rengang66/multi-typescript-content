import { Injectable } from '@nestjs/common';
import { bizError } from '../../common/src';
import { AuthPrismaService } from './prisma/auth.prisma.service';
import { AUTH_ERRORS } from './auth.constants';
import { BusinessException } from '../../common/src';

/**
 * 角色与权限服务：角色 CRUD、权限分配与权限树。
 */
@Injectable()
export class RoleService {
  constructor(private readonly prisma: AuthPrismaService) {}

  /** 角色列表（含权限 id） */
  async listRoles() {
    const roles = await this.prisma.role.findMany({ orderBy: { createdAt: 'asc' } });
    const rolePerms = await this.prisma.rolePermission.findMany();
    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      dataScope: role.dataScope,
      scopeValue: role.scopeValue ? (JSON.parse(role.scopeValue) as string[]) : [],
      permissionIds: rolePerms.filter((item) => item.roleId === role.id).map((item) => item.permissionId),
    }));
  }

  /**
   * 创建角色。
   * @param input 角色信息
   */
  async createRole(input: {
    code?: string;
    name: string;
    dataScope: string;
    scopeValue?: string[];
    permissionIds?: string[];
  }): Promise<{ id: string }> {
    const code = input.code ?? `ROLE_${Date.now()}`;
    const exists = await this.prisma.role.findUnique({ where: { code } });
    if (exists) throw bizError.conflict('error.auth.roleCodeExists');

    const role = await this.prisma.write(() =>
      this.prisma.role.create({
        data: {
          code,
          name: input.name,
          dataScope: input.dataScope,
          scopeValue: input.scopeValue ? JSON.stringify(input.scopeValue) : null,
        },
      }),
    );
    await this.replacePermissions(role.id, input.permissionIds ?? []);
    return { id: role.id };
  }

  /**
   * 更新角色。
   * @param id 角色 id
   * @param input 更新内容
   */
  async updateRole(
    id: string,
    input: { name?: string; dataScope?: string; scopeValue?: string[]; permissionIds?: string[] },
  ): Promise<{ success: boolean }> {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw bizError.notFound('error.auth.roleNotFound');

    await this.prisma.write(() =>
      this.prisma.role.update({
        where: { id },
        data: {
          name: input.name,
          dataScope: input.dataScope,
          scopeValue: input.scopeValue ? JSON.stringify(input.scopeValue) : undefined,
        },
      }),
    );
    if (input.permissionIds) await this.replacePermissions(id, input.permissionIds);
    return { success: true };
  }

  /**
   * 删除角色（被用户引用时拒绝）。
   * @param id 角色 id
   */
  async removeRole(id: string): Promise<{ success: boolean }> {
    const used = await this.prisma.userRole.count({ where: { roleId: id } });
    if (used > 0) {
      throw new BusinessException(AUTH_ERRORS.ROLE_IN_USE, 'error.auth.roleInUse', 409, { count: used });
    }
    await this.prisma.write(async () => {
      await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });
      await this.prisma.role.delete({ where: { id } });
    });
    return { success: true };
  }

  /** 权限树 */
  async permissionTree() {
    const perms = await this.prisma.permission.findMany({ orderBy: [{ sort: 'asc' }, { code: 'asc' }] });
    const byParent = new Map<string | null, typeof perms>();
    for (const perm of perms) {
      const key = perm.parentId ?? null;
      const list = byParent.get(key) ?? [];
      list.push(perm);
      byParent.set(key, list);
    }
    const build = (parentId: string | null): unknown[] =>
      (byParent.get(parentId) ?? []).map((perm) => ({
        id: perm.id,
        code: perm.code,
        name: perm.name,
        type: perm.type,
        children: build(perm.id),
      }));
    return build(null);
  }

  /**
   * 重建角色权限关系。
   * @param roleId 角色 id
   * @param permissionIds 权限 id 列表
   */
  private async replacePermissions(roleId: string, permissionIds: string[]): Promise<void> {
    await this.prisma.write(async () => {
      await this.prisma.rolePermission.deleteMany({ where: { roleId } });
      if (permissionIds.length > 0) {
        await this.prisma.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        });
      }
    });
  }
}
