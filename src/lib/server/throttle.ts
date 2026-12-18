// in-memory guards for the code rotation, so a scripted client can't hammer
// the database or inflate impressions to bury other people's codes. state is
// per process and resets on restart, which is fine for this purpose.

const NEXT_WINDOW_MS = 60_000;
const NEXT_MAX = 30;
const IMPRESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 100_000;

const nextHits = new Map<string, { start: number; count: number }>();
const seen = new Map<string, number>();

// fixed one-minute window per ip hash
export function allowNext(ipHash: string): boolean {
  const now = Date.now();
  const hit = nextHits.get(ipHash);
  if (!hit || now - hit.start >= NEXT_WINDOW_MS) {
    if (nextHits.size >= MAX_ENTRIES) nextHits.clear();
    nextHits.set(ipHash, { start: now, count: 1 });
    return true;
  }
  hit.count++;
  return hit.count <= NEXT_MAX;
}

// true only the first time this ip sees this code within a day
export function firstImpression(ipHash: string, codeId: number): boolean {
  const key = `${ipHash}:${codeId}`;
  const now = Date.now();
  const at = seen.get(key);
  if (at !== undefined && now - at < IMPRESSION_TTL_MS) return false;
  if (seen.size >= MAX_ENTRIES) seen.clear();
  seen.set(key, now);
  return true;
}
