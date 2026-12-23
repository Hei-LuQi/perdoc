const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const WORDS = /[a-z0-9_+#.]+(?:['-][a-z0-9]+)*/gi;

/**
 * 根据文章原始 Markdown 正文估算阅读时间（分钟）。
 * 中文按约 400 字/分钟、英文按约 200 词/分钟计算，不足 1 分钟按 1 分钟计。
 */
export function readingMinutes(markdown: string): number {
  const text = markdown
    // 去掉 frontmatter
    .replace(/^---\n[\s\S]*?\n---/, '')
    // 去掉图片与链接地址，只保留可读文字
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');

  const cjkCount = (text.match(CJK) ?? []).length;
  const wordCount = (text.match(WORDS) ?? []).length;

  return Math.max(1, Math.ceil(cjkCount / 400 + wordCount / 200));
}
