import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaClient as AuthClient } from '../packages/prisma/generated/auth';
import { PrismaClient as ContentClient } from '../packages/prisma/generated/content';
import { PrismaClient as PublishClient } from '../packages/prisma/generated/publish';
import { PrismaClient as ConfigClient } from '../packages/prisma/generated/config';
import { PERMISSION_SEEDS, ROLE_SEEDS, resolveDatabaseUrl } from '../libs/common/src';
import { CONFIG_SEEDS } from '../libs/config/src/config.constants';

/**
 * 初始化种子数据：权限/角色/用户、系统配置、站点栏目、内容模型、审核流程、敏感词与示例内容。
 * 幂等：重复执行不会产生重复数据。
 */
async function main(): Promise<void> {
  const auth = new AuthClient({ datasourceUrl: resolveDatabaseUrl('AUTH_DB_URL') });
  const content = new ContentClient({ datasourceUrl: resolveDatabaseUrl('CONTENT_DB_URL') });
  const publish = new PublishClient({ datasourceUrl: resolveDatabaseUrl('PUBLISH_DB_URL') });
  const config = new ConfigClient({ datasourceUrl: resolveDatabaseUrl('CONFIG_DB_URL') });

  try {
    // 1) 权限
    for (const seed of PERMISSION_SEEDS) {
      await auth.permission.upsert({
        where: { code: seed.code },
        create: { code: seed.code, name: seed.name, type: seed.type, sort: seed.sort ?? 0 },
        update: { name: seed.name, type: seed.type },
      });
    }
    const permissions = await auth.permission.findMany();
    const permissionByCode = new Map(permissions.map((item) => [item.code, item.id]));

    // 2) 角色
    for (const roleSeed of ROLE_SEEDS) {
      const role = await auth.role.upsert({
        where: { code: roleSeed.code },
        create: { code: roleSeed.code, name: roleSeed.name, dataScope: roleSeed.dataScope },
        update: { name: roleSeed.name, dataScope: roleSeed.dataScope },
      });
      const codes = roleSeed.permissions.includes('*') ? permissions.map((item) => item.code) : roleSeed.permissions;
      await auth.rolePermission.deleteMany({ where: { roleId: role.id } });
      const rows = codes
        .map((code) => permissionByCode.get(code))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: role.id, permissionId }));
      if (rows.length > 0) await auth.rolePermission.createMany({ data: rows });
    }

    // 3) 用户
    const users = [
      { username: process.env.SEED_ADMIN_USERNAME ?? 'admin', realName: '系统管理员', role: 'SUPER_ADMIN' },
      { username: 'editor', realName: '内容编辑', role: 'EDITOR' },
      { username: 'auditor', realName: '审核员', role: 'AUDITOR' },
    ];
    const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
    const passwordHash = await bcrypt.hash(password, 12);
    const userIds: Record<string, string> = {};
    for (const item of users) {
      const user = await auth.user.upsert({
        where: { username: item.username },
        create: {
          username: item.username,
          realName: item.realName,
          passwordHash,
          passwordChangedAt: new Date(),
          status: 'ACTIVE',
        },
        update: { passwordHash, passwordChangedAt: new Date() },
      });
      userIds[item.username] = user.id;
      const role = await auth.role.findUnique({ where: { code: item.role } });
      if (role) {
        await auth.userRole.deleteMany({ where: { userId: user.id } });
        await auth.userRole.create({ data: { userId: user.id, roleId: role.id } });
      }
    }

    // 4) 系统配置
    for (const seed of CONFIG_SEEDS) {
      await config.systemConfig.upsert({
        where: { key: seed.key },
        create: { key: seed.key, value: seed.value, group: seed.group, encrypted: seed.encrypted ?? false },
        update: {},
      });
    }

    // 5) 站点与栏目
    const site = await publish.site.upsert({
      where: { code: 'main' },
      create: { name: '主站', code: 'main', status: 1 },
      update: {},
    });
    const categoryNames = ['新闻中心', '产品中心', '公告通知'];
    const categoryIds: string[] = [];
    for (const [index, name] of categoryNames.entries()) {
      const existing = await publish.category.findFirst({ where: { siteId: site.id, name } });
      if (existing) {
        categoryIds.push(existing.id);
        continue;
      }
      const created = await publish.category.create({
        data: { siteId: site.id, name, sort: index, path: '', sortRule: 'WEIGHT' },
      });
      await publish.category.update({ where: { id: created.id }, data: { path: `/${created.id}` } });
      categoryIds.push(created.id);
    }

    // 6) 内容模型
    const model = await content.contentModel.upsert({
      where: { code: 'article' },
      create: {
        name: '通用文章',
        code: 'article',
        fields: {
          create: [
            { fieldKey: 'subtitle', name: '副标题', fieldType: 'TEXT', sort: 0 },
            { fieldKey: 'keywords', name: '关键词', fieldType: 'TEXT', sort: 1 },
            { fieldKey: 'expireAt', name: '有效期', fieldType: 'DATE', sort: 2 },
          ],
        },
      },
      update: {},
    });

    // 7) 审核流程（默认匹配全部）
    const flowExists = await content.auditFlow.findFirst({ where: { name: '默认审核流程' } });
    if (!flowExists) {
      await content.auditFlow.create({
        data: {
          name: '默认审核流程',
          scope: '*',
          nodes: {
            create: [
              {
                order: 1,
                mode: 'OR_SIGN',
                auditorType: 'ROLE',
                auditorIds: JSON.stringify([userIds.auditor]),
                timeoutHours: 24,
              },
            ],
          },
        },
      });
    }

    // 8) 敏感词
    const words = [
      { word: '赌博', block: true, level: 3 },
      { word: '暴力', block: true, level: 3 },
      { word: '违禁词', block: false, level: 1 },
    ];
    for (const word of words) {
      await content.sensitiveWord.upsert({
        where: { word: word.word },
        create: { word: word.word, block: word.block, level: word.level },
        update: {},
      });
    }

    // 9) 示例内容（仅首次）
    const contentCount = await content.content.count();
    if (contentCount === 0) {
      await content.content.create({
        data: {
          siteId: site.id,
          categoryId: categoryIds[0],
          modelId: model.id,
          type: 'ARTICLE',
          status: 'DRAFT',
          title: '欢迎使用 React + NestJS 内容管理系统',
          summary: '这是一条初始化示例内容，可直接编辑或删除。',
          body: '<p>系统已初始化完成，请先到「系统设置」中检查 OIDC 等配置。</p>',
          creatorId: userIds.editor ?? userIds.admin,
          currentVersion: 1,
        },
      });
    }

    console.log('种子数据初始化完成');
    console.log(`管理员账号：${users[0].username} / ${password}`);
    console.log('编辑账号：editor，审核账号：auditor（密码同上）');
  } finally {
    await Promise.all([auth.$disconnect(), content.$disconnect(), publish.$disconnect(), config.$disconnect()]);
  }
}

main().catch((error) => {
  console.error('种子数据初始化失败：', error);
  process.exit(1);
});
