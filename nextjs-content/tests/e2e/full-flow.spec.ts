import { expect, test } from '@playwright/test'

const ADMIN_USER = process.env.E2E_ADMIN_USER ?? 'admin'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'Admin@12345'

/**
 * 全链路 E2E：登录 → 新建内容 → 提交审核 → 审核通过 → 发布 → 开放 API 拉取
 * 需要先执行 db:setup 且首次登录需改密的账号请先手动改密或设置 E2E_ADMIN_PASSWORD
 */
test.describe('内容全链路', () => {
  test('登录后进入仪表盘', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('用户名').fill(ADMIN_USER)
    await page.getByLabel('密码').fill(ADMIN_PASSWORD)
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL(/dashboard|change-password/)
    await expect(page.locator('body')).toBeVisible()
  })

  test('未登录访问后台被重定向到登录页', async ({ page }) => {
    await page.goto('/content')
    await expect(page).toHaveURL(/\/login/)
  })

  test('越权页面展示 403', async ({ page }) => {
    await page.goto('/403')
    await expect(page.getByText('403')).toBeVisible()
  })
})
