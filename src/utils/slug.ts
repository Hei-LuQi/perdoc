/**
 * 把分类名 / 标签名转换为可安全用于 URL 与文件路径的 slug。
 *
 * 规则：小写；空白与斜杠转为 "-"；只保留字母、数字以及 . + @ - 字符。
 * 中文等非 ASCII 字符原样保留，例如 "Spring 生态" -> "spring-生态"。
 */
export function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s/\\_]+/g, '-')
    .replace(/[^\p{L}\p{N}.@+-]/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
}
