import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserService } from './user.service';
import { AssignRolesDto, CreateUserDto, QueryUserDto, ResetPasswordDto, UpdateUserDto } from './dto/user.dto';
import { CurrentUser, Log, Perm } from '../../common/decorators';

/** 用户管理接口 */
@ApiTags('用户管理')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  /** 分页查询用户 */
  @Get()
  @Perm('user:view')
  @ApiOperation({ summary: '分页查询用户' })
  list(@Query() query: QueryUserDto) {
    return this.userService.list(query);
  }

  /** 用户详情 */
  @Get(':id')
  @Perm('user:view')
  @ApiOperation({ summary: '用户详情' })
  detail(@Param('id') id: string) {
    return this.userService.detail(id);
  }

  /** 新建用户 */
  @Post()
  @Perm('user:manage')
  @Log('user.create', 'user')
  @ApiOperation({ summary: '新建用户' })
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  /** 更新用户 */
  @Put(':id')
  @Perm('user:manage')
  @Log('user.update', 'user')
  @ApiOperation({ summary: '更新用户' })
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  /** 删除用户 */
  @Delete(':id')
  @Perm('user:manage')
  @Log('user.delete', 'user')
  @ApiOperation({ summary: '删除用户' })
  remove(@Param('id') id: string, @CurrentUser('id') operatorId: string) {
    return this.userService.remove(id, operatorId);
  }

  /** 分配角色 */
  @Put(':id/roles')
  @Perm('user:manage')
  @Log('user.assignRoles', 'user')
  @ApiOperation({ summary: '分配角色' })
  assignRoles(@Param('id') id: string, @Body() dto: AssignRolesDto) {
    return this.userService.assignRoles(id, dto);
  }

  /** 重置密码 */
  @Put(':id/password')
  @Perm('user:manage')
  @Log('user.resetPassword', 'user')
  @ApiOperation({ summary: '重置密码' })
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.userService.resetPassword(id, dto.password);
  }
}
