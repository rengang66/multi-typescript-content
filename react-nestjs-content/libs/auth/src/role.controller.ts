import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { OperationLog, PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import { roleSchema } from './auth.dto';
import { RoleService } from './role.service';

/**
 * 角色接口。
 */
@Controller('roles')
export class RoleController {
  constructor(private readonly roles: RoleService) {}

  /** 角色列表 */
  @Get()
  @RequirePermissions(PERMISSIONS.roleView)
  async list() {
    return this.roles.listRoles();
  }

  /**
   * 创建角色。
   * @param body 角色信息
   */
  @Post()
  @RequirePermissions(PERMISSIONS.roleManage)
  @OperationLog('auth:role:create', 'Role')
  async create(@Body(zodPipe(roleSchema)) body: z.infer<typeof roleSchema>) {
    return this.roles.createRole(body);
  }

  /**
   * 更新角色。
   * @param id 角色 id
   * @param body 更新内容
   */
  @Put(':id')
  @RequirePermissions(PERMISSIONS.roleManage)
  @OperationLog('auth:role:update', 'Role')
  async update(@Param('id') id: string, @Body(zodPipe(roleSchema.partial())) body: z.infer<typeof roleSchema>) {
    return this.roles.updateRole(id, body);
  }

  /**
   * 删除角色。
   * @param id 角色 id
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.roleManage)
  @OperationLog('auth:role:delete', 'Role')
  async remove(@Param('id') id: string) {
    return this.roles.removeRole(id);
  }
}

/**
 * 权限接口（只读）。
 */
@Controller('permissions')
export class PermissionController {
  constructor(private readonly roles: RoleService) {}

  /** 权限树 */
  @Get()
  @RequirePermissions(PERMISSIONS.permissionView)
  async tree() {
    return this.roles.permissionTree();
  }
}
