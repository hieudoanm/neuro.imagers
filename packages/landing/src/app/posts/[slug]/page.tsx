import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { getPost, getPosts } from '@/lib/posts';

interface PostPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  return getPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `/posts/${post.slug}/` },
    openGraph: {
      title: `${post.title} — Neuro Imagers`,
      description: post.description,
      type: 'article',
    },
  };
}

const formatDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const PostPage = async ({ params }: PostPageProps): Promise<JSX.Element> => {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const posts = getPosts();
  const seriesPosts = post.series
    ? posts.filter((p) => p.series === post.series)
    : posts;
  const idx = seriesPosts.findIndex((p) => p.slug === post.slug);
  const previous = idx > 0 ? seriesPosts[idx - 1] : undefined;
  const next =
    idx >= 0 && idx < seriesPosts.length - 1 ? seriesPosts[idx + 1] : undefined;

  return (
    <>
      <div className="border-base-300 border-b">
        <div className="text-base-content/60 mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-8 pb-4 text-sm sm:px-8">
          <Link href="/posts/" className="text-primary hover:underline">
            Posts
          </Link>
          <span aria-hidden="true">/</span>
          <span>{post.title}</span>
          {post.date && (
            <>
              <span aria-hidden="true">·</span>
              <time>{formatDate(post.date)}</time>
            </>
          )}
        </div>
        <header className="mx-auto w-full max-w-6xl px-5 pb-6 sm:px-8">
          <h1 className="text-2xl font-bold">{post.title}</h1>
          {post.description && (
            <p className="text-base-content/60 mt-2 max-w-3xl text-sm">
              {post.description}
            </p>
          )}
          {post.series && (
            <div className="mt-3">
              <Link
                href="/posts/"
                className="border-primary/40 text-primary rounded-md border px-1.5 py-0.5 text-xs hover:underline">
                {post.series} series
              </Link>
            </div>
          )}
          {post.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="border-base-300 text-base-content/60 rounded-md border px-1.5 py-0.5 text-xs">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>
      </div>
      <article className="prose mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <div dangerouslySetInnerHTML={{ __html: post.html }} />
      </article>
      <nav className="border-base-300 mx-auto flex w-full max-w-3xl items-center justify-between gap-4 border-t px-5 py-6 sm:px-8">
        <div className="flex-1">
          {previous && (
            <Link
              href={`/posts/${previous.slug}/`}
              className="border-base-300 group flex items-center gap-2 rounded-lg border px-4 py-2 text-sm">
              <span aria-hidden="true">←</span>
              <span className="flex flex-col">
                <span className="text-base-content/50 text-xs">
                  Previous{post.series ? ` · ${post.series}` : ''}
                </span>
                <span className="font-medium">{previous.title}</span>
              </span>
            </Link>
          )}
        </div>
        <div className="flex-1 text-right">
          {next && (
            <Link
              href={`/posts/${next.slug}/`}
              className="border-base-300 group ml-auto flex items-center justify-end gap-2 rounded-lg border px-4 py-2 text-sm">
              <span className="flex flex-col items-end">
                <span className="text-base-content/50 text-xs">
                  Next{post.series ? ` · ${post.series}` : ''}
                </span>
                <span className="font-medium">{next.title}</span>
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </nav>
    </>
  );
};

export default PostPage;
