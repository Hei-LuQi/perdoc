/**
 * Shiki transformer：代码块标题与行号控制
 *
 * 支持的围栏元信息示例：
 *   ```java {2,4-6} title="HelloWorld.java"
 *   ```bash title="终端" no-linenos
 *
 * - 高亮行由 @shikijs/transformers 的 transformerMetaHighlight 负责（{2,4-6}）
 * - 行号用 CSS counter 渲染（.code-block--line-numbers），不插入文本节点，
 *   因此复制按钮取 code.innerText 时不会带上行号
 */
import type { ShikiTransformer } from 'shiki';

export function blogCodeBlock(): ShikiTransformer {
  return {
    name: 'blog-code-block',
    pre(node) {
      const rawMeta: string = this.options.meta?.__raw ?? '';
      if (!rawMeta) return;

      const titleMatch = rawMeta.match(/\btitle=(?:"([^"]*)"|'([^']*)'|([^\s]+))/);
      const title = titleMatch?.[1] ?? titleMatch?.[2] ?? titleMatch?.[3];
      if (title) node.properties['data-title'] = title;

      if (/\bno-linenos\b/.test(rawMeta) || /\blinenos=false\b/.test(rawMeta)) {
        node.properties['data-line-numbers'] = 'false';
      }
    },
    code(node) {
      // Shiki 在 .line 之间输出 \n 文本节点；移除后统一由 CSS 以块级方式排版，
      // 保证整行高亮与 CSS 行号都能正确显示，且复制时每行仍完整换行。
      node.children = node.children.filter(
        (child) => !(child.type === 'text' && /^\r?\n$/.test(child.value)),
      );
      for (const child of node.children) {
        if (child.type !== 'element' || child.tagName !== 'span') continue;
        const classes = child.properties?.class;
        const hasLine = Array.isArray(classes)
          ? classes.includes('line')
          : typeof classes === 'string' && /(^|\s)line(\s|$)/.test(classes);
        if (hasLine) this.addClassToHast(child, 'code-line');
      }
    },
  };
}
