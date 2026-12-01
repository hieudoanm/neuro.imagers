import type { Metadata } from 'next';
import Link from 'next/link';
import type { JSX } from 'react';
import { getPosts } from '@/lib/posts';

export const metadata: Metadata = {
  title: 'Posts',
  description:
    'Neuroimaging data-science projects written as executable Mars notebooks — EEG, MEG, fMRI, and fNIRS analysis in pure Rust.',
  alternates: { canonical: '/posts/' },
};

const formatDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const SERIES_ORDER = ['EEG', 'ERP', 'MEG', 'fMRI', 'fNIRS', 'MRI'];

const PostsPage = (): JSX.Element => {
  const posts = getPosts();
  const groups = new Map<string, typeof posts>();
  for (const post of posts) {
    const key = post.series || 'Other';
    const list = groups.get(key) ?? [];
    list.push(post);
    groups.set(key, list);
  }
  const orderedKeys = [
    ...SERIES_ORDER.filter((s) => groups.has(s)),
    ...[...groups.keys()].filter((k) => !SERIES_ORDER.includes(k)),
  ];
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-16">
      <header className="mb-10">
        <p className="text-primary text-sm font-semibold tracking-wider uppercase">
          Posts
        </p>
        <h1 className="mt-2 text-3xl font-bold">Neuroimaging projects</h1>
        <p className="text-base-content/60 mt-3">
          Data-science and machine-learning projects on real and simulated brain
          data — each post is an executable{' '}
          <Link href="/docs/" className="text-primary hover:underline">
            Mars
          </Link>{' '}
          notebook, runnable top-to-bottom in pure Rust.
        </p>
      </header>
      {orderedKeys.map((series) => (
        <section key={series} className="mb-10">
          <h2 className="text-base-content/80 border-base-300 mb-1 border-b pb-2 text-sm font-semibold tracking-wider uppercase">
            {series}
            <span className="text-base-content/40 ml-2 font-normal">
              {groups.get(series)?.length}
            </span>
          </h2>
          <ul className="divide-base-300 divide-y">
            {groups.get(series)?.map((post) => (
              <li key={post.slug}>
                <Link
                  href={`/posts/${post.slug}/`}
                  className="group hover:bg-base-200/50 -mx-3 flex flex-col gap-1 rounded-xl px-3 py-5 transition-colors">
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    <span className="group-hover:text-primary text-lg font-bold">
                      {post.title}
                    </span>
                    {post.date && (
                      <time className="text-base-content/60 text-sm">
                        {formatDate(post.date)}
                      </time>
                    )}
                  </span>
                  {post.description && (
                    <span className="text-base-content/60 text-sm">
                      {post.description}
                    </span>
                  )}
                  {post.tags.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-2">
                      <span className="border-primary/40 text-primary rounded-md border px-1.5 py-0.5 text-xs">
                        mars notebook
                      </span>
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="border-base-300 text-base-content/60 rounded-md border px-1.5 py-0.5 text-xs">
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
};

export default PostsPage;
