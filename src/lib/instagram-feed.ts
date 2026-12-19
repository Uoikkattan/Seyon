import "server-only";

import { cacheLife, cacheTag } from "next/cache";

export type InstagramMediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";

export interface InstagramMediaItem {
  id: string;
  mediaType: InstagramMediaType;
  mediaUrl: string;
  thumbnailUrl: string | null;
  permalink: string;
  caption: string | null;
  timestamp: string | null;
  username: string;
  carouselChildren: Array<{
    id: string;
    mediaType: "IMAGE" | "VIDEO";
    mediaUrl: string;
    thumbnailUrl: string | null;
  }>;
}

export type InstagramFeedResult =
  | { configured: false; posts: []; error: null }
  | { configured: true; posts: InstagramMediaItem[]; error: null }
  | { configured: boolean; posts: InstagramMediaItem[]; error: string };

type GraphChild = {
  id?: unknown;
  media_type?: unknown;
  media_url?: unknown;
  thumbnail_url?: unknown;
};

type GraphMedia = {
  id?: unknown;
  media_type?: unknown;
  media_url?: unknown;
  thumbnail_url?: unknown;
  permalink?: unknown;
  caption?: unknown;
  timestamp?: unknown;
  username?: unknown;
  children?: { data?: GraphChild[] };
};

type GraphError = { message?: string; code?: number; error_subcode?: number };

const GRAPH_FIELDS = [
  "id",
  "media_type",
  "media_url",
  "thumbnail_url",
  "permalink",
  "caption",
  "timestamp",
  "username",
  "children{ id,media_type,media_url,thumbnail_url }",
].join(",");

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const mediaType = (value: unknown): InstagramMediaType | null =>
  value === "IMAGE" || value === "VIDEO" || value === "CAROUSEL_ALBUM" ? value : null;

function normaliseMedia(value: GraphMedia): InstagramMediaItem | null {
  const type = mediaType(value.media_type);
  if (typeof value.id !== "string" || !type || !isHttpUrl(value.permalink)) return null;
  const mediaUrl = value.media_url;
  const thumbnailUrl = isHttpUrl(value.thumbnail_url) ? value.thumbnail_url : null;
  if (!isHttpUrl(mediaUrl) && !thumbnailUrl) return null;

  const carouselChildren = (value.children?.data ?? []).flatMap((child) => {
    const childType: "IMAGE" | "VIDEO" | null = child.media_type === "IMAGE" || child.media_type === "VIDEO" ? child.media_type : null;
    const childUrl = isHttpUrl(child.media_url) ? child.media_url : null;
    const childThumb = isHttpUrl(child.thumbnail_url) ? child.thumbnail_url : null;
    return typeof child.id === "string" && childType && (childUrl || childThumb)
      ? [{ id: child.id, mediaType: childType, mediaUrl: childUrl ?? childThumb!, thumbnailUrl: childThumb }]
      : [];
  });

  return {
    id: value.id,
    mediaType: type,
    mediaUrl: isHttpUrl(mediaUrl) ? mediaUrl : thumbnailUrl!,
    thumbnailUrl,
    permalink: value.permalink,
    caption: typeof value.caption === "string" ? value.caption : null,
    timestamp: typeof value.timestamp === "string" ? value.timestamp : null,
    username: typeof value.username === "string" ? value.username : "seyon.threadline.designs",
    carouselChildren,
  };
}

async function fetchInstagramMedia(): Promise<InstagramFeedResult> {
  const accessToken = process.env.INSTAGRAM_GRAPH_ACCESS_TOKEN?.trim();
  const instagramUserId = process.env.INSTAGRAM_GRAPH_USER_ID?.trim();
  if (!accessToken || !instagramUserId) return { configured: false, posts: [], error: null };

  const version = process.env.INSTAGRAM_GRAPH_API_VERSION?.trim() || "v24.0";
  const posts: InstagramMediaItem[] = [];
  let nextUrl: string | null = `https://graph.facebook.com/${version}/${encodeURIComponent(instagramUserId)}/media?fields=${encodeURIComponent(GRAPH_FIELDS)}&limit=100&access_token=${encodeURIComponent(accessToken)}`;

  try {
    // The Graph API paginates media. Keep following its cursors so the cached feed
    // contains all available posts while preventing a malformed response loop.
    for (let page = 0; nextUrl && page < 50; page += 1) {
      const response = await fetch(nextUrl, { headers: { Accept: "application/json" } });
      const payload = (await response.json()) as { data?: GraphMedia[]; paging?: { next?: string }; error?: GraphError };
      if (!response.ok || payload.error) {
        const message = payload.error?.code === 190
          ? "The Instagram connection has expired. Please renew the server access token in Meta.": payload.error?.message || `Instagram Graph API returned ${response.status}.`;
        return { configured: true, posts: [], error: message };
      }
      for (const item of payload.data ?? []) {
        const post = normaliseMedia(item);
        if (post && !posts.some((existing) => existing.id === post.id)) posts.push(post);
      }
      nextUrl = typeof payload.paging?.next === "string" ? payload.paging.next : null;
    }
    posts.sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));
    return { configured: true, posts, error: null };
  } catch {
    return { configured: true, posts: [], error: "Instagram is temporarily unavailable. Please try again shortly." };
  }
}

export async function getInstagramFeed(): Promise<InstagramFeedResult> {
  "use cache";
  cacheTag("instagram-feed");
  cacheLife("minutes");
  return fetchInstagramMedia();
}
