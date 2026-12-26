/**
 * Mermaid 图表渲染（按需加载，仅当文章中存在 mermaid 代码块时才会下载 mermaid）
 *
 * - Markdown 源码中仍保留可读、可编辑的 ```mermaid 围栏
 * - 自动适配浅色 / 深色主题，主题切换时重新渲染
 * - 图表自适应正文宽度，移动端不溢出
 * - 支持「放大查看」与缩放按钮
 */

const mermaidArticle = document.querySelector<HTMLElement>('[data-post-body]');
if (mermaidArticle) {
  let dialog = document.querySelector<HTMLDialogElement>('.mermaid-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'mermaid-dialog';
    dialog.innerHTML =
      '<div class="mermaid-dialog__bar">' +
      '<span>图表预览</span>' +
      '<div class="mermaid-dialog__tools">' +
      '<button type="button" data-zoom="out" aria-label="缩小">−</button>' +
      '<button type="button" data-zoom="reset" aria-label="重置缩放">100%</button>' +
      '<button type="button" data-zoom="in" aria-label="放大">+</button>' +
      '<button type="button" data-zoom="close" aria-label="关闭">×</button>' +
      '</div></div><div class="mermaid-dialog__canvas"></div>';
    document.body.append(dialog);

    const canvas = dialog.querySelector<HTMLElement>('.mermaid-dialog__canvas')!;
    const resetLabel = dialog.querySelector<HTMLElement>('[data-zoom="reset"]')!;
    let scale = 1;
    const applyScale = () => {
      const svg = canvas.querySelector('svg');
      if (svg) svg.style.transform = `scale(${scale})`;
      resetLabel.textContent = `${Math.round(scale * 100)}%`;
    };
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog?.close();
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-zoom]');
      if (!button) return;
      const action = button.dataset.zoom;
      if (action === 'close') dialog?.close();
      else if (action === 'in') scale = Math.min(3, scale + 0.25);
      else if (action === 'out') scale = Math.max(0.5, scale - 0.25);
      else if (action === 'reset') scale = 1;
      applyScale();
    });
  }

  const renderAll = async () => {
    const sources = [...mermaidArticle.querySelectorAll<HTMLPreElement>('pre.mermaid-source, pre > code.language-mermaid')];
    const blocks = sources.map((node) => (node.tagName === 'PRE' ? node : node.parentElement)).filter(Boolean) as HTMLPreElement[];
    if (blocks.length === 0) return;

    const { default: mermaid } = await import('mermaid');
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';
    mermaid.initialize({
      startOnLoad: false,
      theme,
      securityLevel: 'strict',
      fontFamily: 'var(--font-sans)',
      flowchart: { useMaxWidth: true },
      sequence: { useMaxWidth: true },
    });

    let seq = 0;
    for (const pre of blocks) {
      const code = pre.querySelector('code');
      if (!code) continue;
      const lines = [...code.querySelectorAll<HTMLElement>('.line')];
      const source = (lines.length > 0 ? lines.map((l) => l.textContent).join('\n') : code.textContent ?? '').trim();
      if (!source) continue;

      const id = `mermaid-${Date.now().toString(36)}-${seq++}`;
      try {
        const { svg } = await mermaid.render(id, source);
        let figure = pre.parentElement?.closest<HTMLElement>('.mermaid-figure') ?? null;
        if (!figure) {
          figure = document.createElement('figure');
          figure.className = 'mermaid-figure';
          pre.replaceWith(figure);
        }
        figure.innerHTML =
          '<div class="mermaid-figure__canvas"></div>' +
          '<button type="button" class="mermaid-figure__zoom" aria-label="放大查看图表">放大查看</button>';
        figure.querySelector<HTMLElement>('.mermaid-figure__canvas')!.innerHTML = svg;

        figure.querySelector<HTMLButtonElement>('.mermaid-figure__zoom')?.addEventListener('click', () => {
          if (!dialog) return;
          const canvas = dialog.querySelector<HTMLElement>('.mermaid-dialog__canvas')!;
          canvas.innerHTML = svg;
          const resetLabel = dialog.querySelector<HTMLElement>('[data-zoom="reset"]')!;
          resetLabel.textContent = '100%';
          const svgEl = canvas.querySelector('svg');
          if (svgEl) svgEl.style.transform = 'scale(1)';
          dialog.showModal();
        });
      } catch (error) {
        console.error('Mermaid 图表渲染失败：', error);
        const notice = document.createElement('p');
        notice.className = 'mermaid-figure__error';
        notice.textContent = '图表渲染失败，请检查 Mermaid 语法。';
        pre.replaceWith(notice);
      }
    }
  };

  void renderAll();

  // 主题切换时重新渲染，保持明暗图表配色一致
  let timer: number | undefined;
  new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void renderAll(), 120);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
