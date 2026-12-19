import { getInstagramFeed } from "@/lib/instagram-feed";

export async function GET() {
  const result = await getInstagramFeed();
  return Response.json(result, {
    headers: { "Cache-Control": "private, max-age=900" },
    status: result.error ? 502 : 200,
  });
}
