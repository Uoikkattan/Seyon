"use client";

import { useEffect, useState } from "react";
import type { InstagramFeedResult, InstagramMediaItem } from "@/lib/instagram-feed";

const REFRESH_MS = 15 * 60 * 1000;

function InstagramMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function formatDate(timestamp: string | null) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.valueOf()) ? null : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function Media({ post }: { post: InstagramMediaItem }) {
  const mediaUrl = post.carouselChildren[0]?.mediaUrl ?? post.mediaUrl;
  const thumbnailUrl = post.carouselChildren[0]?.thumbnailUrl ?? post.thumbnailUrl;
  if (post.mediaType === "VIDEO") {
    return <video className="h-full w-full object-cover" controls muted playsInline preload="metadata" poster={thumbnailUrl ?? undefined}><source src={mediaUrl} /></video>;
  }
  return <img src={mediaUrl} alt={post.caption?.slice(0, 120) || `Instagram post by @${post.username}`} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]" />;
}

function Skeleton() {
  return <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse bg-beige/45" />)}</div>;
}

export function InstagramFeed({ initial }: { initial: InstagramFeedResult }) {
  const [result, setResult] = useState(initial);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/instagram/feed", { cache: "no-store" });
        const next = (await response.json()) as InstagramFeedResult;
        setResult(next);
      } finally {
        setLoading(false);
      }
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  if (loading && result.posts.length === 0) return <Skeleton />;
  if (result.error) return <div role="status" className="border border-beige bg-ivory-soft px-6 py-12 text-center"><InstagramMark className="mx-auto mb-4 h-7 w-7 text-wine" /><p className="font-serif text-2xl text-charcoal">The studio feed is resting.</p><p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-charcoal-muted">{result.error}</p></div>;
  if (!result.configured) return <div role="status" className="border border-dashed border-beige bg-ivory-soft px-6 py-12 text-center"><InstagramMark className="mx-auto mb-4 h-7 w-7 text-wine" /><p className="font-serif text-2xl text-charcoal">New work, shared as it happens.</p><p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-charcoal-muted">The live Instagram gallery will appear here once the studio account is connected.</p></div>;
  if (result.posts.length === 0) return <div role="status" className="border border-beige bg-ivory-soft px-6 py-12 text-center"><p className="font-serif text-2xl text-charcoal">Nothing new in the studio yet.</p><p className="mt-2 text-sm text-charcoal-muted">Visit Instagram for the latest SEYON updates.</p></div>;

  return <div className="relative"><div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{result.posts.map((post) => { const date = formatDate(post.timestamp); return <a key={post.id} href={post.permalink} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden border border-beige bg-white transition duration-500 hover:-translate-y-1 hover:border-wine/50 hover:shadow-xl hover:shadow-wine/10"><div className="relative aspect-[4/5] overflow-hidden bg-beige/25"><Media post={post} />{post.mediaType === "CAROUSEL_ALBUM" && <span className="absolute right-3 top-3 rounded-full bg-charcoal/75 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory">Carousel</span>}{post.mediaType === "VIDEO" && <span className="absolute left-3 top-3 rounded-full bg-ivory/90 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-wine">Reel</span>}</div><div className="space-y-2 p-3 sm:p-4"><div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.15em] text-charcoal-muted"><span className="inline-flex min-w-0 items-center gap-1.5 truncate"><InstagramMark className="h-3.5 w-3.5 shrink-0 text-wine" />@{post.username}</span>{date && <time dateTime={post.timestamp ?? undefined}>{date}</time>}</div>{post.caption && <p className="line-clamp-2 text-xs leading-relaxed text-charcoal">{post.caption}</p>}<span className="inline-block pt-1 text-[10px] font-medium uppercase tracking-[0.17em] text-wine transition-transform group-hover:translate-x-1">View on Instagram &rarr;</span></div></a>; })}</div></div>;
}
