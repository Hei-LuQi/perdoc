/**
 * 文章页的交互增强（纯原生脚本，无第三方依赖）：
 * 1. 阅读进度条
 * 2. 代码块：包裹容器、语言标签、复制按钮
 * 3. 标题锚点链接
 * 4. 目录高亮当前章节
 * 5. 返回顶部
 *
 * 以上均为渐进增强：脚本未执行时，正文与代码仍可正常阅读。
 */

const progress = document.querySelector<HTMLElement>('[data-reading-progress]');
const article = document.querySelector<HTMLElement>('[data-post-body]');
const backToTop = document.querySelector<HTMLButtonElement>('[data-back-to-top]');

/* ---------- 1. 阅读进度 ---------- */
function updateProgress() {
  if (!progress) return;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
  progress.style.transform = `scaleX(${ratio})`;
  backToTop?.classList.toggle('is-visible', window.scrollY > 480);
}

let ticking = false;
window.addEventListener(
  'scroll',
  () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateProgress();
      ticking = false;
    });
  },
  { passive: true },
);
updateProgress();

backToTop?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ---------- 2. 代码块 ---------- */
if (article) {
  for (const pre of article.querySelectorAll<HTMLPreElement>('pre')) {
    const code = pre.querySelector('code');
    if (!code) continue;

    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    pre.replaceWith(wrapper);
    wrapper.append(pre);

    const language = pre.getAttribute('data-language');
    if (language && language !== 'plaintext' && language !== 'txt') {
      const label = document.createElement('span');
      label.className = 'code-block__lang';
      label.textContent = language;
      wrapper.append(label);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-block__copy';
    button.setAttribute('aria-label', '复制代码');
    button.innerHTML =
      '<svg class="icon icon-copy" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg><svg class="icon icon-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>复制</span>';
    wrapper.append(button);

    button.addEventListener('click', async () => {
      const text = code.innerText;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // 非安全上下文（如 http 局域网地址）下剪贴板 API 不可用，回退到选中文本
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(code);
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.execCommand('copy');
        selection?.removeAllRanges();
      }
      button.classList.add('is-copied');
      button.querySelector('span')!.textContent = '已复制';
      setTimeout(() => {
        button.classList.remove('is-copied');
        button.querySelector('span')!.textContent = '复制';
      }, 1600);
    });
  }
}

/* ---------- 3 & 4. 标题锚点与目录高亮 ---------- */
if (article) {
  const headings = [...article.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]')];

  for (const heading of headings) {
    const anchor = document.createElement('a');
    anchor.className = 'heading-anchor';
    anchor.href = `#${heading.id}`;
    anchor.setAttribute('aria-label', '链接到此标题');
    anchor.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
    heading.append(anchor);
  }

  const tocLinks = new Map<string, HTMLAnchorElement[]>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.toc__link')) {
    const id = decodeURIComponent(link.hash.slice(1));
    tocLinks.set(id, [...(tocLinks.get(id) ?? []), link]);
  }

  if (headings.length > 0 && tocLinks.size > 0 && 'IntersectionObserver' in window) {
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // 取当前可见标题中位置最靠上的一个作为激活项
        const current = headings.find((h) => visible.has(h.id)) ?? headings[0];
        for (const [id, links] of tocLinks) {
          for (const link of links) link.classList.toggle('is-active', id === current.id);
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0 },
    );
    for (const heading of headings) observer.observe(heading);
  }
}
