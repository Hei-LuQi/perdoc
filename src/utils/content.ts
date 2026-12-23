import { getCollection, type CollectionEntry } from 'astro:content';
import { CATEGORIES } from '../config/taxonomy';
import { readingMinutes } from './readingTime';
import { toSlug } from './slug';

export type BlogEntry = CollectionEntry<'blog'>;
export type ProjectEntry = CollectionEntry<'projects'>;

/** 按发布时间倒序返回已发布的文章；草稿仅在开发环境（dev）中可见 */
export async function getPublishedPosts(): Promise<BlogEntry[]> {
  const posts = await getCollection('blog', ({ data }) => (import.meta.env.PROD ? !data.draft : true));
  return sortPostsByDate(posts);
}

export function sortPostsByDate(posts: BlogEntry[]): BlogEntry[] {
  return [...posts].sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
}

export function readingTimeOf(entry: BlogEntry): number {
  return readingMinutes(entry.body ?? '');
}

export function featuredPosts(posts: BlogEntry[], count: number): BlogEntry[] {
  return posts.filter((p) => p.data.featured).slice(0, count);
}

export function latestPosts(posts: BlogEntry[], count: number): BlogEntry[] {
  return posts.slice(0, count);
}

/** 上一篇 = 发布时间更近的文章，下一篇 = 发布时间更早的文章 */
export function adjacentPosts(posts: BlogEntry[], current: BlogEntry) {
  const index = posts.findIndex((p) => p.id === current.id);
  if (index === -1) return { prev: undefined, next: undefined };
  return { prev: posts[index - 1], next: posts[index + 1] };
}

/**
 * 相关文章：优先同分类，其次按共同标签数量排序；最多返回 count 篇。
 */
export function relatedPosts(posts: BlogEntry[], current: BlogEntry, count = 3): BlogEntry[] {
  const tags = new Set(current.data.tags);
  return posts
    .filter((p) => p.id !== current.id)
    .map((p) => {
      const sharedTags = p.data.tags.filter((t) => tags.has(t)).length;
      const sameCategory = p.data.category === current.data.category ? 1 : 0;
      return { post: p, score: sameCategory * 10 + sharedTags };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ post }) => post);
}

export interface TagSummary {
  name: string;
  slug: string;
  count: number;
}

/** 统计标签及文章数量，按文章数倒序、同数量按名称排序 */
export function summarizeTags(posts: BlogEntry[]): TagSummary[] {
  const map = new Map<string, TagSummary>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      const existing = map.get(tag) ?? { name: tag, slug: toSlug(tag), count: 0 };
      existing.count += 1;
      map.set(tag, existing);
    }
  }
  const tags = [...map.values()];
  assertUniqueSlugs(tags.map((t) => `${t.slug} => ${t.name}`));
  return tags.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

/** 多个分类或标签转换后得到相同 slug 时会导致路由冲突，这里直接报错终止构建 */
export function assertUniqueSlugs(values: string[]): void {
  const seen = new Map<string, string>();
  for (const value of values) {
    const [slug, name] = value.split(' => ');
    const previous = seen.get(slug);
    if (previous !== undefined) {
      throw new Error(`URL slug 冲突：“${previous}”与“${name}”都会生成 “${slug}”，请重命名其中一个。`);
    }
    seen.set(slug, name);
  }
}

export interface CategorySummary {
  name: string;
  slug: string;
  count: number;
}

/** 统计各分类文章数（包含没有文章的分类，按配置顺序返回） */
export function summarizeCategories(posts: BlogEntry[]): CategorySummary[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    counts.set(post.data.category, (counts.get(post.data.category) ?? 0) + 1);
  }
  return CATEGORIES.map(({ name }) => ({ name, slug: toSlug(name), count: counts.get(name) ?? 0 }));
}

/** 按配置顺序返回项目；order 相同则按开始时间倒序 */
export async function getProjects(): Promise<ProjectEntry[]> {
  const projects = await getCollection('projects');
  return projects.sort((a, b) => {
    const byOrder = a.data.order - b.data.order;
    if (byOrder !== 0) return byOrder;
    return (b.data.startDate?.getTime() ?? 0) - (a.data.startDate?.getTime() ?? 0);
  });
}
