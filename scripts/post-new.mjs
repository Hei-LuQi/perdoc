/**
 * 快速创建文章（npm run post:new）
 *
 * 纯 Node.js 内置模块实现，不引入第三方依赖。
 * 通过终端交互收集文章信息，严格按 src/content.config.ts 的 Schema 生成 Frontmatter，
 * 并自动创建配套图片资源目录 public/images/articles/<slug>/。
 */
import { createInterface } from 'node:readline/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'src/content/blog');
const TEMPLATES_DIR = path.join(ROOT, 'templates');
const ASSETS_ROOT = path.join(ROOT, 'public/images/articles');
const TAXONOMY_FILE = path.join(ROOT, 'src/config/taxonomy.ts');

/** 文章类型 → 模板文件（与需求中的 8 种类型一一对应） */
const ARTICLE_TYPES = [
  { name: '技术原理', en: 'principle', template: 'article-principle.md', desc: '深入讲解某个技术的原理、机制和底层实现' },
  { name: '源码分析', en: 'source-code', template: 'article-source-code.md', desc: '分析框架、组件、类、方法的源码实现' },
  { name: '实战教程', en: 'tutorial', template: 'article-tutorial.md', desc: '从零开始完成某个功能或项目' },
  { name: '问题排查', en: 'troubleshooting', template: 'article-troubleshooting.md', desc: '记录实际开发问题、错误原因和解决方案' },
  { name: '架构设计', en: 'architecture', template: 'article-architecture.md', desc: '记录系统架构、技术选型和设计思路' },
  { name: '技术方案', en: 'solution', template: 'article-solution.md', desc: '记录某个技术问题的解决方案和实现细节' },
  { name: '学习笔记', en: 'notes', template: 'article-notes.md', desc: '记录知识点、技术总结和学习心得' },
  { name: 'AI 技术', en: 'ai', template: 'article-ai.md', desc: '记录 AI、RAG、Agent、大模型应用等技术研究' },
];

/** 从 taxonomy.ts 读取分类列表，保证与内容集合 Schema 的唯一信息源一致 */
function loadCategories() {
  const source = readFileSync(TAXONOMY_FILE, 'utf8');
  const block = source.match(/export const CATEGORIES: CategoryConfig\[\] = \[([\s\S]*?)\];/);
  if (!block) throw new Error('无法从 src/config/taxonomy.ts 解析分类列表');
  const names = [...block[1].matchAll(/name:\s*'([^']+)'/g)].map((m) => m[1]);
  if (names.length === 0) throw new Error('分类列表为空');
  return names;
}

/** 把标题中可用的英文/数字转成 URL slug；纯中文标题返回空串 */
function slugFromTitle(title) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '');
}

/** 规范化用户输入的 slug */
function normalizeSlug(input) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

/** 生成不冲突的文件名 */
function uniqueFileName(date, slug) {
  let candidate = `${date}-${slug}.md`;
  let index = 2;
  while (existsSync(path.join(CONTENT_DIR, candidate))) {
    candidate = `${date}-${slug}-${index}.md`;
    index += 1;
  }
  return candidate;
}

/** YAML 双引号字符串（JSON 字符串是合法 YAML，可安全处理引号、冒号、换行等） */
const yamlStr = (value) => JSON.stringify(value);

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function promptChoice(rl, label, items, formatter) {
  console.log(`\n${label}`);
  items.forEach((item, i) => console.log(`  ${String(i + 1).padStart(2, ' ')}. ${formatter(item)}`));
  while (true) {
    const answer = (await rl.question(`请选择（1-${items.length}）：`)).trim();
    const idx = Number(answer);
    if (Number.isInteger(idx) && idx >= 1 && idx <= items.length) return items[idx - 1];
    const byName = items.find((item) => formatter(item).startsWith(answer) && answer.length > 0);
    if (byName) return byName;
    console.log('输入无效，请重新选择。');
  }
}

async function promptYesNo(rl, label, defaultValue = false) {
  const answer = (await rl.question(`${label} [y/N]：${defaultValue ? '(默认 y) ' : ''}`)).trim().toLowerCase();
  if (answer === '') return defaultValue;
  if (['y', 'yes', '是'].includes(answer)) return true;
  if (['n', 'no', '否'].includes(answer)) return false;
  console.log('请输入 y 或 n。');
  return promptYesNo(rl, label, defaultValue);
}

async function main() {
  const categories = loadCategories();
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  try {
    console.log('=== 新建技术文章 ===');

    const type = await promptChoice(
      rl,
      '选择文章类型：',
      ARTICLE_TYPES,
      (t) => `${t.name} — ${t.desc}`,
    );

    let title = '';
    while (!title) {
      title = (await rl.question('\n文章标题：')).trim();
      if (!title) console.log('标题不能为空。');
      else if (title.length > 80) {
        console.log('标题不能超过 80 个字符（内容集合 Schema 限制）。');
        title = '';
      }
    }

    const category = await promptChoice(rl, '\n选择文章分类：', categories, (c) => c);

    const tagsRaw = (await rl.question('\n文章标签（逗号分隔，可留空）：')).trim();
    const tags = [...new Set(tagsRaw.split(/[,，]/).map((t) => t.trim()).filter(Boolean))];

    let description = '';
    while (!description) {
      description = (await rl.question('\n文章简介：')).trim();
      if (!description) console.log('简介不能为空。');
      else if (description.length > 200) {
        console.log('简介不能超过 200 个字符（内容集合 Schema 限制）。');
        description = '';
      }
    }

    const featured = await promptYesNo(rl, '\n是否置顶（首页精选）', false);
    const draft = await promptYesNo(rl, '是否作为草稿（草稿不进入正式构建）', false);

    const date = todayISO();
    const autoSlug = slugFromTitle(title);
    const fallbackSlug = `${type.en}-${date.replace(/-/g, '')}`;
    let slug = autoSlug;
    if (!slug) {
      const suggested = fallbackSlug;
      const input = (await rl.question(`\n标题为中文，请输入英文 URL Slug [${suggested}]：`)).trim();
      slug = normalizeSlug(input || suggested);
    } else {
      const input = (await rl.question(`\n自动生成的 URL Slug [${slug}]（可直接回车或输入新值）：`)).trim();
      if (input) slug = normalizeSlug(input);
    }
    while (!slug) {
      slug = normalizeSlug(await rl.question('URL Slug 不能为空，请输入英文或数字：'));
    }

    const templatePath = path.join(TEMPLATES_DIR, type.template);
    if (!existsSync(templatePath)) throw new Error(`模板文件不存在：${templatePath}`);
    const body = readFileSync(templatePath, 'utf8');

    mkdirSync(CONTENT_DIR, { recursive: true });
    const fileName = uniqueFileName(date, slug);
    const filePath = path.join(CONTENT_DIR, fileName);

    const frontmatter = [
      '---',
      `title: ${yamlStr(title)}`,
      `description: ${yamlStr(description)}`,
      `pubDate: ${date}`,
      `category: ${yamlStr(category)}`,
      'tags:',
      ...(tags.length > 0 ? tags.map((tag) => `  - ${yamlStr(tag)}`) : '  []'.split('\n')),
      `draft: ${draft}`,
      `featured: ${featured}`,
      '---',
      '',
    ].join('\n');

    writeFileSync(filePath, frontmatter + body, 'utf8');

    // 配套资源目录：与最终文件名（含防冲突后缀）保持一致，避免同名文章共用资源目录
    const assetSlug = fileName.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
    const assetDir = path.join(ASSETS_ROOT, assetSlug);
    mkdirSync(assetDir, { recursive: true });
    const gitkeep = path.join(assetDir, '.gitkeep');
    if (!existsSync(gitkeep)) writeFileSync(gitkeep, '', 'utf8');

    console.log('\n=== 创建完成 ===');
    console.log(`文章文件：${filePath}`);
    console.log(`资源目录：${assetDir}`);
    console.log(`文章类型：${type.name}（模板 ${type.template}）`);
    console.log(`分类 / 标签：${category} / ${tags.length > 0 ? tags.join(', ') : '无'}`);
    console.log(`草稿：${draft ? '是（仅本地 dev 可见）' : '否'}`);
    console.log('\n图片放入资源目录后，可在正文中这样引用：');
    console.log(`  ![图片说明](/images/articles/${assetSlug}/architecture.png)`);
    console.log(`  <caption>图 1：图片说明</caption>`);
    console.log('\n下一步：npm run dev 预览，或直接编辑上文中的文章文件。');
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(`\n创建失败：${error.message}`);
  process.exitCode = 1;
});
