/**
 * 站点冒烟测试：用真实浏览器检查构建产物。
 *
 * 用法：
 *   npm run build && npm run preview          # 先启动预览服务器
 *   node scripts/smoke-test.mjs [baseUrl]     # 默认 http://localhost:4321
 *
 * 检查项：
 *   1. 从首页出发遍历所有站内链接，报告打不开（非 2xx）的页面
 *   2. 桌面 / 平板 / 手机三种视口下的横向溢出
 *   3. 控制台错误、未捕获异常、失败的资源请求
 *   4. 全文搜索：中文与英文关键词、键盘操作、空结果
 *   5. 交互功能：主题切换、代码复制、目录锚点、阅读进度、返回顶部、移动端菜单
 *
 * 依赖：本机已安装 Edge 或 Chrome；脚本通过调试协议（CDP）驱动浏览器，无需安装其他依赖。
 * 截图输出到系统临时目录（不写入项目目录）。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = (process.argv[2] ?? 'http://localhost:4321').replace(/\/$/, '');
const DEBUG_PORT = 9333;
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 820, height: 1100 },
  { name: 'mobile', width: 375, height: 812 },
];

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const browserPath = BROWSER_CANDIDATES.find((candidate) => existsSync(candidate));
if (!browserPath) {
  console.error('未找到 Edge 或 Chrome，可通过环境变量 BROWSER_PATH 指定浏览器路径。');
  process.exit(1);
}

/* ---------- 启动浏览器并连接调试协议 ---------- */

const profileDir = mkdtempSync(path.join(tmpdir(), 'blog-smoke-profile-'));
const browser = spawn(
  browserPath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForBrowser() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (response.ok) return;
    } catch {
      /* 浏览器尚未就绪 */
    }
    await sleep(200);
  }
  throw new Error('浏览器启动超时');
}

class Cdp {
  #socket;
  #nextId = 1;
  #pending = new Map();
  #listeners = new Map();

  static async connect() {
    const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
    const page = targets.find((target) => target.type === 'page');
    const cdp = new Cdp();
    await cdp.#open(page.webSocketDebuggerUrl);
    return cdp;
  }

  #open(url) {
    return new Promise((resolve, reject) => {
      this.#socket = new WebSocket(url);
      this.#socket.onopen = () => resolve();
      this.#socket.onerror = () => reject(new Error('无法连接浏览器调试端口'));
      this.#socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.id) {
          const pending = this.#pending.get(message.id);
          if (!pending) return;
          this.#pending.delete(message.id);
          if (message.error) pending.reject(new Error(message.error.message));
          else pending.resolve(message.result);
        } else {
          for (const listener of this.#listeners.get(message.method) ?? []) listener(message.params);
        }
      };
    });
  }

  on(method, listener) {
    this.#listeners.set(method, [...(this.#listeners.get(method) ?? []), listener]);
    return () => {
      this.#listeners.set(
        method,
        (this.#listeners.get(method) ?? []).filter((item) => item !== listener),
      );
    };
  }

  /** 等待某个事件触发一次 */
  once(method) {
    return new Promise((resolve) => {
      const off = this.on(method, (params) => {
        off();
        resolve(params);
      });
    });
  }

  send(method, params = {}) {
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.#socket.close();
  }
}

/* ---------- 测试逻辑 ---------- */

const results = {
  pages: new Set(),
  broken: [],
  overflow: [],
  consoleErrors: [],
  search: {},
  interactions: {},
};

/** 当前正在访问的页面，用于给控制台错误标注来源 */
let currentUrl = BASE;

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? '页面脚本执行失败');
  return result.value;
}

async function goto(cdp, url) {
  const loaded = cdp.once('Page.loadEventFired');
  const response = await cdp.send('Page.navigate', { url });
  await loaded;
  await sleep(120); // 等待模块脚本执行完毕
  return response;
}

function isInternal(url) {
  return url.startsWith(BASE) || url.startsWith(BASE.replace(/^https?:\/\//, ''));
}

async function collectLinks(cdp) {
  return evaluate(cdp, `[...document.querySelectorAll('a[href]')]
    .map((a) => a.href)
    .filter((href) => href.startsWith(${JSON.stringify(BASE)}) && !href.includes('mailto:'))`);
}

async function checkOverflow(cdp, viewport, url) {
  const overflow = await evaluate(
    cdp,
    `(() => {
      const doc = document.documentElement;
      const limit = doc.clientWidth + 1;
      if (doc.scrollWidth <= limit) return null;
      const culprits = [...document.querySelectorAll('body *')]
        .filter((el) => el.getBoundingClientRect().right > limit)
        .slice(0, 3)
        .map((el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').join('.') : ''));
      return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, culprits };
    })()`,
  );
  if (overflow) results.overflow.push({ viewport: viewport.name, url, ...overflow });
}

async function runSearch(cdp, query) {
  return evaluate(
    cdp,
    `(async () => {
      const dialog = document.getElementById('search-dialog');
      const input = document.getElementById('search-input');
      const status = document.getElementById('search-status');
      // 先关闭再打开，确保读到的是本次查询的结果，而不是上一次遗留的内容
      if (dialog.open) dialog.close();
      // 关闭事件是异步派发的，等它处理完（会清空输入框）再输入新的关键词
      await new Promise((r) => setTimeout(r, 200));
      document.querySelector('[data-search-open]').click();
      input.value = ${JSON.stringify(query)};
      input.dispatchEvent(new Event('input', { bubbles: true }));

      let titles = [];
      let statusText = '';
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 100));
        titles = [...document.querySelectorAll('.search-result__title')].map((el) => el.textContent.trim());
        statusText = status.textContent.trim();
        const settled = !statusText.includes('加载') && (titles.length > 0 || statusText !== '');
        if (settled) break;
      }
      return { titles, status: statusText, emptyState: status.classList.contains('search-dialog__status--empty') };
    })()`,
  );
}

try {
  await waitForBrowser();
  const cdp = await Cdp.connect();
  /** 故意访问的不存在页面，用于验证 404 页面，不计入坏链接 */
  const MISSING_PAGE = `${BASE}/this-page-does-not-exist/`;
  const navigationStatus = new Map();
  const requestUrls = new Map();
  const record = (list, url, text) => list.push({ url, text });

  cdp.on('Runtime.exceptionThrown', (params) => {
    const text = params.exceptionDetails.exception?.description ?? params.exceptionDetails.text;
    record(results.consoleErrors, currentUrl, text.split('\n')[0]);
  });
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type !== 'error') return;
    record(results.consoleErrors, currentUrl, params.args.map((a) => a.value ?? a.description).join(' '));
  });
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry.level !== 'error') return;
    const url = params.entry.url || currentUrl;
    if (url === MISSING_PAGE) return;
    record(results.consoleErrors, url, params.entry.text.replace('Failed to load resource: ', ''));
  });
  cdp.on('Network.requestWillBeSent', (params) => {
    requestUrls.set(params.requestId, params.request.url);
  });
  cdp.on('Network.responseReceived', (params) => {
    const { url, status } = params.response;
    if (params.type === 'Document') navigationStatus.set(url.split('#')[0], status);
    if (status >= 400 && url.startsWith(BASE) && url.split('#')[0] !== MISSING_PAGE) {
      results.broken.push({ url, status });
    }
  });
  cdp.on('Network.loadingFailed', (params) => {
    if (params.canceled) return;
    results.broken.push({ url: requestUrls.get(params.requestId) ?? currentUrl, error: params.errorText });
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');

  /* 1. 遍历链接 */
  const queue = [`${BASE}/`];
  const visited = new Set();
  while (queue.length > 0) {
    const url = queue.shift();
    const key = url.split('#')[0];
    if (visited.has(key)) continue;
    visited.add(key);
    currentUrl = url;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const response = await goto(cdp, key);
    if (!response || response.errorText) {
      results.broken.push({ url: key, error: response?.errorText ?? 'no response' });
      continue;
    }
    results.pages.add(key);
    for (const link of await collectLinks(cdp)) {
      const target = link.split('#')[0];
      if (!visited.has(target) && !queue.includes(target)) queue.push(target);
    }
  }

  /* 2. 三种视口检查溢出 */
  for (const url of results.pages) {
    for (const viewport of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: viewport.name === 'mobile',
      });
      await goto(cdp, url);
      await checkOverflow(cdp, viewport, url);
    }
  }

  /* 3. 404 页面 */
  currentUrl = MISSING_PAGE;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await goto(cdp, currentUrl);
  results.notFoundStatus = navigationStatus.get(MISSING_PAGE);
  results.notFoundRendered = await evaluate(cdp, `Boolean(document.querySelector('.not-found'))`);

  /* 4. 搜索 */
  currentUrl = `${BASE}/`;
  await goto(cdp, currentUrl);
  for (const query of ['并发', '索引', '缓存穿透', 'RAG', '自动配置', '限流插件', '不存在的词xyzzy']) {
    results.search[query] = await runSearch(cdp, query);
  }
  // 键盘：方向键选择 + Esc 关闭
  results.search.keyboard = await evaluate(
    cdp,
    `(async () => {
      const input = document.getElementById('search-input');
      const dialog = document.getElementById('search-dialog');
      input.value = '索引';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 800));
      const before = document.querySelectorAll('.search-result.is-active').length;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      const afterDown = document.querySelectorAll('.search-result.is-active').length;
      dialog.dispatchEvent(new Event('close'));
      return { activeBeforeArrow: before, activeAfterArrow: afterDown };
    })()`,
  );

  /* 5. 交互功能：主题切换、代码复制、目录锚点、阅读进度、返回顶部、移动端菜单 */
  currentUrl = `${BASE}/`;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await goto(cdp, currentUrl);
  results.interactions.themeToggle = await evaluate(
    cdp,
    `(async () => {
      const root = document.documentElement;
      const before = root.dataset.theme;
      document.querySelector('.theme-toggle').click();
      const after = root.dataset.theme;
      let stored = null;
      try { stored = localStorage.getItem('theme'); } catch {}
      return { before, after, changed: before !== after, storedMatches: stored === after };
    })()`,
  );

  currentUrl = `${BASE}/blog/mysql-index-and-sql-optimization/`;
  await goto(cdp, currentUrl);
  results.interactions.post = await evaluate(
    cdp,
    `(async () => {
      const out = {};
      out.codeBlocks = document.querySelectorAll('.code-block').length;
      out.languageLabels = [...new Set([...document.querySelectorAll('.code-block__lang')].map((el) => el.textContent))];

      const tocHrefs = [...document.querySelectorAll('.toc--aside .toc__link')].map((a) => decodeURIComponent(a.hash.slice(1)));
      out.tocLinks = tocHrefs.length;
      out.tocTargetsExist = tocHrefs.length > 0 && tocHrefs.every((id) => document.getElementById(id));

      const copy = document.querySelector('.code-block__copy');
      copy.click();
      await new Promise((r) => setTimeout(r, 200));
      out.copyFeedback = copy.classList.contains('is-copied') ? copy.textContent.trim() : null;

      window.scrollTo(0, document.documentElement.scrollHeight * 0.6);
      await new Promise((r) => setTimeout(r, 400));
      out.readingProgress = document.querySelector('[data-reading-progress]').style.transform;
      out.backToTopVisible = document.querySelector('[data-back-to-top]').classList.contains('is-visible');
      // 桌面侧栏目录与移动端折叠目录各有一套链接，这里只统计侧栏目录中高亮的数量
      out.activeTocLinks = document.querySelectorAll('.toc--aside .toc__link.is-active').length;
      out.headingAnchors = document.querySelectorAll('.prose .heading-anchor').length;
      return out;
    })()`,
  );

  currentUrl = `${BASE}/`;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await goto(cdp, currentUrl);
  results.interactions.mobileMenu = await evaluate(
    cdp,
    `(async () => {
      const toggle = document.querySelector('[data-menu-toggle]');
      const nav = document.querySelector('[data-mobile-nav]');
      toggle.click();
      const opened = !nav.hidden && toggle.getAttribute('aria-expanded') === 'true';
      toggle.click();
      const closed = nav.hidden && toggle.getAttribute('aria-expanded') === 'false';
      return { opened, closed };
    })()`,
  );

  /* 6. 截图（输出到系统临时目录） */
  const shotDir = path.join(tmpdir(), 'blog-smoke-screenshots');
  mkdirSync(shotDir, { recursive: true });
  const shots = [
    ['home-desktop', `${BASE}/`, VIEWPORTS[0], 'light', null],
    ['home-mobile', `${BASE}/`, VIEWPORTS[2], 'light', null],
    ['post-desktop', `${BASE}/blog/spring-ai-rag/`, VIEWPORTS[0], 'light', null],
    ['post-desktop-dark', `${BASE}/blog/spring-ai-rag/`, VIEWPORTS[0], 'dark', null],
    ['post-code-dark', `${BASE}/blog/mysql-index-and-sql-optimization/`, VIEWPORTS[0], 'dark', '.code-block'],
    ['post-code-mobile', `${BASE}/blog/mysql-index-and-sql-optimization/`, VIEWPORTS[2], 'light', '.code-block'],
    ['post-table-mobile', `${BASE}/blog/mysql-index-and-sql-optimization/`, VIEWPORTS[2], 'light', 'table'],
    ['blog-tablet', `${BASE}/blog/`, VIEWPORTS[1], 'light', null],
    ['search-dialog', `${BASE}/`, VIEWPORTS[0], 'light', 'search'],
  ];
  for (const [name, url, viewport, theme, scrollTo] of shots) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: viewport.name === 'mobile',
    });
    await goto(cdp, url);
    await evaluate(cdp, `document.documentElement.dataset.theme = ${JSON.stringify(theme)}`);
    if (scrollTo === 'search') {
      await runSearch(cdp, '索引');
    } else if (scrollTo) {
      await evaluate(cdp, `document.querySelector(${JSON.stringify(scrollTo)})?.scrollIntoView({ block: 'center' })`);
    }
    await sleep(250);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(shotDir, `${name}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
  }
  results.screenshotDir = shotDir;

  cdp.close();
} finally {
  browser.kill();
  // 浏览器进程退出后清理临时用户目录
  await sleep(500);
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    /* 临时目录清理失败不影响测试结果 */
  }
}

/* ---------- 输出报告 ---------- */

const unique = (items, key) => [...new Map(items.map((item) => [key(item), item])).values()];
const broken = unique(results.broken, (item) => `${item.url}${item.status ?? item.error}`);
const consoleErrors = unique(results.consoleErrors, (item) => `${item.url}|${item.text}`);

console.log(`页面：已访问 ${results.pages.size} 个站内页面`);
console.log(`404 页面：状态码 ${results.notFoundStatus}，自定义 404 页面${results.notFoundRendered ? '已' : '未'}展示`);
console.log(`\n打不开的链接（${broken.length}）：`);
for (const item of broken) console.log(`  - ${item.url} ${item.status ?? item.error ?? ''}`);
console.log(`\n横向溢出（${results.overflow.length}）：`);
for (const item of results.overflow) console.log(`  - [${item.viewport}] ${item.url} (${item.scrollWidth} > ${item.clientWidth}) ${item.culprits.join(', ')}`);
console.log(`\n控制台错误（${consoleErrors.length}）：`);
for (const item of consoleErrors) console.log(`  - ${item.url}\n      ${item.text}`);
console.log('\n搜索：');
for (const [query, outcome] of Object.entries(results.search)) {
  if (query === 'keyboard') {
    console.log(`  键盘：${JSON.stringify(outcome)}`);
    continue;
  }
  console.log(`  “${query}” → ${outcome.titles.length} 条 [${outcome.status}]${outcome.emptyState ? ' (空状态)' : ''}`);
  for (const title of outcome.titles) console.log(`      - ${title}`);
}
console.log('\n交互功能：');
for (const [name, outcome] of Object.entries(results.interactions ?? {})) {
  console.log(`  ${name}: ${JSON.stringify(outcome)}`);
}
console.log(`\n截图目录：${results.screenshotDir}`);

const interactions = results.interactions ?? {};
const interactionsOk =
  interactions.themeToggle?.changed === true &&
  interactions.themeToggle?.storedMatches === true &&
  interactions.post?.codeBlocks > 0 &&
  interactions.post?.languageLabels?.length > 0 &&
  interactions.post?.tocTargetsExist === true &&
  interactions.post?.copyFeedback === '已复制' &&
  interactions.post?.readingProgress !== 'scaleX(0)' &&
  interactions.post?.backToTopVisible === true &&
  interactions.post?.activeTocLinks === 1 &&
  interactions.post?.headingAnchors > 0 &&
  interactions.mobileMenu?.opened === true &&
  interactions.mobileMenu?.closed === true;

const failedSearches = Object.entries(results.search)
  .filter(([query, outcome]) => query !== 'keyboard' && !query.startsWith('不存在') && outcome.titles.length === 0)
  .map(([query]) => query);
if (failedSearches.length > 0) console.log(`\n未返回结果的有效搜索词：${failedSearches.join('、')}`);
const keyboardOk = results.search.keyboard?.activeAfterArrow === 1;
// 不存在的词必须显示空状态，且不能返回任何结果
const emptyProbe = Object.entries(results.search).find(([query]) => query.startsWith('不存在'))?.[1];
const emptyStateOk = Boolean(emptyProbe && emptyProbe.emptyState && emptyProbe.titles.length === 0);

const failed =
  broken.length > 0 ||
  results.overflow.length > 0 ||
  consoleErrors.length > 0 ||
  failedSearches.length > 0 ||
  !keyboardOk ||
  !emptyStateOk ||
  results.notFoundStatus !== 404 ||
  !results.notFoundRendered ||
  !interactionsOk;
process.exit(failed ? 1 : 0);
