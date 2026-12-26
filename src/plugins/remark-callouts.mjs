/**
 * remark 插件：提示框与多图排列容器
 *
 * 同时支持两种标题写法：
 *   :::tip 技术提示         （兼容文档中常用的空格标题写法）
 *   :::tip[技术提示]        （remark-directive 原生语法）
 *
 * 无标题时使用各类型的默认标题：
 *   :::warning
 *   正文内容（支持完整 Markdown）
 *   :::
 *
 * 多图排列：
 *   :::gallery
 *   ![图 A](/images/articles/foo/a.png)
 *   <caption>图 A 说明</caption>
 *   :::
 *
 * 通过 mdast 的 data.hName / data.hProperties 转换为对应 HTML 元素，
 * 内部 Markdown 子节点由 Astro 正常渲染，不生成整块原始 HTML。
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';

const CALLOUTS = new Map([
  ['info', '信息'],
  ['tip', '技巧提示'],
  ['warning', '注意事项'],
  ['danger', '危险警告'],
  ['success', '成功信息'],
  ['note', '笔记'],
]);

const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 匹配未被 remark-directive 解析的 `:::type 标题\n内容\n:::` 文本块 */
const FALLBACK_BLOCK = /^:::([a-zA-Z][\w-]*)(?:[ \t]+([^\n]+))?\r?\n([\s\S]*?)\r?\n:::[ \t]*$/;

/** 把 containerDirective 或兜底解析出的节点统一转换为 HTML 容器 */
function convertCallout(node, name, titleFromLabel = '') {
  if (name === 'gallery') {
    node.data = { ...node.data, hName: 'div', hProperties: { className: ['image-grid'] } };
    return;
  }

  const defaultTitle = CALLOUTS.get(name);
  if (!defaultTitle) return;

  // remark-directive 把 :::tip[标题] 的标题解析为首个纯文本段落
  let title = titleFromLabel.trim() || defaultTitle;
  const first = node.children?.[0];
  if (
    !titleFromLabel &&
    first?.type === 'paragraph' &&
    first.children.length > 0 &&
    first.children.every((c) => c.type === 'text')
  ) {
    title = first.children.map((c) => c.value).join('').trim() || defaultTitle;
    node.children.shift();
  }

  node.data = {
    ...node.data,
    hName: 'div',
    hProperties: {
      className: ['callout', `callout--${name}`],
      'data-callout': name,
    },
  };

  node.children.unshift({
    type: 'html',
    value: `<div class="callout__title">${escapeHtml(title)}</div>`,
  });
}

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  fn(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, fn);
  }
}

export default function remarkCallouts() {
  return (tree) => {
    // 1. 处理 remark-directive 原生解析出的 containerDirective
    walk(tree, (node) => {
      if (node.type === 'containerDirective') {
        convertCallout(node, node.name);
      }
    });

    // 2. 兜底：兼容 `:::tip 标题`（空格标题）写法
    //    remark-directive 不会解析这种形式，文本会留在 paragraph 中
    const parentList = [tree];
    walk(tree, (node) => {
      if (node !== tree && Array.isArray(node.children)) parentList.push(node);
    });
    for (const parent of parentList) {
      if (!Array.isArray(parent.children)) continue;
      parent.children = parent.children.flatMap((node) => {
        if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'text') {
          return [node];
        }
        const match = node.children[0].value.trim().match(FALLBACK_BLOCK);
        if (!match) return [node];
        const [, name, title, inner] = match;
        if (!CALLOUTS.has(name) && name !== 'gallery') return [node];

        const parsed = unified().use(remarkParse).parse(inner.trim());
        const container = {
          type: 'containerDirective',
          name,
          attributes: {},
          children: parsed.children,
        };
        convertCallout(container, name, title ?? '');
        return [container];
      });
    }
  };
}
