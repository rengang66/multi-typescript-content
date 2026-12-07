/** 内容状态集合（SQLite 无原生枚举，统一在此定义） */
export const CONTENT_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PUBLISHED',
  'OFFLINE',
  'ARCHIVED'
] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

/**
 * 内容状态机：唯一允许的流转关系
 * DRAFT/REJECTED → PENDING → APPROVED/REJECTED；APPROVED → PUBLISHED；PUBLISHED → OFFLINE
 */
export const CONTENT_STATUS_TRANSITIONS: Record<ContentStatus, ContentStatus[]> = {
  DRAFT: ['PENDING', 'ARCHIVED'],
  REJECTED: ['PENDING', 'ARCHIVED'],
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['OFFLINE', 'ARCHIVED'],
  OFFLINE: ['APPROVED', 'ARCHIVED'],
  ARCHIVED: []
}

/** 判断状态流转是否合法 */
export function canTransition(from: string, to: string): boolean {
  if (!(from in CONTENT_STATUS_TRANSITIONS)) return false
  return CONTENT_STATUS_TRANSITIONS[from as ContentStatus].includes(to as ContentStatus)
}

/** 人类可读状态文案 */
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  DRAFT: '草稿',
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  PUBLISHED: '已发布',
  OFFLINE: '已下线',
  ARCHIVED: '已归档'
}

/** 渠道集合 */
export const CHANNELS = ['WEB', 'APP', 'MINI', 'H5'] as const
export type Channel = (typeof CHANNELS)[number]

/** 审核步骤模式 */
export const AUDIT_MODES = ['ANY', 'ALL'] as const
export type AuditMode = (typeof AUDIT_MODES)[number]

/** 审核结果 */
export const AUDIT_RESULTS = ['PASS', 'REJECT'] as const

/** 评论状态 */
export const COMMENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const

/** 角色编码 */
export const ROLE_CODES = ['ADMIN', 'EDITOR', 'AUDITOR', 'OPERATOR'] as const
export type RoleCode = (typeof ROLE_CODES)[number]

/** 数据权限范围类型 */
export const SCOPE_TYPES = ['SITE', 'CATEGORY'] as const

/**
 * 权限字典：code -> 名称/类型
 * 权限码规则：{模块}:{对象}:{操作}
 */
export const PERMISSION_DEFINITIONS: { code: string; name: string; type: 'MENU' | 'BUTTON' | 'API' }[] = [
  { code: '*', name: '全部权限', type: 'API' },
  { code: 'content:article:view', name: '查看内容', type: 'MENU' },
  { code: 'content:article:create', name: '新建内容', type: 'BUTTON' },
  { code: 'content:article:update', name: '编辑内容', type: 'BUTTON' },
  { code: 'content:article:delete', name: '删除内容', type: 'BUTTON' },
  { code: 'content:article:audit', name: '审核内容', type: 'BUTTON' },
  { code: 'content:article:publish', name: '发布/下线', type: 'BUTTON' },
  { code: 'media:manage', name: '媒体库管理', type: 'MENU' },
  { code: 'category:manage', name: '栏目管理', type: 'MENU' },
  { code: 'model:manage', name: '内容模型管理', type: 'MENU' },
  { code: 'recommend:manage', name: '推荐位管理', type: 'MENU' },
  { code: 'comment:manage', name: '评论管理', type: 'MENU' },
  { code: 'stats:view', name: '统计看板', type: 'MENU' },
  { code: 'system:user:manage', name: '用户管理', type: 'MENU' },
  { code: 'system:role:manage', name: '角色权限管理', type: 'MENU' },
  { code: 'system:config:manage', name: '系统配置', type: 'MENU' },
  { code: 'system:sensitive:manage', name: '敏感词管理', type: 'MENU' },
  { code: 'system:workflow:manage', name: '工作流管理', type: 'MENU' },
  { code: 'system:log:view', name: '操作日志', type: 'MENU' }
]

/** 默认角色 -> 权限映射 */
export const ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  ADMIN: ['*'],
  EDITOR: [
    'content:article:view',
    'content:article:create',
    'content:article:update',
    'content:article:delete',
    'media:manage'
  ],
  AUDITOR: ['content:article:view', 'content:article:audit'],
  OPERATOR: [
    'content:article:view',
    'content:article:publish',
    'category:manage',
    'recommend:manage',
    'comment:manage',
    'stats:view'
  ]
}

/** 模型字段类型 */
export const FIELD_TYPES = [
  'text',
  'textarea',
  'richtext',
  'number',
  'date',
  'select',
  'image',
  'video',
  'file',
  'relation'
] as const
export type FieldType = (typeof FIELD_TYPES)[number]
