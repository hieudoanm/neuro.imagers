import { marked } from 'marked';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const POSTS_DIR = path.join(process.cwd(), 'md', 'posts');

export interface Post {
  /** URL slug — filename without .md (unique across subdirectories) */
  slug: string;
  title: string;
  description: string;
  date: string;
  order: number;
  /** Series/modality grouping, e.g. 'EEG', 'fMRI' — empty when unset */
  series: string;
  tags: string[];
  /** Rendered HTML body (front matter and leading H1 stripped) */
  html: string;
  /** Plain text for descriptions/search */
  text: string;
}

const walk = (dir: string, out: string[]): void => {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.md')) out.push(full);
  }
};

const unquote = (value: string): string => value.replace(/^['"]+|['"]+$/g, '');

const parseFrontmatter = (
  raw: string
): { data: Record<string, string>; body: string } => {
  if (!raw.startsWith('---')) return { data: {}, body: raw };
  const end = raw.indexOf('\n---', 3);
  if (end === -1) return { data: {}, body: raw };

  const data: Record<string, string> = {};
  let key = '';
  for (const line of raw.slice(3, end).split('\n')) {
    if (/^\s+\S/.test(line) && key) {
      data[key] = `${data[key]} ${line.trim()}`.trim();
      continue;
    }
    const idx = line.indexOf(':');
    if (idx === -1) {
      key = '';
      continue;
    }
    key = line.slice(0, idx).trim();
    data[key] = line.slice(idx + 1).trim();
  }
  for (const k of Object.keys(data)) data[k] = unquote(data[k]);

  const body = raw
    .slice(end + 4)
    .replace(/^\n+/, '')
    .replace(/^# [^\n]*\n/, '');
  return { data, body };
};

const parseTags = (value: string | undefined): string[] => {
  if (!value) return [];
  const trimmed = value.trim();
  const list =
    trimmed.startsWith('[') && trimmed.endsWith(']')
      ? trimmed.slice(1, -1).split(',')
      : trimmed.split(',');
  return list.map((tag) => unquote(tag.trim()).toLowerCase()).filter(Boolean);
};

/** GitHub-style heading slug: lowercase, spaces→dashes, drop punctuation. */
const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/[\s_]+/g, '-');

const addHeadingIds = (html: string): string => {
  const used = new Map<string, number>();
  return html.replace(
    /<h([1-6])>([\s\S]*?)<\/h\1>/g,
    (match, level: string, inner: string) => {
      let id = slugify(inner);
      const n = used.get(id) ?? 0;
      used.set(id, n + 1);
      if (n > 0) id = `${id}-${n}`;
      return `<h${level} id="${id}">${inner}</h${level}>`;
    }
  );
};

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

const toPlainText = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTITIES[e] ?? e)
    .replace(/\s+/g, ' ')
    .trim();

const readPost = (file: string): Post => {
  const slug = path.basename(file, '.md');
  const { data, body } = parseFrontmatter(readFileSync(file, 'utf8'));
  const order = data.order !== undefined ? Number(data.order) : 0;
  const raw = marked.parse(body, { async: false }) as string;
  const html = addHeadingIds(raw);
  return {
    slug,
    title: data.title || slug,
    description: data.description || '',
    date: data.date || '',
    order: Number.isNaN(order) ? 0 : order,
    series: data.series || '',
    tags: parseTags(data.tags),
    html,
    text: toPlainText(html),
  };
};

export const getPosts = (): Post[] => {
  if (!statSync(POSTS_DIR, { throwIfNoEntry: false })) return [];
  const files: string[] = [];
  walk(POSTS_DIR, files);
  files.sort();
  return files
    .map(readPost)
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
};

export const getPost = (slug: string): Post | undefined => {
  if (!/^[a-z0-9-]+$/i.test(slug)) return undefined;
  return getPosts().find((p) => p.slug === slug);
};
