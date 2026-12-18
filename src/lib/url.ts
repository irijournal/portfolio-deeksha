/** Base-path aware links. Works on a custom domain ('/') and on GitHub Pages ('/upgate/'). */
const RAW_BASE = import.meta.env.BASE_URL || '/';
export const BASE = RAW_BASE.endsWith('/') ? RAW_BASE : RAW_BASE + '/';

export function url(path = ''): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  return BASE + path.replace(/^\/+/, '');
}

/** Upgate's own pages use art cut-outs made from public-domain paintings (see /credits/). */
export const emoji = (name: string) => url(`art/s/${name}.webp`);
/** The fictional concept demos keep their own playful emoji sets. */
export const demoEmoji = (name: string) => url(`emoji/${name}.webp`);
/** A full artwork image: key from src/data/art.ts. `m` = 640px version. */
export const art = (key: string, size: 'm' | 'l' = 'l') => url(size === 'm' ? `art/m/${key}.webp` : `art/${key}.webp`);

/** Absolute URL for canonical / OG / schema. */
export function absolute(path = '', site?: URL | string): string {
  const origin = (site ? new URL(site.toString()) : new URL('https://upgate.in')).origin;
  return origin + url(path);
}
