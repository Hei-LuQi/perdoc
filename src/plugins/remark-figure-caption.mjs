/**
 * remark 插件：把「图片 + <caption>」合并为语义化的 <figure> / <figcaption>
 *
 * 支持写法：
 *   ![RAG 系统整体架构](/images/articles/foo/architecture.png)
 *
 *   <caption>图 1：RAG 系统整体架构</caption>
 *
 * 处理时机在 mdast 层：把图片所在的 paragraph 设为 figure，追加 figcaption，
 * 并移除原 caption 节点。这样浏览器不会出现脱离 table 的裸 <caption> 标签，
 * 图片仍由 Astro 的常规 Markdown 流程渲染。
 */

const CAPTION_RE = /^\s*<caption>([\s\S]*?)<\/caption>\s*$/i;
const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function processChildren(parent) {
  const children = parent.children;
  if (!Array.isArray(children)) return;

  const next = [];
  for (const node of children) {
    if (node.type === 'html') {
      const match = node.value?.match(CAPTION_RE);
      const preceding = next[next.length - 1];
      if (
        match &&
        preceding?.type === 'paragraph' &&
        preceding.children.length === 1 &&
        preceding.children[0].type === 'image'
      ) {
        preceding.data = {
          ...preceding.data,
          hName: 'figure',
          hProperties: { className: ['article-figure'] },
        };
        preceding.children.push({
          type: 'html',
          value: `<figcaption>${escapeHtml(match[1].trim())}</figcaption>`,
        });
        continue; // 丢弃原 caption 节点
      }
    }
    next.push(node);
  }
  parent.children = next;

  // 递归处理容器（如 :::gallery），paragraph 内部无需再处理
  for (const node of next) {
    if (node.type !== 'paragraph' && Array.isArray(node.children)) processChildren(node);
  }
}

export default function remarkFigureCaption() {
  return (tree) => processChildren(tree);
}
