/** Everything on the CV. The words live in cv.json: edit them in Pages CMS (CV). */
import data from './cv.json';

type T4 = [string, string, string, string];
export const MAIL: string = data.mail;
export const LINKEDIN: string = data.linkedin;
export const work = data.work.map(({ logo: _l, ...w }) => ({ ...w, links: [{ label: 'Ask me about this', href: '#contact' }] }));
export const edu = data.edu.map((e) => [e.when, e.title, e.where, e.logo] as T4);
export const honours = data.honours.map((h) => [h.big, h.title, h.text] as [string, string, string]);
export const stage = data.stage.map((s) => [s.title, s.items] as [string, string[]]);
export const arts = data.arts.map((a) => [a.outlet, a.title, a.date, a.logo] as T4);
export const talks = data.talks.map((t) => [t.date, t.where, t.title, t.event] as T4);
export const field: string[] = data.field;
export const langs = data.langs.map((l) => [l.script, l.name, l.level, l.code] as T4);
export const skills = data.skills.map((s) => [s.title, s.items] as [string, string[]]);
export const logos = data.logos.map((l) => [l.key, l.name] as [string, string]);
export const stats = data.stats.map((s) => [s.n, s.suffix, s.label] as [number, string, string]);
export const URLS: Record<string, string> = Object.fromEntries([
  ...data.arts.filter((a) => a.url).map((a) => [a.title, a.url]),
  ...data.links.map((l) => [l.title, l.url]),
]);
export const SCREEN: { title: string; where: string; url: string }[] = data.screen;
export const WORK_LOGO: Record<string, string> = Object.fromEntries([
  ...data.work.filter((w) => w.logo).map((w) => [w.title, w.logo]),
  ...data.workLogos.map((w) => [w.title, w.logo]),
]);
export const MEDAL: string[] = data.medal;
