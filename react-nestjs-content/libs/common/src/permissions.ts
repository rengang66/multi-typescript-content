/** 权限种子：权限码为 <module>:<resource>:<action>，与接口 @RequirePermissions 严格一致 */
export interface PermissionSeed {
  code: string;
  name: string;
  type: 'MENU' | 'BUTTON' | 'API';
  parentCode?: string;
  sort?: number;
}

/** 角色种子（permissions 为 '*' 表示全部权限） */
export interface RoleSeed {
  code: string;
  name: string;
  dataScope: 'ALL' | 'SITE' | 'CATEGORY' | 'SELF';
  permissions: string[];
}

/** 全部权限码 */
export const PERMISSIONS = {
  contentView: 'content:content:view',
  contentCreate: 'content:content:create',
  contentUpdate: 'content:content:update',
  contentDelete: 'content:content:delete',
  contentSubmit: 'content:content:submit',
  contentPublish: 'content:content:publish',
  contentVersion: 'content:version:view',
  contentModelManage: 'content:model:manage',
  taxonomyManage: 'content:taxonomy:manage',
  auditView: 'content:audit:view',
  auditApprove: 'content:audit:approve',
  auditReject: 'content:audit:reject',
  auditFlowManage: 'content:flow:manage',
  sensitiveView: 'content:sensitive:view',
  sensitiveManage: 'content:sensitive:manage',
  publishView: 'publish:record:view',
  publishRetry: 'publish:record:retry',
  publishOffline: 'publish:record:offline',
  channelManage: 'publish:channel:manage',
  siteView: 'publish:site:view',
  siteManage: 'publish:site:manage',
  categoryView: 'publish:category:view',
  categoryManage: 'publish:category:manage',
  recommendView: 'publish:recommend:view',
  recommendManage: 'publish:recommend:manage',
  mediaView: 'media:media:view',
  mediaUpload: 'media:media:upload',
  mediaDelete: 'media:media:delete',
  folderManage: 'media:folder:manage',
  commentView: 'interaction:comment:view',
  commentManage: 'interaction:comment:manage',
  notificationView: 'interaction:notification:view',
  dashboardView: 'analytics:dashboard:view',
  reportExport: 'analytics:report:export',
  userView: 'auth:user:view',
  userManage: 'auth:user:manage',
  roleView: 'auth:role:view',
  roleManage: 'auth:role:manage',
  permissionView: 'auth:permission:view',
  configView: 'config:config:view',
  configManage: 'config:config:manage',
  logView: 'auth:log:view',
} as const;

/** 权限种子列表（写入 Permission 表） */
export const PERMISSION_SEEDS: PermissionSeed[] = [
  { code: PERMISSIONS.contentView, name: '查看内容', type: 'BUTTON' },
  { code: PERMISSIONS.contentCreate, name: '新建内容', type: 'BUTTON' },
  { code: PERMISSIONS.contentUpdate, name: '编辑内容', type: 'BUTTON' },
  { code: PERMISSIONS.contentDelete, name: '删除内容', type: 'BUTTON' },
  { code: PERMISSIONS.contentSubmit, name: '提交审核', type: 'BUTTON' },
  { code: PERMISSIONS.contentPublish, name: '发布内容', type: 'BUTTON' },
  { code: PERMISSIONS.contentVersion, name: '版本管理', type: 'BUTTON' },
  { code: PERMISSIONS.contentModelManage, name: '内容模型管理', type: 'BUTTON' },
  { code: PERMISSIONS.taxonomyManage, name: '分类标签管理', type: 'BUTTON' },
  { code: PERMISSIONS.auditView, name: '查看审核任务', type: 'BUTTON' },
  { code: PERMISSIONS.auditApprove, name: '审核通过', type: 'BUTTON' },
  { code: PERMISSIONS.auditReject, name: '审核驳回', type: 'BUTTON' },
  { code: PERMISSIONS.auditFlowManage, name: '审核流程管理', type: 'BUTTON' },
  { code: PERMISSIONS.sensitiveView, name: '查看敏感词', type: 'BUTTON' },
  { code: PERMISSIONS.sensitiveManage, name: '敏感词管理', type: 'BUTTON' },
  { code: PERMISSIONS.publishView, name: '查看发布记录', type: 'BUTTON' },
  { code: PERMISSIONS.publishRetry, name: '重试发布', type: 'BUTTON' },
  { code: PERMISSIONS.publishOffline, name: '下线内容', type: 'BUTTON' },
  { code: PERMISSIONS.channelManage, name: '渠道配置', type: 'BUTTON' },
  { code: PERMISSIONS.siteView, name: '查看站点', type: 'BUTTON' },
  { code: PERMISSIONS.siteManage, name: '站点管理', type: 'BUTTON' },
  { code: PERMISSIONS.categoryView, name: '查看栏目', type: 'BUTTON' },
  { code: PERMISSIONS.categoryManage, name: '栏目管理', type: 'BUTTON' },
  { code: PERMISSIONS.recommendView, name: '查看推荐位', type: 'BUTTON' },
  { code: PERMISSIONS.recommendManage, name: '推荐位管理', type: 'BUTTON' },
  { code: PERMISSIONS.mediaView, name: '查看媒体', type: 'BUTTON' },
  { code: PERMISSIONS.mediaUpload, name: '上传媒体', type: 'BUTTON' },
  { code: PERMISSIONS.mediaDelete, name: '删除媒体', type: 'BUTTON' },
  { code: PERMISSIONS.folderManage, name: '媒体文件夹管理', type: 'BUTTON' },
  { code: PERMISSIONS.commentView, name: '查看评论', type: 'BUTTON' },
  { code: PERMISSIONS.commentManage, name: '评论管理', type: 'BUTTON' },
  { code: PERMISSIONS.notificationView, name: '查看通知', type: 'BUTTON' },
  { code: PERMISSIONS.dashboardView, name: '查看看板', type: 'BUTTON' },
  { code: PERMISSIONS.reportExport, name: '导出报表', type: 'BUTTON' },
  { code: PERMISSIONS.userView, name: '查看用户', type: 'BUTTON' },
  { code: PERMISSIONS.userManage, name: '用户管理', type: 'BUTTON' },
  { code: PERMISSIONS.roleView, name: '查看角色', type: 'BUTTON' },
  { code: PERMISSIONS.roleManage, name: '角色管理', type: 'BUTTON' },
  { code: PERMISSIONS.permissionView, name: '查看权限', type: 'BUTTON' },
  { code: PERMISSIONS.configView, name: '查看配置', type: 'BUTTON' },
  { code: PERMISSIONS.configManage, name: '配置管理', type: 'BUTTON' },
  { code: PERMISSIONS.logView, name: '查看操作日志', type: 'BUTTON' },
];

/** 角色种子（SUPER_ADMIN 拥有通配权限） */
export const ROLE_SEEDS: RoleSeed[] = [
  { code: 'SUPER_ADMIN', name: '超级管理员', dataScope: 'ALL', permissions: ['*'] },
  {
    code: 'EDITOR',
    name: '内容编辑',
    dataScope: 'SELF',
    permissions: [
      PERMISSIONS.contentView,
      PERMISSIONS.contentCreate,
      PERMISSIONS.contentUpdate,
      PERMISSIONS.contentDelete,
      PERMISSIONS.contentSubmit,
      PERMISSIONS.contentVersion,
      PERMISSIONS.mediaView,
      PERMISSIONS.mediaUpload,
      PERMISSIONS.categoryView,
      PERMISSIONS.siteView,
      PERMISSIONS.notificationView,
    ],
  },
  {
    code: 'AUDITOR',
    name: '审核员',
    dataScope: 'ALL',
    permissions: [
      PERMISSIONS.contentView,
      PERMISSIONS.auditView,
      PERMISSIONS.auditApprove,
      PERMISSIONS.auditReject,
      PERMISSIONS.sensitiveView,
      PERMISSIONS.publishView,
      PERMISSIONS.notificationView,
      PERMISSIONS.dashboardView,
    ],
  },
];
