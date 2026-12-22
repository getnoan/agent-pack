/**
 * The `sources` an asset write carries (POST /assets, POST /assets/{id}/versions): the facts
 * and pages behind its text, each over a passage or the whole asset. The asset page highlights
 * them, every later version carries them over to its own text, and a read says of each fact
 * source whether the fact has changed since (`factChanged`).
 *
 * The spec does not list `sources` on either route; the live API accepts and validates them
 * (checked 2026-12-16). Limits it enforces: at most 100, `note` 500 characters, a page's
 * `title` 300, `start` and `end` together or neither, `start` before `end`, and the range
 * inside the text. A source NOAN refuses refuses the whole write, so everything here is
 * checked against the exact text being sent.
 */
import { sourceUrl } from "../shared/fact-sources.mjs";

export const ASSET_SOURCES_MAX = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cut = (s, n) => { const t = String(s ?? "").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/** Where `passage` sits in `text` ({start, end}), or null. Exact match, first occurrence. */
export function rangeOf(text, passage) {
  const p = String(passage ?? "");
  if (!p.trim()) return null;
  const i = String(text ?? "").indexOf(p);
  return i < 0 ? null : { start: i, end: i + p.length };
}

/** A fact source; with `passage`, over that passage of `text`, else over the whole asset. */
export function factSource(factId, { text, passage, note } = {}) {
  if (!UUID.test(String(factId || ""))) return null;
  const range = passage ? rangeOf(text, passage) : null;
  if (passage && !range) return null;
  return { factId, ...(range || {}), ...(note ? { note: cut(note, 500) } : {}) };
}

/** A page source, the same way. A URL a reader could not open, or one carrying credentials, is no source. */
export function linkSource(url, { title, text, passage, note } = {}) {
  const u = sourceUrl(url);
  if (!u) return null;
  const range = passage ? rangeOf(text, passage) : null;
  if (passage && !range) return null;
  return { url: u, ...(title ? { title: cut(title, 300) } : {}), ...(range || {}), ...(note ? { note: cut(note, 500) } : {}) };
}

/** The list a write sends: nulls dropped, repeats dropped, ranges checked against `text`, at most 100. */
export function assetSources(list, text) {
  const len = String(text ?? "").length;
  const out = [], seen = new Set();
  for (const s of list || []) {
    if (!s || (!s.factId === !s.url)) continue;
    const ranged = Number.isInteger(s.start) && Number.isInteger(s.end);
    if (ranged && !(s.start >= 0 && s.start < s.end && s.end <= len)) continue;
    const key = `${s.factId || s.url}|${ranged ? `${s.start}-${s.end}` : "all"}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { start, end, ...rest } = s;
    out.push(ranged ? { ...rest, start, end } : rest);
    if (out.length === ASSET_SOURCES_MAX) break;
  }
  return out;
}

/** An asset write body with its sources, the key left out when there are none. */
export function withSources(body, list) {
  const sources = assetSources(list, body?.text);
  return sources.length ? { ...body, sources } : body;
}
