import type { MetadataRoute } from 'next';
import { getDocPages } from '@/lib/docs';
import { getPosts } from '@/lib/posts';

export const dynamic = 'force-static';

const SITE_URL = 'https://hieudoanm.github.io/neuro.imagers/';

const sitemap = (): MetadataRoute.Sitemap => {
  const docs = getDocPages().map((p) => ({
    url: p.slug ? `${SITE_URL}docs/${p.slug}/` : `${SITE_URL}docs/`,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));
  const posts = getPosts().map((p) => ({
    url: `${SITE_URL}posts/${p.slug}/`,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));
  return [
    { url: `${SITE_URL}`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}docs/`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}posts/`, changeFrequency: 'weekly', priority: 0.8 },
    ...docs.filter((d) => d.url !== `${SITE_URL}docs/`),
    ...posts,
  ];
};

export default sitemap;
