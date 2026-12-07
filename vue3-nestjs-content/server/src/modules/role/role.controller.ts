import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleService } from './role.service';
import { AssignPermissionsDto, CreateRoleDto, UpdateRoleDto } from './dto/role.dto';
import { Log, Perm } from '../../common/decorators';

/** 角色与权限接口 */
@ApiTags('角色权限')
@Controller()
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  /** 角色列表 */
  @Get('roles')
  @Perm('role:view')
  @ApiOperation({ summary: '角色列表' })
  list() {
    return this.roleService.list();
  }

  /** 角色详情 */
  @Get('roles/:id')
  @Perm('role:view')
  @ApiOperation({ summary: '角色详情' })
  detail(@Param('id') id: string) {
    return this.roleService.detail(id);
  }

  /** 新建角色 */
  @Post('roles')
  @Perm('role:manage')
  @Log('role.create', 'role')
  @ApiOperation({ summary: '新建角色' })
  create(@Body() dto: CreateRoleDto) {
    return this.roleService.create(dto);
  }

  /** 更新角色 */
  @Put('roles/:id')
  @Perm('role:manage')
  @Log('role.update', 'role')
  @ApiOperation({ summary: '更新角色' })
  update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.roleService.update(id, dto);
  }

  /** 删除角色 */
  @Delete('roles/:id')
  @Perm('role:manage')
  @Log('role.delete', 'role')
  @ApiOperation({ summary: '删除角色' })
  remove(@Param('id') id: string) {
    return this.roleService.remove(id);
  }

  /** 分配权限 */
  @Put('roles/:id/permissions')
  @Perm('role:manage')
  @Log('role.assignPermissions', 'role')
  @ApiOperation({ summary: '分配角色权限' })
  assignPermissions(@Param('id') id: string, @Body() dto: AssignPermissionsDto) {
    return this.roleService.assignPermissions(id, dto);
  }

  /** 全部权限列表与树 */
  @Get('permissions')
  @Perm('role:view')
  @ApiOperation({ summary: '权限列表与树' })
  permissions() {
    return this.roleService.listPermissions();
  }
}
