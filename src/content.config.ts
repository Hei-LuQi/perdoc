import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { CATEGORY_NAMES } from './config/taxonomy';

/**
 * 文章集合
 * - 文件位置：src/content/blog 目录下的 .md 与 .mdx 文件
 * - frontmatter 不符合 schema 时构建失败，并指出具体字段
 */
const blog = defineCollection({
  loader: glob({ pattern: ['**/*.md', '**/*.mdx'], base: './src/content/blog' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1).max(80),
      description: z.string().min(1).max(200),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      category: z.enum(CATEGORY_NAMES),
      tags: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
      featured: z.boolean().default(false),
      /** 文章封面/分享图（放在 src/assets 下，使用相对路径） */
      image: image().optional(),
    }),
});

/** 项目状态的可选值 */
export const PROJECT_STATUSES = ['进行中', '已上线', '维护中', '已归档'] as const;

/**
 * 项目集合
 * - 文件位置：src/content/projects 目录下的 .md 与 .mdx 文件
 * - 正文（Markdown）用于描述项目背景、核心功能与技术要点
 */
const projects = defineCollection({
  loader: glob({ pattern: ['**/*.md', '**/*.mdx'], base: './src/content/projects' }),
  schema: z.object({
    name: z.string().min(1),
    description: z.string().min(1).max(200),
    techStack: z.array(z.string()).default([]),
    /** GitHub 地址，允许不填 */
    githubUrl: z.url().optional(),
    status: z.enum(PROJECT_STATUSES),
    featured: z.boolean().default(false),
    /** 首页展示排序，数值越小越靠前 */
    order: z.number().default(0),
    startDate: z.coerce.date().optional(),
  }),
});

export const collections = { blog, projects };
