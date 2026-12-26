/**
 * remark 插件：为 Markdown 中的站内绝对路径图片自动补上 Astro base 前缀
 *
 * 项目部署在 GitHub Pages 项目站点（base: '/perdoc/'）时，
 * 直接写 `/images/articles/foo/bar.png` 会指向域名根目录导致 404。
 * 本插件在构建期把它改写为 `/perdoc/images/articles/foo/bar.png`，
 * 作者无需关心部署子路径；本地 dev 与正式构建行为一致。
 *
 * 不影响以 http(s)://、//、data: 或相对路径（../、./）开头的图片。
 */
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  fn(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, fn);
  }
}

export default function remarkAssetBase(base = '/') {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return (tree) => {
    if (prefix === '/') return;
    walk(tree, (node) => {
      if (node.type !== 'image' || typeof node.url !== 'string') return;
      if (!node.url.startsWith('/') || node.url.startsWith('//')) return;
      if (node.url.startsWith(prefix)) return;
      node.url = `${prefix}${node.url.slice(1)}`;
    });
  };
}
