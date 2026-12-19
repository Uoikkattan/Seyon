# Instagram feed setup

The home page uses the official Instagram Graph API. It never scrapes Instagram and never sends the access token to the browser.

## Meta setup

1. In Instagram, confirm `@seyon.threadline.designs` is a **Professional / Business** account.
2. Connect it to a Facebook Page owned by the same Meta Business portfolio.
3. In Meta for Developers, create/select an app and add the Instagram Graph API product.
4. Grant the app access to the connected Instagram professional account and create a long-lived user/Page access token with the current Meta permissions required to read professional media. Meta currently names these permissions around `instagram_basic` and `pages_show_list`; verify the exact permission names and review requirements in the app dashboard for the API version in use.
5. Copy the Instagram professional account ID (not the `@handle`) and the long-lived token into the server environment variables below.
6. Configure the variables in the hosting provider, redeploy, and check `/api/instagram/feed` returns JSON with `configured: true`.

Do not commit a token, put it in a `NEXT_PUBLIC_` variable, or paste it into client code. Rotate it in Meta if it is exposed. Token expiry/permission failures are returned as a truthful error state rather than replaced with sample media.

## Environment variables

```dotenv
INSTAGRAM_GRAPH_USER_ID=<Instagram professional account ID>
INSTAGRAM_GRAPH_ACCESS_TOKEN=<long-lived server-only access token>
INSTAGRAM_GRAPH_API_VERSION=v24.0
```

The API version is configurable because Meta retires Graph API versions. Update it to the supported version in the Meta app dashboard when required.

## Refresh and failure behavior

- The server fetches the paginated `/media` endpoint, normalises supported images, videos/reels, and carousel children, de-duplicates by post ID, and sorts newest first.
- The server result is cached using Next.js cache components for a short period; the browser also refreshes the same-origin route every 15 minutes without exposing credentials.
- Deleted, inaccessible, malformed, or private media are skipped by the API response. Token and API errors render the feed error state and leave the rest of the home page intact.
- No database migration is required: the feed is a read-through cache of Instagram's official media endpoint.
