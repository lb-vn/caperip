import { error, json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { issueImpressionToken } from "$lib/server/impression";
import { ipHashFor } from "$lib/server/ip";
import { bumpImpression, pickCode } from "$lib/server/rotation";
import { allowNext, firstImpression } from "$lib/server/throttle";

export const GET: RequestHandler = async (event) => {
  const { url, cookies } = event;
  const ipHash = ipHashFor(event);
  if (!allowNext(ipHash)) throw error(429, "slow down");

  const excludeRaw = url.searchParams.get("exclude");
  const exclude = excludeRaw ? Number(excludeRaw) : undefined;
  const validExclude = Number.isFinite(exclude) ? exclude : undefined;

  const code = await pickCode(validExclude);
  if (!code) return json({ code: null }, { status: 200 });

  if (firstImpression(ipHash, code.id)) await bumpImpression(code.id);
  const token = issueImpressionToken(code.id);
  cookies.set("imp_token", token, {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    maxAge: 60 * 30,
  });

  return json({ code: { id: code.id, value: code.code } });
};
