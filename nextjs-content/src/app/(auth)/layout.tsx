/** 认证相关页面布局：浅灰背景 + 居中卡片，顶部展示产品名 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 px-4 py-10">
      <div className="mb-6 text-center">
        <p className="text-lg font-semibold tracking-tight">nextjs-content</p>
        <p className="text-xs text-muted-foreground">内容管理系统</p>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  )
}
