import { promises as fs } from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { PERMISSION_DEFINITIONS, ROLE_PERMISSIONS, type RoleCode } from '../src/lib/validators/enums'
import { generateAppCredentials } from '../src/lib/sign'

const prisma = new PrismaClient()

const ROLE_ROWS: { code: RoleCode; name: string; description: string }[] = [
  { code: 'ADMIN', name: '管理员', description: '拥有全部权限' },
  { code: 'EDITOR', name: '编辑', description: '内容创作与媒体管理' },
  { code: 'AUDITOR', name: '审核员', description: '内容审核与驳回' },
  { code: 'OPERATOR', name: '运营', description: '栏目、推荐位、评论与发布运营' }
]

/** 幂等执行 FTS5 脚本（按空行拆分语句，触发器内部的换行不拆） */
async function applyFtsSchema(): Promise<void> {
  const file = path.join(process.cwd(), 'scripts', 'fts.sql')
  const raw = await fs.readFile(file, 'utf8')
  const blocks = raw
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean)
  for (const statement of blocks) {
    await prisma.$executeRawUnsafe(statement)
  }
}

/** 初始化权限字典与默认角色 */
async function seedPermissionsAndRoles(): Promise<Record<RoleCode, string>> {
  for (const def of PERMISSION_DEFINITIONS) {
    await prisma.permission.upsert({
      where: { code: def.code },
      create: { code: def.code, name: def.name, type: def.type },
      update: { name: def.name, type: def.type }
    })
  }

  const roleIds = {} as Record<RoleCode, string>
  for (const row of ROLE_ROWS) {
    const role = await prisma.role.upsert({
      where: { code: row.code },
      create: { code: row.code, name: row.name, description: row.description },
      update: { name: row.name, description: row.description }
    })
    roleIds[row.code] = role.id
  }

  for (const row of ROLE_ROWS) {
    const codes = ROLE_PERMISSIONS[row.code]
    const permissions = await prisma.permission.findMany({ where: { code: { in: codes } } })
    await prisma.rolePermission.deleteMany({ where: { roleId: roleIds[row.code] } })
    if (permissions.length > 0) {
      await prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId: roleIds[row.code], permissionId: p.id }))
      })
    }
  }
  return roleIds
}

/** 初始化管理员账号（已存在则不覆盖密码） */
async function seedAdmin(adminRoleId: string): Promise<void> {
  const username = process.env.ADMIN_USERNAME ?? 'admin'
  const password = process.env.ADMIN_INIT_PASSWORD ?? 'Admin@12345'
  const existing = await prisma.user.findUnique({ where: { username } })
  const user =
    existing ??
    (await prisma.user.create({
      data: {
        username,
        passwordHash: await bcrypt.hash(password, 10),
        realName: '超级管理员',
        mustChangePwd: true,
        status: 'ACTIVE'
      }
    }))
  const link = await prisma.userRole.findUnique({
    where: { userId_roleId: { userId: user.id, roleId: adminRoleId } }
  })
  if (!link) {
    await prisma.userRole.create({ data: { userId: user.id, roleId: adminRoleId } })
  }
  if (!existing) {
    console.log(`[seed] 管理员已创建：${username}（初始密码来自 .env，首次登录需修改）`)
  }
}

/** 初始化站点、内容模型与示例栏目 */
async function seedSiteAndContent(): Promise<string> {
  let site = await prisma.site.findFirst({ where: { deletedAt: null } })
  if (!site) {
    site = await prisma.site.create({ data: { name: '主站', domain: 'localhost', status: 'ACTIVE' } })
  }

  const articleFields = [
    { key: 'source_url', label: '原文链接', type: 'text', required: false },
    { key: 'reading_time', label: '阅读时长（分钟）', type: 'number', required: false }
  ]
  const videoFields = [
    { key: 'video_url', label: '视频地址', type: 'video', required: true },
    { key: 'duration', label: '时长（秒）', type: 'number', required: false }
  ]
  const galleryFields = [{ key: 'images', label: '图集地址', type: 'textarea', required: false }]

  const models = [
    { name: 'article', label: '文章', fields: articleFields },
    { name: 'video', label: '视频', fields: videoFields },
    { name: 'gallery', label: '图集', fields: galleryFields }
  ]
  const modelIds: Record<string, string> = {}
  for (const model of models) {
    const row = await prisma.contentModel.upsert({
      where: { name: model.name },
      create: { name: model.name, label: model.label, fields: JSON.stringify(model.fields) },
      update: { label: model.label }
    })
    modelIds[model.name] = row.id
  }

  const categories = [
    { name: '新闻资讯', slug: 'news', model: 'article', sort: 1 },
    { name: '产品动态', slug: 'product', model: 'article', sort: 2 },
    { name: '视频中心', slug: 'videos', model: 'video', sort: 3 }
  ]
  for (const cat of categories) {
    const exists = await prisma.category.findFirst({ where: { siteId: site.id, slug: cat.slug } })
    if (!exists) {
      await prisma.category.create({
        data: {
          siteId: site.id,
          name: cat.name,
          slug: cat.slug,
          modelId: modelIds[cat.model],
          sort: cat.sort,
          status: 'ACTIVE'
        }
      })
    }
  }
  return site.id
}

/** 初始化默认审核流程 */
async function seedWorkflow(): Promise<void> {
  const exists = await prisma.workflow.findFirst({ where: { categoryId: null, deletedAt: null } })
  if (!exists) {
    await prisma.workflow.create({
      data: {
        name: '默认审核流程',
        categoryId: null,
        steps: JSON.stringify([{ step: 1, roleCodes: ['AUDITOR'], mode: 'ANY' }]),
        timeoutHours: 24,
        enabled: true
      }
    })
  }
}

/** 初始化敏感词示例 */
async function seedSensitiveWords(): Promise<void> {
  const words = ['示例违禁词', '赌博', '诈骗']
  for (const word of words) {
    await prisma.sensitiveWord.upsert({
      where: { word },
      create: { word, category: '示例', enabled: true },
      update: {}
    })
  }
}

/** 初始化系统配置 */
async function seedConfigs(siteId: string): Promise<void> {
  const configs: Record<string, unknown> = {
    'site.defaultSiteId': siteId,
    'upload.imageMaxSizeMb': 10,
    'upload.videoMaxSizeMb': 200,
    'upload.docMaxSizeMb': 50,
    'publish.defaultChannels': ['WEB', 'APP'],
    'audit.timeoutHours': 24,
    'audit.autoPublish': false,
    'sensitive.enabled': true,
    'logs.retentionDays': 180,
    'backup.retentionDays': 30
  }
  for (const [key, value] of Object.entries(configs)) {
    await prisma.systemConfig.upsert({
      where: { key },
      create: { key, value: JSON.stringify(value) },
      update: {}
    })
  }
}

/** 初始化开放 API 应用凭证（secret 只打印一次） */
async function seedApiKey(): Promise<void> {
  const count = await prisma.apiKey.count()
  if (count > 0) return
  const credentials = generateAppCredentials()
  await prisma.apiKey.create({
    data: {
      name: '默认站点',
      appKey: credentials.appKey,
      secretHash: credentials.secretCipher,
      scopes: JSON.stringify(['content:read', 'metrics:write']),
      rateLimit: 120,
      enabled: true
    }
  })
  console.log('[seed] 已生成开放 API 凭证（请妥善保存，secret 只显示一次）：')
  console.log(`       X-App-Key: ${credentials.appKey}`)
  console.log(`       secret   : ${credentials.secret}`)
}

async function main(): Promise<void> {
  console.log('[seed] 开始初始化 nextjs-content 数据…')
  const roleIds = await seedPermissionsAndRoles()
  await seedAdmin(roleIds.ADMIN)
  const siteId = await seedSiteAndContent()
  await seedWorkflow()
  await seedSensitiveWords()
  await seedConfigs(siteId)
  await seedApiKey()
  await applyFtsSchema()
  console.log('[seed] 完成')
}

main()
  .catch((error) => {
    console.error('[seed] 失败：', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
