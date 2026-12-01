import type { Handle } from "@sveltejs/kit";
import { startCleanupLoop } from "$lib/server/cleanup";
import { bootstrapSchema } from "$lib/server/db/bootstrap";
import { startStatusRefresh } from "$lib/server/status";

let ready: Promise<void> | null = null;

const CACHEABLE = /^\/(about|referral-codes|compare|speeds)/;

// the old blog was removed; point its backlinks at the closest live page
const BLOG_REDIRECTS: Record<string, string> = {
  "cape-phone-plan-comparison": "/compare",
  "cape-vs-traditional-carriers": "/compare",
  "is-cape-worth-it": "/compare",
};

function blogRedirect(pathname: string): string | null {
  const m = pathname.match(/^\/blog(?:\/([^/]+))?\/?$/);
  if (!m) return null;
  return (m[1] && BLOG_REDIRECTS[m[1]]) || "/about";
}

async function boot(): Promise<void> {
  await bootstrapSchema();
  startCleanupLoop();
  startStatusRefresh();
}

export const handle: Handle = async ({ event, resolve }) => {
  // answered before boot so these never wait on the database
  const moved = blogRedirect(event.url.pathname);
  if (moved) {
    return new Response(null, {
      status: 301,
      headers: { location: moved, "cache-control": "public, max-age=86400" },
    });
  }

  if (!ready) {
    ready = boot().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;

  const response = await resolve(event);

  response.headers.set(
    "strict-transport-security",
    "max-age=31536000; includeSubDomains",
  );

  if (event.request.method === "GET" && CACHEABLE.test(event.url.pathname)) {
    response.headers.set(
      "cache-control",
      "public, max-age=60, stale-while-revalidate=3600",
    );
  }

  return response;
};
