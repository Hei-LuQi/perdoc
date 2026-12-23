/**
 * 文章分类配置（分类的唯一信息源）
 *
 * 新增分类：在 CATEGORIES 中追加一项即可。文章 frontmatter 的 category
 * 必须取自这里的 name，写错会在构建时报类型校验错误，避免出现“僵尸分类”。
 * 分类的顺序即分类页面的展示顺序。
 */
export interface CategoryConfig {
  /** 分类名称，需与文章 frontmatter 的 category 完全一致 */
  name: string;
  /** 分类简介，展示在分类卡片与分类详情页 */
  description: string;
}

export const CATEGORIES: CategoryConfig[] = [
  {
    name: 'Java',
    description: 'Java 语言核心、并发编程、JVM 原理与性能调优。',
  },
  {
    name: 'Spring 生态',
    description: 'Spring Boot、Spring Cloud 的自动配置、核心原理与最佳实践。',
  },
  {
    name: '数据库',
    description: 'MySQL、PostgreSQL、Redis 的存储原理、索引设计与查询优化。',
  },
  {
    name: 'AI 工程',
    description: 'Spring AI、RAG、AI Agent 与 MCP 的架构与工程实现。',
  },
  {
    name: '系统架构',
    description: '微服务、分布式系统、高可用设计与技术选型思考。',
  },
  {
    name: '项目实战',
    description: '真实项目中的设计取舍、问题排查与经验复盘。',
  },
];

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name) as [string, ...string[]];

/** 按 name 查找分类配置；未登记的分类返回 undefined */
export function getCategory(name: string): CategoryConfig | undefined {
  return CATEGORIES.find((c) => c.name === name);
}
