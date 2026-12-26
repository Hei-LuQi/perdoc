// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import remarkDirective from 'remark-directive';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { transformerMetaHighlight } from '@shikijs/transformers';
import { unified } from '@astrojs/markdown-remark';
import remarkCallouts from './src/plugins/remark-callouts.mjs';
import remarkFigureCaption from './src/plugins/remark-figure-caption.mjs';
import remarkAssetBase from './src/plugins/remark-asset-base.mjs';
import { blogCodeBlock } from './src/plugins/shiki-code-block';
import { SITE } from './src/config/site';

// GitHub Pages 项目站点部署在子路径 /perdoc/ 下，必须设置 base 路径，
// 否则构建产物中的 CSS/JS/图片资源引用会指向根路径，导致 404。
// 若改用自定义域名根路径部署，改为 '/' 并同步修改 src/config/site.ts 的 url。
const BASE = '/perdoc/';

// https://astro.build/config
export default defineConfig({
  // 站点地址统一在 src/config/site.ts 中维护（Sitemap、RSS、Canonical 都依赖它）
  site: SITE.url,

  base: BASE,

  integrations: [
    // 支持 .mdx 文章（可在 Markdown 中直接使用 Astro 组件）
    mdx(),
    // 构建时生成 sitemap-index.xml
    sitemap(),
  ],

  markdown: {
    processor: unified({
      remarkPlugins: [
        remarkDirective,
        remarkCallouts,
        remarkFigureCaption,
        [remarkAssetBase, BASE],
        remarkMath,
      ],
      rehypePlugins: [rehypeKatex],
    }),
    // Shiki 明暗双主题：输出 --shiki-light / --shiki-dark 变量，由 CSS 按当前主题切换
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      // 不写死默认颜色，避免深色模式下出现浅色代码块
      defaultColor: false,
      wrap: false,
      transformers: [transformerMetaHighlight(), blogCodeBlock()],
    },
  },
});
