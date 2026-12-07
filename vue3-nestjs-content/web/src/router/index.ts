import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import type { MenuNode } from '@/api/auth';
import { useAuthStore } from '@/stores/auth';
import { usePermissionStore } from '@/stores/permission';

/** 菜单组件映射：key 与后端 MenuDefinition.component 一致 */
const componentMap: Record<string, () => Promise<unknown>> = {
  'dashboard/index': () => import('@/views/dashboard/index.vue'),
  'content/list': () => import('@/views/content/list.vue'),
  'content/edit': () => import('@/views/content/edit.vue'),
  'content/versions': () => import('@/views/content/versions.vue'),
  'content/preview': () => import('@/views/content/preview.vue'),
  'audit/pending': () => import('@/views/audit/pending.vue'),
  'audit/flows': () => import('@/views/audit/flows.vue'),
  'audit/sensitive': () => import('@/views/audit/sensitive.vue'),
  'publish/records': () => import('@/views/publish/records.vue'),
  'publish/channels': () => import('@/views/publish/channels.vue'),
  'site/list': () => import('@/views/site/list.vue'),
  'site/category': () => import('@/views/site/category.vue'),
  'site/recommend': () => import('@/views/site/recommend.vue'),
  'media/index': () => import('@/views/media/index.vue'),
  'taxonomy/tag': () => import('@/views/taxonomy/tag.vue'),
  'taxonomy/classification': () => import('@/views/taxonomy/classification.vue'),
  'comment/index': () => import('@/views/comment/index.vue'),
  'stats/index': () => import('@/views/stats/index.vue'),
  'system/user': () => import('@/views/system/user.vue'),
  'system/role': () => import('@/views/system/role.vue'),
  'system/config': () => import('@/views/system/config.vue'),
  'system/log': () => import('@/views/system/log.vue'),
  'system/openapi': () => import('@/views/system/openapi.vue'),
};

/** 静态路由：登录、移动端布局、404 */
const staticRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', public: true },
  },
  {
    path: '/',
    name: 'Root',
    component: () => import('@/layouts/BasicLayout.vue'),
    redirect: '/dashboard',
    children: [],
  },
  {
    path: '/mobile',
    component: () => import('@/layouts/MobileLayout.vue'),
    children: [
      {
        path: 'audit',
        name: 'MobileAudit',
        component: () => import('@/views/mobile/audit.vue'),
        meta: { title: '移动审批', permission: 'menu:mobile' },
      },
    ],
  },
  {
    path: '/404',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面不存在', public: true },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes: staticRoutes,
  scrollBehavior: () => ({ top: 0 }),
});

/**
 * 把后端菜单转换为路由记录（RouteView 仅作为分组）。
 * @param menus 菜单树
 */
function buildRoutes(menus: MenuNode[]): RouteRecordRaw[] {
  const routes: RouteRecordRaw[] = [];
  menus.forEach((menu) => {
    if (menu.code === 'menu:mobile') return;
    if (menu.children?.length) {
      menu.children.forEach((child) => {
        const component = componentMap[child.component];
        if (!component || !child.path) return;
        routes.push({
          path: child.path.replace(/^\//, ''),
          name: child.code,
          component,
          meta: { title: child.name, permission: child.code, hidden: child.hidden },
        });
      });
      return;
    }
    const component = componentMap[menu.component];
    if (!component || !menu.path) return;
    routes.push({
      path: menu.path.replace(/^\//, ''),
      name: menu.code,
      component,
      meta: { title: menu.name, permission: menu.code },
    });
  });
  return routes;
}

/** 全局前置守卫：登录校验、动态路由注入、权限校验 */
router.beforeEach(async (to) => {
  const auth = useAuthStore();
  const permission = usePermissionStore();

  if (to.meta.public) {
    if (to.path === '/login' && auth.isLoggedIn) return '/dashboard';
    return true;
  }
  if (!auth.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (!auth.profile) {
    try {
      const profile = await auth.loadProfile();
      const routes = buildRoutes(profile.menus);
      routes.forEach((route) => router.addRoute('Root', route));
      router.addRoute({ path: '/:pathMatch(.*)*', redirect: '/404' });
      permission.setMenus(profile.menus);
      return { ...to, replace: true };
    } catch {
      auth.reset();
      permission.reset();
      return { path: '/login', query: { redirect: to.fullPath } };
    }
  }
  if (to.meta.permission && !auth.hasPerm(String(to.meta.permission))) {
    return '/404';
  }
  return true;
});

/** 后置守卫：更新页面标题 */
router.afterEach((to) => {
  const title = to.meta.title ? `${to.meta.title} - 内容管理系统` : '内容管理系统';
  document.title = title;
});

export default router;
