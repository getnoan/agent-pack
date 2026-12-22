/**
 * Comments on a block's fact. A reviewer turns one into a fact change with "Propose a change" in
 * NOAN, and a change that cites a comment always waits for approval, whatever key writes it.
 * Agents get at most 20 comments per fact version, can't write private ones, and theirs expire
 * after 90 days or three versions.
 */
import { noanGet, noanPost } from "../shared/noan.mjs";

export async function listBlockComments(blockSlug, { factId } = {}) {
  const qs = factId ? `?fact_id=${encodeURIComponent(factId)}` : "";
  const res = await noanGet(`/blocks/${encodeURIComponent(blockSlug)}/comments${qs}`);
  return Array.isArray(res?.items) ? res.items : [];
}

export async function commentOnBlock(blockSlug, { content, factId } = {}) {
  const res = await noanPost(`/blocks/${encodeURIComponent(blockSlug)}/comments`, {
    content,
    ...(factId ? { factId } : {}),
  });
  return res?.comment || res;
}

export function commentState(c) {
  if (!c) return "gone";
  if (c.promotion === "approved") return "approved";
  if (c.promotion === "proposed") return "proposed";
  if (c.outdated) return "outdated";
  if (c.expired) return "expired";
  return "open";
}

// A mention tells the person in their activity feed.
export async function mentionsFor(identityIds) {
  if (!identityIds?.length) return [];
  const res = await noanGet("/members?per_page=100");
  const members = res?.items || [];
  return identityIds
    .map(id => members.find(m => m.id === id))
    .filter(m => m?.name)
    .map(m => `[@${m.name}](mention:${m.id})`);
}
