import type { APIContext } from 'astro';
import { SITE } from '../config/site';

/** robots.txt 由构建生成，保证其中的 Sitemap 地址与站点配置始终一致 */
export function GET(context: APIContext) {
  const sitemapUrl = new URL('sitemap-index.xml', context.site ?? SITE.url);
  const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${sitemapUrl}`, ''].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
