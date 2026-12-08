import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentUser,
  OperationLog,
  PERMISSIONS,
  RequirePermissions,
  zodPipe,
  type AuthUser,
} from '../../common/src';
import { createUserSchema, updateUserSchema, userListQuerySchema } from './auth.dto';
import { UserService } from './user.service';

/**
 * 用户管理接口。
 */
@Controller('users')
export class UserController {
  constructor(private readonly users: UserService) {}

  /**
   * 用户分页列表。
   * @param query 分页与关键字
   */
  @Get()
  @RequirePermissions(PERMISSIONS.userView)
  async list(@Query(zodPipe(userListQuerySchema)) query: z.infer<typeof userListQuerySchema>) {
    return this.users.list(query);
  }

  /**
   * 创建用户。
   * @param body 用户信息
   */
  @Post()
  @RequirePermissions(PERMISSIONS.userManage)
  @OperationLog('auth:user:create', 'User')
  async create(@Body(zodPipe(createUserSchema)) body: z.infer<typeof createUserSchema>) {
    return this.users.create(body);
  }

  /**
   * 更新用户。
   * @param id 用户 id
   * @param body 更新内容
   */
  @Put(':id')
  @RequirePermissions(PERMISSIONS.userManage)
  @OperationLog('auth:user:update', 'User')
  async update(@Param('id') id: string, @Body(zodPipe(updateUserSchema)) body: z.infer<typeof updateUserSchema>) {
    return this.users.update(id, body);
  }

  /**
   * 删除用户。
   * @param id 用户 id
   * @param user 当前用户
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.userManage)
  @OperationLog('auth:user:delete', 'User')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.remove(id, user.id);
  }
}
