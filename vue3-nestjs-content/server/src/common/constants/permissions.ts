/**
 * 权限与菜单定义：Seed 数据、RBAC 校验与前端动态路由共用同一份定义。
 */
import { PERMISSION_TYPE } from './status';

/** 权限种子结构 */
export interface PermissionSeed {
  code: string;
  name: string;
  type: 'MENU' | 'BUTTON' | 'API';
  parentCode?: string;
  sort?: number;
}

/** 系统菜单（后端据此过滤生成 profile.menus） */
export interface MenuDefinition {
  code: string;
  name: string;
  path: string;
  component: string;
  icon?: string;
  hidden?: boolean;
  children?: MenuDefinition[];
}

/** 静态菜单定义：code 即菜单权限码 */
export const MENU_DEFINITIONS: MenuDefinition[] = [
  {
    code: 'menu:dashboard',
    name: '数据看板',
    path: '/dashboard',
    component: 'dashboard/index',
    icon: 'DashboardOutlined',
  },
  {
    code: 'menu:content',
    name: '内容管理',
    path: '/content',
    component: 'RouteView',
    icon: 'FileTextOutlined',
    children: [
      { code: 'menu:content:list', name: '内容列表', path: '/content/list', component: 'content/list' },
      {
        code: 'menu:content:edit',
        name: '编辑内容',
        path: '/content/edit/:id?',
        component: 'content/edit',
        hidden: true,
      },
      {
        code: 'menu:content:versions',
        name: '版本管理',
        path: '/content/versions/:id',
        component: 'content/versions',
        hidden: true,
      },
      {
        code: 'menu:content:preview',
        name: '内容预览',
        path: '/content/preview/:id',
        component: 'content/preview',
        hidden: true,
      },
    ],
  },
  {
    code: 'menu:audit',
    name: '内容审核',
    path: '/audit',
    component: 'RouteView',
    icon: 'SafetyCertificateOutlined',
    children: [
      { code: 'menu:audit:pending', name: '待审核', path: '/audit/pending', component: 'audit/pending' },
      { code: 'menu:audit:flows', name: '审核流程', path: '/audit/flows', component: 'audit/flows' },
      { code: 'menu:audit:sensitive', name: '敏感词库', path: '/audit/sensitive', component: 'audit/sensitive' },
    ],
  },
  {
    code: 'menu:publish',
    name: '发布管理',
    path: '/publish',
    component: 'RouteView',
    icon: 'SendOutlined',
    children: [
      { code: 'menu:publish:records', name: '发布记录', path: '/publish/records', component: 'publish/records' },
      { code: 'menu:publish:channels', name: '渠道配置', path: '/publish/channels', component: 'publish/channels' },
    ],
  },
  {
    code: 'menu:site',
    name: '站点栏目',
    path: '/site',
    component: 'RouteView',
    icon: 'AppstoreOutlined',
    children: [
      { code: 'menu:site:list', name: '站点管理', path: '/site/list', component: 'site/list' },
      { code: 'menu:site:category', name: '栏目管理', path: '/site/category', component: 'site/category' },
      { code: 'menu:site:recommend', name: '推荐位', path: '/site/recommend', component: 'site/recommend' },
    ],
  },
  { code: 'menu:media', name: '媒体库', path: '/media', component: 'media/index', icon: 'PictureOutlined' },
  {
    code: 'menu:taxonomy',
    name: '标签分类',
    path: '/taxonomy',
    component: 'RouteView',
    icon: 'TagsOutlined',
    children: [
      { code: 'menu:taxonomy:tag', name: '标签管理', path: '/taxonomy/tag', component: 'taxonomy/tag' },
      {
        code: 'menu:taxonomy:classification',
        name: '分类管理',
        path: '/taxonomy/classification',
        component: 'taxonomy/classification',
      },
    ],
  },
  { code: 'menu:comment', name: '评论管理', path: '/comment', component: 'comment/index', icon: 'CommentOutlined' },
  { code: 'menu:stats', name: '统计分析', path: '/stats', component: 'stats/index', icon: 'BarChartOutlined' },
  {
    code: 'menu:system',
    name: '系统管理',
    path: '/system',
    component: 'RouteView',
    icon: 'SettingOutlined',
    children: [
      { code: 'menu:system:user', name: '用户管理', path: '/system/user', component: 'system/user' },
      { code: 'menu:system:role', name: '角色权限', path: '/system/role', component: 'system/role' },
      { code: 'menu:system:config', name: '系统配置', path: '/system/config', component: 'system/config' },
      { code: 'menu:system:log', name: '操作日志', path: '/system/log', component: 'system/log' },
      { code: 'menu:system:openapi', name: '开放 API', path: '/system/openapi', component: 'system/openapi' },
    ],
  },
  { code: 'menu:mobile', name: '移动审批', path: '/mobile/audit', component: 'mobile/audit', icon: 'MobileOutlined' },
];

/** 按钮/接口级权限（parentCode 指向所属菜单） */
export const BUTTON_PERMISSIONS: PermissionSeed[] = [
  { code: 'content:view', name: '查看内容', type: 'BUTTON', parentCode: 'menu:content:list' },
  { code: 'content:create', name: '新建内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 1 },
  { code: 'content:update', name: '编辑内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 2 },
  { code: 'content:delete', name: '删除内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 3 },
  { code: 'content:submit', name: '提交审核', type: 'BUTTON', parentCode: 'menu:content:list', sort: 4 },
  { code: 'content:preview', name: '预览内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 5 },
  { code: 'content:import', name: '导入内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 6 },
  { code: 'content:export', name: '导出内容', type: 'BUTTON', parentCode: 'menu:content:list', sort: 7 },
  { code: 'content:version', name: '版本与回滚', type: 'BUTTON', parentCode: 'menu:content:versions', sort: 1 },

  { code: 'audit:view', name: '查看待审核', type: 'BUTTON', parentCode: 'menu:audit:pending' },
  { code: 'audit:pass', name: '审核通过', type: 'BUTTON', parentCode: 'menu:audit:pending', sort: 1 },
  { code: 'audit:reject', name: '审核驳回', type: 'BUTTON', parentCode: 'menu:audit:pending', sort: 2 },
  { code: 'audit-flow:manage', name: '审核流程管理', type: 'BUTTON', parentCode: 'menu:audit:flows' },
  { code: 'sensitive:view', name: '查看敏感词', type: 'BUTTON', parentCode: 'menu:audit:sensitive' },
  { code: 'sensitive:manage', name: '敏感词管理', type: 'BUTTON', parentCode: 'menu:audit:sensitive', sort: 1 },

  { code: 'publish:view', name: '查看发布记录', type: 'BUTTON', parentCode: 'menu:publish:records' },
  { code: 'publish:execute', name: '执行发布', type: 'BUTTON', parentCode: 'menu:publish:records', sort: 1 },
  { code: 'publish:offline', name: '下线内容', type: 'BUTTON', parentCode: 'menu:publish:records', sort: 2 },
  { code: 'publish:retry', name: '重试发布', type: 'BUTTON', parentCode: 'menu:publish:records', sort: 3 },
  { code: 'channel:manage', name: '渠道配置管理', type: 'BUTTON', parentCode: 'menu:publish:channels' },

  { code: 'site:view', name: '查看站点', type: 'BUTTON', parentCode: 'menu:site:list' },
  { code: 'site:manage', name: '站点管理', type: 'BUTTON', parentCode: 'menu:site:list', sort: 1 },
  { code: 'category:view', name: '查看栏目', type: 'BUTTON', parentCode: 'menu:site:category' },
  { code: 'category:manage', name: '栏目管理', type: 'BUTTON', parentCode: 'menu:site:category', sort: 1 },
  { code: 'recommend:view', name: '查看推荐位', type: 'BUTTON', parentCode: 'menu:site:recommend' },
  { code: 'recommend:manage', name: '推荐位管理', type: 'BUTTON', parentCode: 'menu:site:recommend', sort: 1 },

  { code: 'media:view', name: '查看媒体', type: 'BUTTON', parentCode: 'menu:media' },
  { code: 'media:upload', name: '上传媒体', type: 'BUTTON', parentCode: 'menu:media', sort: 1 },
  { code: 'media:delete', name: '删除媒体', type: 'BUTTON', parentCode: 'menu:media', sort: 2 },

  { code: 'tag:view', name: '查看标签', type: 'BUTTON', parentCode: 'menu:taxonomy:tag' },
  { code: 'tag:manage', name: '标签管理', type: 'BUTTON', parentCode: 'menu:taxonomy:tag', sort: 1 },
  { code: 'classification:view', name: '查看分类', type: 'BUTTON', parentCode: 'menu:taxonomy:classification' },
  {
    code: 'classification:manage',
    name: '分类管理',
    type: 'BUTTON',
    parentCode: 'menu:taxonomy:classification',
    sort: 1,
  },

  { code: 'comment:view', name: '查看评论', type: 'BUTTON', parentCode: 'menu:comment' },
  { code: 'comment:manage', name: '评论管理', type: 'BUTTON', parentCode: 'menu:comment', sort: 1 },

  { code: 'stats:view', name: '查看统计', type: 'BUTTON', parentCode: 'menu:stats' },
  { code: 'stats:export', name: '导出统计', type: 'BUTTON', parentCode: 'menu:stats', sort: 1 },

  { code: 'user:view', name: '查看用户', type: 'BUTTON', parentCode: 'menu:system:user' },
  { code: 'user:manage', name: '用户管理', type: 'BUTTON', parentCode: 'menu:system:user', sort: 1 },
  { code: 'role:view', name: '查看角色', type: 'BUTTON', parentCode: 'menu:system:role' },
  { code: 'role:manage', name: '角色管理', type: 'BUTTON', parentCode: 'menu:system:role', sort: 1 },
  { code: 'config:view', name: '查看配置', type: 'BUTTON', parentCode: 'menu:system:config' },
  { code: 'config:manage', name: '配置管理', type: 'BUTTON', parentCode: 'menu:system:config', sort: 1 },
  { code: 'log:view', name: '查看日志', type: 'BUTTON', parentCode: 'menu:system:log' },
  { code: 'log:export', name: '导出日志', type: 'BUTTON', parentCode: 'menu:system:log', sort: 1 },
  { code: 'openapi:manage', name: '开放 API 管理', type: 'BUTTON', parentCode: 'menu:system:openapi' },
];

/** 扁平化菜单定义（保留父子关系） */
export interface FlatMenuPermission extends PermissionSeed {
  parentCode?: string;
}

/**
 * 展开菜单树为权限种子数组，父级在前。
 */
export function flattenMenuPermissions(list = MENU_DEFINITIONS, parentCode?: string): FlatMenuPermission[] {
  const result: FlatMenuPermission[] = [];
  list.forEach((item, index) => {
    result.push({
      code: item.code,
      name: item.name,
      type: PERMISSION_TYPE.MENU,
      parentCode,
      sort: index,
    });
    if (item.children?.length) {
      result.push(...flattenMenuPermissions(item.children, item.code));
    }
  });
  return result;
}

/** 全部权限种子（菜单 + 按钮） */
export function buildAllPermissionSeeds(): FlatMenuPermission[] {
  return [...flattenMenuPermissions(), ...BUTTON_PERMISSIONS];
}

/**
 * 依据权限码集合过滤菜单树。
 * @param codes 用户拥有的权限码
 * @param list 菜单定义，默认全局定义
 */
export function filterMenusByPermissions(codes: Set<string>, list = MENU_DEFINITIONS): MenuDefinition[] {
  const result: MenuDefinition[] = [];
  for (const item of list) {
    const children = item.children ? filterMenusByPermissions(codes, item.children) : [];
    if (codes.has(item.code) || children.length > 0) {
      // 无权限码但含可见子节点时保留父节点，避免子菜单丢失
      result.push({ ...item, children: item.children ? children : undefined });
    }
  }
  return result;
}
