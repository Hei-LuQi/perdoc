/**
 * 生成站点静态图片（默认分享图、示例封面图、favicon.ico）。
 *
 * 用法：node scripts/generate-images.mjs
 *
 * 说明：
 * - 使用 Astro 自带的 sharp 把 SVG 渲染为 PNG，不引入额外依赖。
 * - 站点名称与地址直接读取 src/config/site.ts，修改配置后重新运行即可同步分享图。
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siteSource = await readFile(path.join(root, 'src/config/site.ts'), 'utf8');

/** 从配置文件中读取简单字符串字段，避免在脚本里重复维护站点信息 */
function readField(name) {
  const match = siteSource.match(new RegExp(`${name}:\\s*'([^']*)'`));
  if (!match) throw new Error(`无法从 src/config/site.ts 读取字段 "${name}"`);
  return match[1];
}

const siteName = readField('name');
const siteUrl = readField('url').replace(/^https?:\/\//, '');
const topics = 'Java 后端 · Spring 生态 · 数据库 · AI 工程 · 系统架构';
const fontFamily = "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Segoe UI', sans-serif";
const monoFamily = "Consolas, 'Cascadia Code', 'SFMono-Regular', Menlo, monospace";

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * @param {{ width: number, height: number, title: string, subtitle: string, footer: string }} options
 * @returns {Promise<string>} SVG 字符串
 */
function banner({ width, height, title, subtitle, footer }) {
  const pad = Math.round(width * 0.05);
  const markSize = Math.round(width * 0.028);
  const titleSize = Math.round(width * 0.056);
  const subtitleSize = Math.round(width * 0.021);
  const footerSize = Math.round(width * 0.017);
  const y = (ratio) => Math.round(height * ratio);

  // 深色底铺满整个画布，避免在深色主题的页面中出现白色边框
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#09090b"/>
  <rect x="0" y="0" width="10" height="${height}" fill="#5b6cf0"/>
  <text x="${pad + 56}" y="${y(0.3)}" font-family="${monoFamily}" font-size="${markSize}" font-weight="700" fill="#8e9cff">&lt;/&gt;</text>
  <text x="${pad + 56}" y="${y(0.52)}" font-family="${fontFamily}" font-size="${titleSize}" font-weight="700" fill="#f4f4f5">${escapeXml(title)}</text>
  <text x="${pad + 56}" y="${y(0.64)}" font-family="${fontFamily}" font-size="${subtitleSize}" fill="#a1a1aa">${escapeXml(subtitle)}</text>
  <text x="${pad + 56}" y="${height - pad - 48}" font-family="${monoFamily}" font-size="${footerSize}" fill="#71717a">${escapeXml(footer)}</text>
</svg>`;
}

const targets = [
  {
    file: 'public/images/og-default.png',
    image: banner({
      width: 1200,
      height: 630,
      title: siteName,
      subtitle: topics,
      footer: siteUrl,
    }),
  },
  {
    file: 'src/assets/images/rag-pipeline-cover.png',
    image: banner({
      width: 1600,
      height: 900,
      title: 'Spring AI RAG Pipeline',
      subtitle: 'Query -> Embedding -> Vector Search -> Prompt -> LLM',
      footer: 'personal tech blog',
    }),
  },
];

/**
 * 生成浏览器默认请求的 favicon.ico（ICO 容器内嵌 32x32 PNG）。
 * 页面已声明使用 favicon.svg，但部分浏览器仍会请求 /favicon.ico，补上它可以避免出现 404。
 * @returns {Promise<Buffer>}
 */
async function faviconIco() {
  const size = 32;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#3b4fd8"/>
  <path d="M27 20 15 32l12 12M37 20l12 12-12 12" fill="none" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();

  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // 保留字段
  header.writeUInt16LE(1, 2); // 图标类型
  header.writeUInt16LE(1, 4); // 图片数量
  header.writeUInt8(size, 6); // 宽
  header.writeUInt8(size, 7); // 高
  header.writeUInt16LE(1, 10); // 色彩平面数
  header.writeUInt16LE(32, 12); // 每像素位数
  header.writeUInt32LE(png.length, 14); // 图片数据长度
  header.writeUInt32LE(22, 18); // 图片数据偏移

  return Buffer.concat([header, png]);
}

for (const { file, image } of targets) {
  const output = path.join(root, file);
  await mkdir(path.dirname(output), { recursive: true });
  const info = await sharp(Buffer.from(image)).png().toFile(output);
  console.log(`generated ${file} (${info.width}x${info.height})`);
}

await writeFile(path.join(root, 'public/favicon.ico'), await faviconIco());
console.log('generated public/favicon.ico (32x32)');
