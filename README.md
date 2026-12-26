# Personal Tech Blog

一个基于 **Astro + TypeScript** 的个人技术博客，专注于记录 Java 后端、Spring 生态、数据库、AI 工程与系统架构的实践经验。

- **框架**：Astro（静态生成，按需加载客户端脚本）
- **内容**：Markdown / MDX，通过 Content Collections 管理
- **搜索**：Pagefind 静态全文搜索（已验证中文分词）
- **高亮**：Shiki 语法高亮（明暗双主题）
- **评论**：Giscus（可选，基于 GitHub Discussions）

## 快速开始

```bash
npm install        # 安装依赖
npm run dev        # 本地开发，默认 http://localhost:4321
npm run build      # 构建到 dist/（含 Pagefind 搜索索引）
npm run preview    # 本地预览构建产物
```

其他脚本：

```bash
npm run check        # TypeScript 类型检查与 Astro 诊断
npm run images       # 重新生成站点分享图 / favicon
npm run test:smoke   # 冒烟测试（需先 npm run build && npm run preview）
```

> 环境要求：Node.js ≥ 22.23.4（`engines` 字段已声明）。

## 目录结构

```text
.
├── astro.config.mjs            # Astro 配置（站点地址、MDX、Sitemap、Shiki）
├── tsconfig.json               # TypeScript 配置（strict）
├── package.json
├── .github/workflows/deploy.yml  # GitHub Pages 部署工作流
├── scripts/
│   ├── generate-images.mjs     # 生成分享图与 favicon（用 sharp，无额外依赖）
│   └── smoke-test.mjs          # 浏览器冒烟测试（无需额外依赖）
├── public/                     # 静态资源（直接按原样发布）
│   ├── favicon.svg / favicon.ico
│   └── images/og-default.png
├── src/
│   ├── config/
│   │   ├── site.ts             # 站点全局配置（唯一信息源）
│   │   └── taxonomy.ts         # 分类配置（唯一信息源）
│   ├── content.config.ts       # 内容集合 schema（blog / projects）
│   ├── content/
│   │   ├── blog/               # 文章（Markdown / MDX）
│   │   └── projects/           # 项目（Markdown）
│   ├── layouts/BaseLayout.astro# 全站布局
│   ├── pages/                  # 页面路由
│   │   ├── index.astro         # 首页
│   │   ├── about.astro         # 关于
│   │   ├── 404.astro           # 404
│   │   ├── blog/               # 文章列表（分页）、文章详情
│   │   ├── categories/         # 分类列表、分类详情
│   │   ├── tags/               # 标签列表、标签详情
│   │   ├── projects/           # 项目列表、项目详情
│   │   ├── rss.xml.ts          # RSS
│   │   └── robots.txt.ts       # robots.txt
│   ├── components/             # 通用组件
│   ├── styles/                 # 全局样式（tokens/base/components/prose/post/search）
│   ├── scripts/                # 客户端脚本（阅读进度、代码复制等）
│   ├── utils/                  # 内容读取、阅读时长、slug 等工具
│   └── assets/images/          # 文章内引用的图片（经 Astro 处理优化）
```

## 新增一篇文章

1. 在 `src/content/blog/` 下新建一个 `.md` 或 `.mdx` 文件，文件名即文章 URL（例如 `my-post.md` → `/blog/my-post/`）。
2. 填写 frontmatter：

```yaml
---
title: '文章标题'
description: '文章摘要（用于列表与 SEO，200 字以内）'
pubDate: 2026-12-23
updatedDate: 2026-12-23       # 可选，有更新时展示“更新于”
category: 'AI 工程'            # 必须取自 src/config/taxonomy.ts 中已登记的分类
tags:
  - Spring AI
  - RAG
draft: false                   # true 表示草稿，仅开发环境可见
featured: false                # true 表示精选，进入首页精选区
image: ../../assets/images/xx.png  # 可选封面图
---
```

3. 正文使用标准 Markdown。代码块会自动高亮、带语言标签与复制按钮；二、三级标题自动进入目录。

说明：

- `category` 必须在 `src/config/taxonomy.ts` 中已登记，写错会在构建时报类型错误。
- `tags` 无需预先登记，会自动汇总到标签页。
- 草稿文章（`draft: true`）只在 `npm run dev` 中可见，不会进入构建产物、站点地图与 RSS。

## 新增 / 修改分类

分类统一在 `src/config/taxonomy.ts` 的 `CATEGORIES` 数组中维护：

```ts
export const CATEGORIES: CategoryConfig[] = [
  { name: 'Java', description: 'Java 语言核心、并发编程、JVM 原理与性能调优。' },
  // 新增一项即可，分类页会自动生成
];
```

分类名称是文章 `category` 字段的唯一合法取值，分类页面的路由由名称自动生成（如 `系统架构` → `/categories/系统架构/`）。

## 新增 / 修改标签

标签无需单独登记。在任意文章的 `tags` 字段中书写，标签页、标签详情页与标签数量都会自动更新。标签的路由由名称自动生成。

## 站点信息与个人资料

所有站点信息集中在 `src/config/site.ts`，包括站点名称、地址、作者、邮箱、GitHub、技术方向、技术栈、Giscus 配置等。**部署前请至少修改**：

- `url`：正式部署地址
- `author.name` / `author.email`：作者名称与公开邮箱
- `social.github`：GitHub 地址
- `hero.title` / `hero.highlight`：首页大标题

个人资料均使用占位值，未编造任何真实经历。

## 评论系统（Giscus）

默认关闭，不会产生任何第三方请求。启用步骤：

1. 到 <https://giscus.app> 用你的仓库生成配置。
2. 在 `src/config/site.ts` 的 `giscus` 中填入 `repo`、`repoId`、`category`、`categoryId`，并把 `enabled` 改为 `true`。
3. 评论框会随站点主题自动切换明暗配色。

## 部署

### GitHub Pages

1. 推送代码到 GitHub 仓库。
2. 在仓库 **Settings → Pages → Build and deployment** 中，将 Source 设为 **GitHub Actions**。
3. 已提供 `.github/workflows/deploy.yml`，推送到 `master` 分支即自动构建并部署。

**项目站点**（地址形如 `https://<用户名>.github.io/<仓库名>/`）需要额外设置子路径：

- 在 `astro.config.mjs` 中设置 `base: '/<仓库名>/'`；
- 把 `src/config/site.ts` 的 `url` 改为完整的项目站点地址。

> 个人站点（`https://<用户名>.github.io/`）或自定义域名无需设置 `base`。站内导航、RSS、搜索已统一适配子路径。

### Cloudflare Pages

- **构建命令**：`npm run build`
- **输出目录**：`dist`
- **Node 版本**：22（或更新）

其余保持默认即可，无需额外配置环境变量。绑定自定义域名后，把 `src/config/site.ts` 的 `url` 改为对应域名。

## 功能验收清单

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 首页（介绍 / 技术方向 / 精选 / 最新 / 分类 / 项目 / 页脚） | ✅ | 由配置驱动，内容按需展示 |
| 博客列表（标题 / 摘要 / 时间 / 分类 / 标签 / 阅读时间 / 分页） | ✅ | 每页 8 篇，带省略号分页 |
| 文章详情（Markdown / TOC / 高亮 / 复制 / 上下篇 / 相关 / 进度条 / 返回顶部） | ✅ | 均已通过浏览器实测 |
| 分类 / 标签页面 | ✅ | 分类枚举校验，标签自动汇总 |
| 项目实践（含 Markdown 正文） | ✅ | 支持空 GitHub、状态徽章 |
| 关于页面（配置驱动） | ✅ | 个人资料不硬编码 |
| 全文搜索（中文 / 键盘操作 / 空状态） | ✅ | Pagefind + 中文分词已实测 |
| 明暗主题切换 | ✅ | 首屏无闪烁，偏好持久化 |
| SEO（Title / Description / OG / Twitter / Sitemap / RSS / robots / Canonical / 404） | ✅ | 见下方说明 |
| 响应式（桌面 / 平板 / 手机） | ✅ | 三种视口实测无横向溢出 |
| 类型校验 / 构建 | ✅ | `astro check` 0 错误，`npm run build` 成功 |

### 验收的验证方式

仓库内置了 `scripts/smoke-test.mjs` 冒烟测试，用真实浏览器（本机 Edge/Chrome）自动检查：站内链接可达性、三种视口的横向溢出、控制台错误、中文搜索与键盘操作、主题切换 / 代码复制 / 目录 / 阅读进度 / 移动端菜单等交互。执行方式：

```bash
npm run build
npm run preview        # 默认 http://localhost:4321/perdoc/
# 另开一个终端：
npm run test:smoke -- http://localhost:4321/perdoc
```

### SEO 验收明细

- **独立 Title / Description**：每个页面通过 `BaseHead` 生成，文章页包含分类、标签与时间元信息。
- **Canonical URL**：由站点 `url` + 当前路径生成，子路径部署同样正确。
- **Sitemap**：构建生成 `sitemap-index.xml`，自动覆盖全部路由（不含草稿）。
- **RSS**：`/rss.xml`，含文章标题、摘要、发布时间与分类。
- **robots.txt**：允许全部爬虫，并声明 Sitemap 地址。
- **Open Graph / Twitter Card**：文章页使用 `summary_large_image`，其余页面使用摘要卡片。
- **结构化数据**：文章页输出 `BlogPosting` 的 JSON-LD。
- **404**：自定义 404 页面，返回正确的 404 状态码。

## 常见问题

**搜索在本地预览（`npm run preview`）里点了没反应？**
搜索索引由 `npm run build` 末尾的 `pagefind --site dist` 生成，必须先构建再预览；`npm run dev` 的开发服务器不提供搜索索引。

**为什么强调词会显示为强调色？**
首页大标题的强调词由 `src/config/site.ts` 的 `hero.highlight` 指定，可通过修改配置调整。

---

## 文章创作工具

### 快速创建文章

```bash
npm run post:new
```

按终端提示依次选择文章类型、填写标题、分类、标签、简介、是否置顶、是否草稿，并确认英文 URL Slug。脚本会自动：

- 按 `src/content.config.ts` 的 Schema 生成合规 Frontmatter（分类取自 `src/config/taxonomy.ts`）
- 在 `src/content/blog/` 下生成 `YYYY-MM-DD-<slug>.md`，文件名冲突时自动追加 `-2`、`-3`
- 套用对应类型的模板（见 `templates/`）
- 创建配套资源目录 `public/images/articles/<slug>/`（含 `.gitkeep`）
- 输出文章与资源目录的完整路径

| 编号 | 文章类型 | 模板文件 |
| --- | --- | --- |
| 1 | 技术原理 | `templates/article-principle.md` |
| 2 | 源码分析 | `templates/article-source-code.md` |
| 3 | 实战教程 | `templates/article-tutorial.md` |
| 4 | 问题排查 | `templates/article-troubleshooting.md` |
| 5 | 架构设计 | `templates/article-architecture.md` |
| 6 | 技术方案 | `templates/article-solution.md` |
| 7 | 学习笔记 | `templates/article-notes.md` |
| 8 | AI 技术 | `templates/article-ai.md` |

模板仅提供章节骨架，不含占位文字。文章详情页已有一个 `<h1>` 显示标题，因此模板从 `## 一、...` 开始，避免重复的一级标题。

### 文章资源目录约定

每篇文章的图片放在 `public/images/articles/<文章-slug>/`，使用有意义的英文文件名（如 `architecture.png`、`rag-flow.svg`），不要使用 `image1.png` 这类名称。Markdown 中直接写站内绝对路径即可：

```markdown
![RAG 系统整体架构](/images/articles/spring-ai-rag/architecture.png)

<caption>图 1：RAG 系统整体架构</caption>
```

构建期会自动为绝对路径图片补上 `base` 前缀（`/perdoc/`），无需手动修改；图片支持点击放大。不要把图片转成 Base64 塞进 Markdown。

### 草稿

`draft: true` 的文章仅在 `npm run dev` 中可见，不会进入 `npm run build` 产物、Sitemap、RSS 或搜索索引。

### Markdown 增强语法

**提示框**（支持 `info` / `tip` / `warning` / `danger` / `success`，标题可省略）：

```markdown
:::tip 技术提示
这里放置一些技术技巧，支持 **加粗**、代码与列表。
:::

:::warning
不写标题时使用类型默认标题。
:::
```

**代码块**（行号默认显示，支持指定高亮行、标题与关闭行号）：

````markdown
```java {2,4-6} title="HelloWorld.java"
public class HelloWorld {
    public static void main(String[] args) {
        int count = 0;
        System.out.println(count);
    }
}
```

```bash title="终端" no-linenos
npm run build
```
````

**Mermaid 图表**（支持流程图、时序图、类图、状态图、ER 图、甘特图；按需加载，自动适配明暗主题，支持放大与缩放）：

````markdown
```mermaid
sequenceDiagram
    participant A as Client
    participant B as Controller
    A->>B: HTTP Request
    B-->>A: HTTP Response
```
````

**数学公式**（KaTeX，服务端渲染）：

```markdown
行内公式：$E = mc^2$

$$
T(n) = O(n \log n)
$$
```

**多图排列**（`:::gallery` 容器内每张图均可配 `<caption>`）：

```markdown
:::gallery
![架构图](/images/articles/foo/architecture.png)

<caption>图 1：整体架构</caption>

![流程图](/images/articles/foo/flow.png)

<caption>图 2：执行流程</caption>
:::
```

**其他**：表格支持隔行底色、横向滚动与长内容换行；引用块支持嵌套；任务清单、删除线 `~~文本~~`、键盘按键 `<kbd>Ctrl</kbd>`、标题锚点与阅读进度均已启用。

### 日常写作流程

```bash
npm run post:new       # 创建文章与资源目录
# 用 VS Code / Typora 编写正文
npm run dev            # 预览真实页面效果
git add . && git commit -m "post: 新文章"
git push               # 推送后由 GitHub Actions 自动部署
```
