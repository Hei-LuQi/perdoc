/**
 * 网站全局配置（唯一信息源）
 *
 * 站点名称、作者信息、社交链接等全部在此维护，页面与组件只读取、不硬编码。
 * 部署前请至少修改：url、author.name、author.email、social.links。
 */

export type SocialLink = {
  label: string;
  url: string;
};

export const SITE = {
  /** 网站名称（显示在页头、页脚、标题后缀、RSS） */
  name: 'Personal Tech Blog',
  /** 浏览器标题的简短后缀，通常与 name 相同或为其缩写 */
  shortName: 'PTB',
  /** 网站一句话定位，用于首页介绍与 Meta Description */
  tagline: '记录技术学习、项目实践与工程经验',
  /** 网站描述，用于 SEO、Open Graph 与 RSS */
  description:
    '一个长期维护的个人技术知识沉淀平台，聚焦 Java 后端、Spring 生态、数据库、AI 工程与系统架构。',
  /** 部署后的正式地址（不要以 / 结尾）。本地预览不影响构建。 */
  url: 'https://hei-luqi.github.io/perdoc',
  /** 站点语言 */
  locale: 'zh-CN',
  /** 页头 Logo：传 null 时显示 name 的文字标识 */
  logo: null as string | null,
  /** 默认分享图（放在 public/ 下，以 / 开头）。可为 null */
  ogImage: '/images/og-default.png' as string | null,
  /** 博客列表每页文章数 */
  postsPerPage: 8,

  /** 首页 Hero 区域的大标题；highlight 中的文字会以强调色显示 */
  hero: {
    title: '把学到的东西，写成可复用的知识',
    highlight: '可复用',
    /** Hero 下方展示的技术关键词 */
    keywords: ['Java', 'Spring Boot', 'MySQL', 'Redis', 'Spring AI', '系统架构'],
  },

  /** 首页“精选文章”展示数量 */
  featuredCount: 3,
  /** 首页“最新文章”展示数量 */
  latestCount: 5,

  author: {
    /** 作者名称（请替换为你的名字或昵称） */
    name: '你的名字',
    /** 一句话身份说明 */
    role: '后端开发工程师',
    /** 个人简介段落，按顺序展示在首页与关于页 */
    bio: [
      '专注于服务端开发，关注代码质量、系统稳定性与工程效率。',
      '相信“输出是最好的学习方式”，希望通过文章把踩过的坑和想明白的事沉淀下来。',
    ],
    /** 联系邮箱（公开显示，请使用可公开的邮箱地址） */
    email: 'hello@example.com',
  },

  /** 首页展示的技术方向 */
  techDirections: [
    {
      title: 'Java 后端',
      description: 'Java 核心、并发编程、JVM 调优与高性能开发实践。',
      icon: 'code',
    },
    {
      title: 'Spring 生态',
      description: 'Spring Boot、Spring Cloud 与 Spring AI 的原理分析与实战。',
      icon: 'layers',
    },
    {
      title: '数据存储',
      description: 'MySQL、PostgreSQL、Redis 的原理、建模与性能优化。',
      icon: 'database',
    },
    {
      title: 'AI 工程',
      description: 'Spring AI、RAG、AI Agent 与 MCP 的工程化落地。',
      icon: 'sparkles',
    },
    {
      title: '系统架构',
      description: '微服务设计、分布式系统取舍与技术选型思考。',
      icon: 'network',
    },
    {
      title: '开源研究',
      description: '阅读优秀开源项目源码，提炼可复用的设计思路。',
      icon: 'git-branch',
    },
  ],

  /** 关于页：技术栈（按领域分组） */
  techStack: [
    { group: '语言', items: ['Java', 'TypeScript', 'SQL', 'Python'] },
    { group: '框架', items: ['Spring Boot', 'Spring Cloud', 'Spring AI'] },
    { group: '数据存储', items: ['MySQL', 'PostgreSQL', 'Redis'] },
    { group: '基础设施', items: ['Linux', 'Docker', 'Git', 'Nginx'] },
  ],

  /** 关于页：学习与实践方向 */
  focus: [
    '深入理解 JVM 与并发编程，写出正确且高效的后端代码',
    '研究 Spring 生态的实现原理，而不是停留在 API 使用层面',
    '探索 Spring AI、RAG 与 Agent 在真实业务中的工程化落地',
    '通过阅读开源项目源码，学习成熟的架构与设计模式',
  ],

  social: {
    /** GitHub 主页（允许为空字符串，为空时不显示对应入口） */
    github: 'https://github.com/your-name',
    links: [] as SocialLink[],
  },

  /**
   * Giscus 评论（基于 GitHub Discussions）
   * 启用步骤见 README“评论系统”一节。enabled 为 false 时页面不会发出任何第三方请求。
   */
  giscus: {
    enabled: false,
    repo: '' as `${string}/${string}` | '',
    repoId: '',
    category: 'Announcements',
    categoryId: '',
    mapping: 'pathname' as 'pathname' | 'og:title' | 'url',
    reactionsEnabled: true,
    inputPosition: 'top' as 'top' | 'bottom',
    lang: 'zh-CN',
  },
} as const;

export type SiteConfig = typeof SITE;
