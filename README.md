# multi-typescript-content-manage · 多 TypeScript 框架内容管理系统

一个以 **TypeScript** 为核心的多框架内容管理系统（CMS）合集仓库。

每个子项目都是一套可独立运行、独立部署的完整 CMS，覆盖「内容创作 → 多级审核 → 多渠道发布 → 运营统计 → 开放 API」的完整闭环；框架不同、业务与技术目标一致，便于横向对比同一套需求在不同 TypeScript 技术栈下的实现方式。

---

## 一、仓库结构

```
multi-typescript-content-manage/
├── nextjs-content/          # 子项目一：Next.js 14 全栈 CMS（已完成）
├── vue-nestjs-content/      # 子项目二：Vue + NestJS 前后端分离 CMS（规划中）
├── README.md                # 本文件：仓库总览与版本信息
└── LICENSE                  # MIT 开源协议
```

后续新增子项目将直接以独立目录的形式放在仓库根目录，互不干扰、各自拥有独立的依赖与启动方式。

---

## 二、子项目一览

| 子项目 | 技术栈 | 版本 | 状态 |
|---|---|---|---|
| [nextjs-content](nextjs-content/) | Next.js 14（App Router）+ TypeScript + Prisma + SQLite | **v1.0.0** | 已完成，可运行 |
| vue-nestjs-content | Vue + NestJS + TypeScript | **v0.1.0** | 规划中（目录已预留） |
| （第三个子项目） | 待定 | — | 规划中 |

> 各子项目的详细设计、部署与使用说明见对应目录下的 `README.md`。

---

## 三、版本信息

### 仓库版本

| 项 | 值 |
|---|---|
| 仓库版本 | v0.1.0 |
| 首发时间 | 2026-12 |
| 维护状态 | 持续迭代 |
| 许可协议 | MIT |

### 子项目版本明细

| 子项目 | 当前版本 | 框架版本 | 运行时要求 | 本次更新内容 |
|---|---|---|---|---|
| nextjs-content | v1.0.0 | Next.js 14.2 / React 18 / Prisma 6 | Node.js ≥ 20（推荐 22 LTS）、npm ≥ 10 | 首个完整版本：内容生产、审核发布、媒体库、推荐位、评论、统计、权限、开放 API、独立 Worker 全部就绪 |
| vue-nestjs-content | v0.1.0（规划） | 以实际落地为准 | 以实际落地为准 | 目录已预留，尚未开始实现 |

### 版本号约定

采用语义化版本（SemVer）：

- **主版本号（Major）**：不兼容的接口或数据模型变更
- **次版本号（Minor）**：向后兼容的功能新增
- **修订号（Patch）**：向后兼容的问题修复

---

## 四、快速开始（nextjs-content v1.0.0）

```powershell
cd nextjs-content
npm install
npm run db:setup    # 初始化数据库并写入种子数据
npm run dev         # Web：http://localhost:3000
npm run worker      # 另开终端：定时任务进程（定时发布/下线、超时提醒、日志清理与备份）
```

- 默认账号：`admin` / `Admin@12345`（首次登录强制修改密码）
- 在线接口文档：`http://localhost:3000/api-docs`
- 生产部署、环境变量、Nginx 与 PM2 配置：见 [nextjs-content/README.md](nextjs-content/README.md)

---

## 五、子项目核心能力（以 nextjs-content 为基线）

- **内容生产**：富文本 / Markdown 编辑、栏目动态字段、草稿自动保存、版本快照与 diff 回滚、批量操作、FTS5 全文检索
- **审核发布**：栏目级多步骤审核流程（ANY 或签 / ALL 会签）、敏感词扫描、状态机约束、WEB/APP/MINI/H5 多渠道发布、定时发布与下线、失败指数退避重试
- **运营支撑**：媒体库（MIME + magic number 校验、sharp 重编码、引用追踪）、推荐位、评论审核、统计看板与 Excel 导出、站内通知、操作日志
- **系统与安全**：RBAC 权限码 + 数据权限双重校验、系统配置热刷新、开放 API（HMAC-SHA256 签名、AES-256-GCM 密钥加密、令牌桶限流、ETag 缓存）
- **工程化**：TypeScript strict、Zod 校验、Vitest 单元测试、Playwright E2E、pino 日志、PM2 双进程部署

---

## 六、文档索引

| 文档 | 位置 | 说明 |
|---|---|---|
| 仓库总览与版本信息 | [README.md](README.md) | 本文件 |
| nextjs-content 使用与部署文档 | [nextjs-content/README.md](nextjs-content/README.md) | 功能特性、技术栈、目录结构、快速开始、开放 API、生产部署、安全说明、常见问题 |
| 开放接口在线文档 | 启动后访问 `/api-docs` | 接口列表、签名规则、curl 示例 |
| 开源协议 | [LICENSE](LICENSE) | MIT License |

---

## 七、版本规划

| 计划版本 | 范围 | 说明 |
|---|---|---|
| v0.1.x | 仓库基建 | 仓库结构、根文档、开源协议、子项目占位 |
| v1.x | nextjs-content 迭代 | 按 issue 修复与增强，保持向后兼容 |
| v0.1.x | vue-nestjs-content | 前后端分离架构的首个可运行版本 |
| 待定 | 第三个子项目 | 框架与范围确定后补充 |

---

## 八、贡献

1. Fork 本仓库并创建特性分支：`git checkout -b feature/your-feature`
2. 提交前确保通过类型检查与单元测试（对应子项目目录下执行 `npm run typecheck`、`npm test`）
3. 提交 Pull Request，说明变更内容与验证方式

请勿在提交中包含任何真实密钥、数据库文件、上传文件与日志文件。

---

## 九、许可证

本项目基于 [MIT License](LICENSE) 开源。
