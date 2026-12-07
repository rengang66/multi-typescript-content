/**
 * Prisma Seed：初始化管理员、角色权限、站点栏目、内容模型、审核流程与基础配置。
 * 所有写入均使用 upsert / findFirst 判断，可重复执行。
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  AUDIT_MODE,
  AUDIT_SCOPE,
  AUDIT_TASK_STATUS,
  CHANNEL_CODE,
  COMMENT_AUDIT_MODE,
  CONTENT_STATUS,
  DATA_SCOPE,
  PUBLISH_STATUS,
  SENSITIVE_LEVEL,
} from '../src/common/constants/status';
import { MenuDefinition, MENU_DEFINITIONS, BUTTON_PERMISSIONS, flattenMenuPermissions } from '../src/common/constants/permissions';

const prisma = new PrismaClient();

/** 角色权限映射：超级管理员自动拥有全部权限 */
const ROLE_DEFINITIONS: Array<{ code: string; name: string; dataScope: string; description: string; permissions: string[] | 'ALL' }> = [
  {
    code: 'SUPER_ADMIN',
    name: '超级管理员',
    dataScope: DATA_SCOPE.ALL,
    description: '系统最高权限，拥有全部菜单与操作权限',
    permissions: 'ALL',
  },
  {
    code: 'EDITOR',
    name: '编辑',
    dataScope: DATA_SCOPE.SELF,
    description: '负责内容创作、草稿维护与提交审核',
    permissions: [
      'menu:dashboard',
      'menu:content',
      'menu:content:list',
      'menu:content:edit',
      'menu:content:versions',
      'menu:content:preview',
      'content:view',
      'content:create',
      'content:update',
      'content:submit',
      'content:preview',
      'content:version',
      'menu:media',
      'media:view',
      'media:upload',
      'menu:taxonomy',
      'menu:taxonomy:tag',
      'menu:taxonomy:classification',
      'tag:view',
      'classification:view',
    ],
  },
  {
    code: 'AUDITOR',
    name: '审核员',
    dataScope: DATA_SCOPE.CATEGORY,
    description: '负责内容多级审核与敏感词把关',
    permissions: [
      'menu:dashboard',
      'menu:content',
      'menu:content:list',
      'menu:content:preview',
      'content:view',
      'content:preview',
      'menu:audit',
      'menu:audit:pending',
      'menu:audit:flows',
      'menu:audit:sensitive',
      'audit:view',
      'audit:pass',
      'audit:reject',
      'audit-flow:manage',
      'sensitive:view',
      'sensitive:manage',
      'menu:mobile',
    ],
  },
  {
    code: 'OPERATOR',
    name: '运营',
    dataScope: DATA_SCOPE.SITE,
    description: '负责发布、推荐位、媒体与评论运营',
    permissions: [
      'menu:dashboard',
      'menu:content',
      'menu:content:list',
      'menu:content:preview',
      'content:view',
      'content:preview',
      'menu:publish',
      'menu:publish:records',
      'menu:publish:channels',
      'publish:view',
      'publish:execute',
      'publish:offline',
      'publish:retry',
      'channel:manage',
      'menu:site',
      'menu:site:list',
      'menu:site:category',
      'menu:site:recommend',
      'site:view',
      'category:view',
      'recommend:view',
      'recommend:manage',
      'menu:media',
      'media:view',
      'media:upload',
      'media:delete',
      'menu:taxonomy',
      'menu:taxonomy:tag',
      'menu:taxonomy:classification',
      'tag:view',
      'tag:manage',
      'classification:view',
      'menu:comment',
      'comment:view',
      'comment:manage',
      'menu:stats',
      'stats:view',
    ],
  },
  {
    code: 'ANALYST',
    name: '分析师',
    dataScope: DATA_SCOPE.SITE,
    description: '只读查看内容与统计分析',
    permissions: [
      'menu:dashboard',
      'menu:content',
      'menu:content:list',
      'menu:content:preview',
      'content:view',
      'content:preview',
      'menu:stats',
      'stats:view',
      'stats:export',
    ],
  },
];

/**
 * 写入权限：菜单权限按父子顺序，按钮权限挂到所属菜单。
 */
async function seedPermissions(): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  const menuSeeds = flattenMenuPermissions();
  for (const item of menuSeeds) {
    const parentId = item.parentCode ? idMap.get(item.parentCode) : undefined;
    const record = await prisma.permission.upsert({
      where: { code: item.code },
      update: { name: item.name, type: item.type, parentId: parentId ?? null, sort: item.sort ?? 0 },
      create: {
        code: item.code,
        name: item.name,
        type: item.type,
        parentId: parentId ?? null,
        sort: item.sort ?? 0,
      },
    });
    idMap.set(item.code, record.id);
  }
  for (const item of BUTTON_PERMISSIONS) {
    const parentId = item.parentCode ? idMap.get(item.parentCode) : undefined;
    const record = await prisma.permission.upsert({
      where: { code: item.code },
      update: { name: item.name, type: item.type, parentId: parentId ?? null, sort: item.sort ?? 0 },
      create: {
        code: item.code,
        name: item.name,
        type: item.type,
        parentId: parentId ?? null,
        sort: item.sort ?? 0,
      },
    });
    idMap.set(item.code, record.id);
  }
  return idMap;
}

/**
 * 写入默认角色并绑定权限。
 */
async function seedRoles(permissionIdMap: Map<string, string>): Promise<Map<string, string>> {
  const roleIdMap = new Map<string, string>();
  for (const role of ROLE_DEFINITIONS) {
    const record = await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name, dataScope: role.dataScope, description: role.description },
      create: {
        code: role.code,
        name: role.name,
        dataScope: role.dataScope,
        description: role.description,
      },
    });
    roleIdMap.set(role.code, record.id);

    const targetCodes = role.permissions === 'ALL' ? [...permissionIdMap.keys()] : role.permissions;
    for (const code of targetCodes) {
      const permissionId = permissionIdMap.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: record.id, permissionId } },
        update: {},
        create: { roleId: record.id, permissionId },
      });
    }
  }
  return roleIdMap;
}

/**
 * 写入管理员账号与角色关联。
 */
async function seedAdmin(roleIdMap: Map<string, string>): Promise<string> {
  const department = await prisma.department.findFirst({ where: { name: '内容中心' } });
  const deptId =
    department?.id ??
    (
      await prisma.department.create({
        data: { name: '内容中心', sort: 1 },
      })
    ).id;

  const passwordHash = bcrypt.hashSync('Admin@123', 10);
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { nickname: '超级管理员', status: 'ACTIVE', departmentId: deptId },
    create: {
      username: 'admin',
      passwordHash,
      nickname: '超级管理员',
      email: 'admin@example.com',
      status: 'ACTIVE',
      departmentId: deptId,
    },
  });
  const superRoleId = roleIdMap.get('SUPER_ADMIN');
  if (superRoleId) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: superRoleId } },
      update: {},
      create: { userId: admin.id, roleId: superRoleId },
    });
  }
  return admin.id;
}

/**
 * 写入默认站点与栏目树。
 */
async function seedSiteAndCategories(): Promise<{ siteId: string; categoryIds: Record<string, string> }> {
  const site = await prisma.site.upsert({
    where: { code: 'MAIN' },
    update: { name: '主站', status: 'ACTIVE' },
    create: { name: '主站', code: 'MAIN', domain: 'http://localhost:3000', status: 'ACTIVE' },
  });

  const findOrCreate = async (name: string, parentId: string | null, modelCode: string, sort: number) => {
    const model = await prisma.contentModel.findUnique({ where: { code: modelCode } });
    const existing = await prisma.category.findFirst({ where: { siteId: site.id, name, parentId } });
    if (existing) return existing;
    return prisma.category.create({
      data: {
        siteId: site.id,
        name,
        parentId,
        modelId: model?.id,
        sort,
        status: 'ACTIVE',
        sortRule: 'WEIGHT_DESC',
      },
    });
  };

  const news = await findOrCreate('新闻中心', null, 'ARTICLE', 1);
  const company = await findOrCreate('公司动态', news.id, 'ARTICLE', 1);
  const industry = await findOrCreate('行业资讯', news.id, 'ARTICLE', 2);
  const product = await findOrCreate('产品中心', null, 'GALLERY', 2);
  const help = await findOrCreate('帮助中心', null, 'ARTICLE', 3);

  return {
    siteId: site.id,
    categoryIds: {
      news: news.id,
      company: company.id,
      industry: industry.id,
      product: product.id,
      help: help.id,
    },
  };
}

/**
 * 写入默认内容模型与动态字段。
 */
async function seedContentModels(): Promise<Record<string, string>> {
  const definitions = [
    {
      code: 'ARTICLE',
      name: '文章',
      description: '通用新闻/资讯类内容',
      fields: [
        { fieldKey: 'authorName', label: '作者署名', type: 'text', required: false, sort: 1 },
        { fieldKey: 'sourceUrl', label: '来源链接', type: 'text', required: false, sort: 2 },
        { fieldKey: 'digest', label: '内容摘要', type: 'textarea', required: false, sort: 3 },
      ],
    },
    {
      code: 'GALLERY',
      name: '图文',
      description: '图集型内容',
      fields: [
        { fieldKey: 'coverImage', label: '主图', type: 'image', required: true, sort: 1 },
        { fieldKey: 'images', label: '图集', type: 'image', required: false, sort: 2, rules: { max: 9 } },
        { fieldKey: 'caption', label: '图片说明', type: 'textarea', required: false, sort: 3 },
      ],
    },
    {
      code: 'VIDEO',
      name: '视频',
      description: '视频类内容',
      fields: [
        { fieldKey: 'videoUrl', label: '视频地址', type: 'video', required: true, sort: 1 },
        { fieldKey: 'duration', label: '时长（秒）', type: 'number', required: false, sort: 2 },
        { fieldKey: 'poster', label: '视频封面', type: 'image', required: false, sort: 3 },
      ],
    },
  ];

  const result: Record<string, string> = {};
  for (const model of definitions) {
    const record = await prisma.contentModel.upsert({
      where: { code: model.code },
      update: { name: model.name, description: model.description },
      create: { code: model.code, name: model.name, description: model.description },
    });
    result[model.code] = record.id;
    for (const field of model.fields) {
      await prisma.contentModelField.upsert({
        where: { modelId_fieldKey: { modelId: record.id, fieldKey: field.fieldKey } },
        update: {
          label: field.label,
          type: field.type,
          required: field.required,
          sort: field.sort,
          rules: field.rules ? JSON.stringify(field.rules) : null,
        },
        create: {
          modelId: record.id,
          fieldKey: field.fieldKey,
          label: field.label,
          type: field.type,
          required: field.required,
          sort: field.sort,
          rules: field.rules ? JSON.stringify(field.rules) : null,
        },
      });
    }
  }
  return result;
}

/**
 * 写入默认审核流程（一审 → 终审）。
 */
async function seedAuditFlow(): Promise<string> {
  const existing = await prisma.auditFlow.findFirst({ where: { scopeType: AUDIT_SCOPE.DEFAULT } });
  const nodes = [
    { node: 'FIRST', name: '一审', mode: AUDIT_MODE.OR, approvers: ['ROLE:AUDITOR'], timeoutHours: 24 },
    { node: 'FINAL', name: '终审', mode: AUDIT_MODE.OR, approvers: ['ROLE:SUPER_ADMIN'], timeoutHours: 48 },
  ];
  if (existing) {
    const updated = await prisma.auditFlow.update({
      where: { id: existing.id },
      data: { name: '默认审核流程', nodes: JSON.stringify(nodes) },
    });
    return updated.id;
  }
  const created = await prisma.auditFlow.create({
    data: { name: '默认审核流程', scopeType: AUDIT_SCOPE.DEFAULT, nodes: JSON.stringify(nodes) },
  });
  return created.id;
}

/**
 * 写入系统配置与发布渠道配置。
 */
async function seedConfigs(): Promise<void> {
  const configs = [
    { key: 'upload.maxSize', value: '10485760', group: 'upload', description: '单文件最大字节数' },
    {
      key: 'upload.allowedMime',
      value: 'image/jpeg,image/png,image/gif,image/webp,video/mp4,audio/mpeg,application/pdf',
      group: 'upload',
      description: '允许上传的 MIME 列表',
    },
    { key: 'watermark.enabled', value: 'true', group: 'watermark', description: '是否启用图片水印' },
    { key: 'watermark.text', value: '内容管理系统', group: 'watermark', description: '水印文字' },
    { key: 'comment.auditMode', value: COMMENT_AUDIT_MODE.PRE, group: 'comment', description: '评论审核模式' },
    { key: 'site.defaultSiteCode', value: 'MAIN', group: 'site', description: '默认站点编码' },
    { key: 'security.loginFailLimit', value: '5', group: 'security', description: '登录失败锁定阈值' },
    { key: 'security.loginLockMinutes', value: '15', group: 'security', description: '锁定时长（分钟）' },
    { key: 'notify.emailEnabled', value: 'false', group: 'notify', description: '是否启用邮件通知' },
    { key: 'stats.defaultRangeDays', value: '30', group: 'stats', description: '统计默认时间范围（天）' },
  ];
  for (const item of configs) {
    await prisma.systemConfig.upsert({
      where: { key: item.key },
      update: { group: item.group, description: item.description },
      create: item,
    });
  }

  const channels = [
    { code: CHANNEL_CODE.WEB, name: 'Web 站点' },
    { code: CHANNEL_CODE.APP, name: 'App' },
    { code: CHANNEL_CODE.MINI, name: '小程序' },
    { code: CHANNEL_CODE.H5, name: 'H5' },
    { code: CHANNEL_CODE.THIRD, name: '第三方渠道' },
  ];
  for (const item of channels) {
    await prisma.channelConfig.upsert({
      where: { code: item.code },
      update: { name: item.name },
      create: { ...item, enabled: true },
    });
  }

  const app = await prisma.openApiApp.findUnique({ where: { appKey: 'cms-demo-app' } });
  if (!app) {
    await prisma.openApiApp.create({
      data: {
        appKey: 'cms-demo-app',
        appSecret: 'demo-app-secret-please-change',
        name: '演示应用',
        status: 'ACTIVE',
        rateLimit: 60,
      },
    });
  }
}

/**
 * 写入演示标签、分类、推荐位与敏感词。
 */
async function seedTaxonomy(): Promise<{ tagIds: string[] }> {
  const tagNames = ['行业动态', '产品发布', '技术分享', '运营活动'];
  const tagIds: string[] = [];
  for (const name of tagNames) {
    const tag = await prisma.tag.upsert({ where: { name }, update: {}, create: { name } });
    tagIds.push(tag.id);
  }

  const classifications = ['新闻', '公告', '教程'];
  for (const name of classifications) {
    const existing = await prisma.classification.findFirst({ where: { name, parentId: null } });
    if (!existing) await prisma.classification.create({ data: { name, sort: 1 } });
  }

  const slot = await prisma.recommendSlot.findFirst({ where: { name: '首页焦点图' } });
  if (!slot) {
    await prisma.recommendSlot.create({
      data: {
        name: '首页焦点图',
        siteId: (await prisma.site.findUnique({ where: { code: 'MAIN' } }))?.id ?? '',
        position: 'home_banner',
        size: '1200x600',
        fillMode: 'MANUAL',
      },
    });
  }

  const words = [
    { word: '赌博', level: SENSITIVE_LEVEL.HIGH, category: '违禁' },
    { word: '诈骗', level: SENSITIVE_LEVEL.HIGH, category: '违禁' },
    { word: '违禁品', level: SENSITIVE_LEVEL.HIGH, category: '违禁' },
    { word: '敏感示例', level: SENSITIVE_LEVEL.NORMAL, category: '示例' },
    { word: '绝对化用语', level: SENSITIVE_LEVEL.NORMAL, category: '广告法' },
  ];
  for (const item of words) {
    await prisma.sensitiveWord.upsert({
      where: { word: item.word },
      update: { level: item.level, category: item.category },
      create: item,
    });
  }
  return { tagIds };
}

/**
 * 写入演示内容、审核任务与统计数据。
 */
async function seedDemoContents(
  adminId: string,
  siteId: string,
  categoryIds: Record<string, string>,
  modelIds: Record<string, string>,
  tagIds: string[],
): Promise<void> {
  const articleModelId = modelIds.ARTICLE;
  const definitions = [
    {
      title: '内容管理系统正式上线',
      categoryId: categoryIds.company,
      status: CONTENT_STATUS.PUBLISHED,
      publishedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      summary: '全新的内容生产、审核与多渠道发布平台正式上线。',
      body: '<p>经过团队持续打磨，内容管理系统正式上线，支持多级审核与多渠道发布。</p>',
      weight: 100,
      topFlag: true,
    },
    {
      title: '2026 内容运营趋势解读',
      categoryId: categoryIds.industry,
      status: CONTENT_STATUS.PUBLISHED,
      publishedAt: new Date(Date.now() - 5 * 24 * 3600 * 1000),
      summary: '从内容工业化到精细化运营，解读今年的内容趋势。',
      body: '<p>内容运营正在从粗放投放走向精细化运营，数据驱动成为共识。</p>',
      weight: 60,
      topFlag: false,
    },
    {
      title: '新品发布预告（草稿）',
      categoryId: categoryIds.product,
      status: CONTENT_STATUS.DRAFT,
      publishedAt: null,
      summary: '新品发布活动预告，待补充详细信息。',
      body: '<p>新品即将发布，敬请期待。</p>',
      weight: 10,
      topFlag: false,
    },
    {
      title: '审核中的示例内容',
      categoryId: categoryIds.industry,
      status: CONTENT_STATUS.AUDITING,
      publishedAt: null,
      summary: '用于演示审核中心与审核流程的内容。',
      body: '<p>这是一条审核中的示例内容，可在审核中心进行通过或驳回。</p>',
      weight: 20,
      topFlag: false,
    },
  ];

  for (const item of definitions) {
    const existing = await prisma.content.findFirst({ where: { title: item.title, deletedAt: null } });
    const content =
      existing ??
      (await prisma.content.create({
        data: {
          siteId,
          categoryId: item.categoryId,
          modelId: articleModelId,
          title: item.title,
          summary: item.summary,
          body: item.body,
          bodyFormat: 'HTML',
          status: item.status,
          publishedAt: item.publishedAt,
          weight: item.weight,
          topFlag: item.topFlag,
          createdBy: adminId,
          extFields: JSON.stringify({ authorName: '内容团队' }),
        },
      }));

    if (!existing) {
      await prisma.contentVersion.create({
        data: {
          contentId: content.id,
          version: 1,
          snapshot: JSON.stringify({ title: content.title, body: content.body, status: content.status }),
          createdBy: adminId,
        },
      });
      if (tagIds[0]) {
        await prisma.contentTag.upsert({
          where: { contentId_tagId: { contentId: content.id, tagId: tagIds[0] } },
          update: {},
          create: { contentId: content.id, tagId: tagIds[0] },
        });
      }
      if (item.status === CONTENT_STATUS.PUBLISHED) {
        for (const channel of [CHANNEL_CODE.WEB, CHANNEL_CODE.H5]) {
          await prisma.publishRecord.create({
            data: {
              contentId: content.id,
              channel,
              action: 'PUBLISH',
              status: PUBLISH_STATUS.SUCCESS,
              operatorId: adminId,
              message: 'seed 初始化发布成功',
            },
          });
        }
      }
    }
  }

  // 审核中内容创建一条待办审核任务
  const auditing = await prisma.content.findFirst({ where: { title: '审核中的示例内容', deletedAt: null } });
  const flow = await prisma.auditFlow.findFirst({ where: { scopeType: AUDIT_SCOPE.DEFAULT } });
  if (auditing && flow) {
    const task = await prisma.auditTask.findFirst({ where: { contentId: auditing.id, status: AUDIT_TASK_STATUS.PENDING } });
    if (!task) {
      await prisma.auditTask.create({
        data: {
          contentId: auditing.id,
          flowId: flow.id,
          node: 'FIRST',
          mode: AUDIT_MODE.OR,
          approvers: JSON.stringify(['ROLE:AUDITOR']),
          status: AUDIT_TASK_STATUS.PENDING,
          timeoutAt: new Date(Date.now() + 24 * 3600 * 1000),
        },
      });
      await prisma.content.update({ where: { id: auditing.id }, data: { currentAuditNode: 'FIRST' } });
    }
  }

  // 近 7 天访问指标
  const published = await prisma.content.findMany({ where: { status: CONTENT_STATUS.PUBLISHED, deletedAt: null } });
  for (const content of published) {
    for (let day = 0; day < 7; day += 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - day);
      await prisma.contentMetric.upsert({
        where: { contentId_date: { contentId: content.id, date } },
        update: {},
        create: {
          contentId: content.id,
          date,
          views: 100 + day * 7,
          likes: 10 + day,
          comments: 2 + day,
          shares: 1 + day,
        },
      });
    }
  }

  const welcome = await prisma.notifyMessage.findFirst({ where: { userId: adminId, title: '欢迎使用内容管理系统' } });
  if (!welcome) {
    await prisma.notifyMessage.create({
      data: {
        userId: adminId,
        title: '欢迎使用内容管理系统',
        content: '系统已初始化完成，请先完善系统配置并创建内容。',
        channel: 'INBOX',
      },
    });
  }
}

/** 主流程 */
async function main(): Promise<void> {
  const permissionIdMap = await seedPermissions();
  const roleIdMap = await seedRoles(permissionIdMap);
  const adminId = await seedAdmin(roleIdMap);
  const modelIds = await seedContentModels();
  const { siteId, categoryIds } = await seedSiteAndCategories();
  await seedAuditFlow();
  await seedConfigs();
  const { tagIds } = await seedTaxonomy();
  await seedDemoContents(adminId, siteId, categoryIds, modelIds, tagIds);
  console.log('[seed] 初始化完成：admin / Admin@123');
  console.log(`[seed] 菜单数=${MENU_DEFINITIONS.length}，按钮权限数=${BUTTON_PERMISSIONS.length}`);
}

main()
  .catch((error) => {
    console.error('[seed] 初始化失败：', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
