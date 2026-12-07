import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignPermissionsDto, CreateRoleDto, UpdateRoleDto } from './dto/role.dto';

/**
 * 角色与权限服务。
 */
@Injectable()
export class RoleService {
  constructor(private readonly prisma: PrismaService) {}

  /** 角色列表（含权限 id 与用户数） */
  async list() {
    const roles = await this.prisma.role.findMany({
      include: {
        perms: { include: { permission: { select: { id: true, code: true, name: true, type: true } } } },
        _count: { select: { users: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      code: role.code,
      dataScope: role.dataScope,
      description: role.description,
      userCount: role._count.users,
      permissionIds: role.perms.map((item) => item.permission.id),
      permissions: role.perms.map((item) => item.permission),
    }));
  }

  /** 角色详情 */
  async detail(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { perms: { include: { permission: true } } },
    });
    if (!role) throw new NotFoundException('角色不存在');
    return {
      ...role,
      permissionIds: role.perms.map((item) => item.permissionId),
      permissions: role.perms.map((item) => item.permission),
    };
  }

  /**
   * 新建角色并可选绑定权限。
   * @param dto 角色信息
   */
  async create(dto: CreateRoleDto) {
    const exists = await this.prisma.role.findUnique({ where: { code: dto.code } });
    if (exists) throw new BadRequestException('角色编码已存在');
    const role = await this.prisma.role.create({
      data: {
        name: dto.name,
        code: dto.code,
        dataScope: dto.dataScope ?? 'SELF',
        description: dto.description,
        perms: dto.permissionIds?.length
          ? { create: dto.permissionIds.map((permissionId) => ({ permissionId })) }
          : undefined,
      },
    });
    return this.detail(role.id);
  }

  /**
   * 更新角色基础信息。
   * @param id 角色 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateRoleDto) {
    await this.ensureExists(id);
    await this.prisma.role.update({
      where: { id },
      data: { name: dto.name, dataScope: dto.dataScope, description: dto.description },
    });
    return this.detail(id);
  }

  /**
   * 删除角色（内置角色禁止删除）。
   * @param id 角色 id
   */
  async remove(id: string) {
    const role = await this.ensureExists(id);
    if (role.code === 'SUPER_ADMIN') throw new BadRequestException('超级管理员角色不可删除');
    const userCount = await this.prisma.userRole.count({ where: { roleId: id } });
    if (userCount > 0) throw new BadRequestException('角色下仍存在用户，无法删除');
    await this.prisma.role.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 重新分配角色权限。
   * @param id 角色 id
   * @param dto 权限 id 列表
   */
  async assignPermissions(id: string, dto: AssignPermissionsDto) {
    await this.ensureExists(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (dto.permissionIds.length) {
        await tx.rolePermission.createMany({
          data: dto.permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
        });
      }
    });
    return this.detail(id);
  }

  /** 全部权限（扁平 + 树） */
  async listPermissions() {
    const permissions = await this.prisma.permission.findMany({ orderBy: [{ sort: 'asc' }, { code: 'asc' }] });
    return { list: permissions, tree: this.buildTree(permissions) };
  }

  /**
   * 校验角色存在。
   * @param id 角色 id
   */
  private async ensureExists(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('角色不存在');
    return role;
  }

  /**
   * 依据 parentId 建权限树。
   * @param list 权限列表
   */
  private buildTree<T extends { id: string; parentId: string | null }>(list: T[]): Array<T & { children: T[] }> {
    const map = new Map<string, T & { children: T[] }>();
    list.forEach((item) => map.set(item.id, { ...item, children: [] }));
    const roots: Array<T & { children: T[] }> = [];
    list.forEach((item) => {
      const node = map.get(item.id)!;
      if (item.parentId && map.has(item.parentId)) {
        map.get(item.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots;
  }
}
