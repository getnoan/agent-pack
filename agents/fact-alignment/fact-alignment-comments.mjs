/**
 * Fact alignment's findings as comments on the blocks they are about, so a reviewer acts on each
 * one from the block with "Propose a change" instead of copying it out of the report.
 *
 * Only findings about a fact that exists get a comment: contradictions, overlaps, and candidates
 * that swap a span of a current fact. Gaps, new-block candidates and website findings stay in the
 * report alone.
 */
import { listBlockComments, commentOnBlock, commentState } from "./block-comments.mjs";

// Approved, outdated, expired and removed comments need nothing more from anyone.
const FOLLOWED = new Set(["open", "proposed"]);
const LEDGER_DAYS = 90;

const quoteBlock = text => String(text || "").split("\n").map(l => `> ${l}`).join("\n");
const normalize = text => String(text || "").replace(/^\s*>\s?/gm, "").replace(/\s+/g, " ").trim().toLowerCase();

function swap(oldExcerpt, newExcerpt) {
  return `Proposed change, replace:\n${quoteBlock(oldExcerpt)}\n\nwith:\n${quoteBlock(newExcerpt)}`;
}

/** One comment per finding and block, with the quote that tells a repeat from a new one. */
export function planFindingComments({ manifest, result, factIdOf, windowLabel, mentions = [] }) {
  const entries = new Map((manifest?.entries || []).map(e => [`${e.kind}:${e.index}`, e]));
  const source = id => `From the fact alignment report of ${windowLabel} (item ${id}).`;
  const footer = mentions.length ? `\n\nFor ${mentions.join(" ")}` : "";
  const decision = entry => (!entry.applicable && entry.mode && entry.blockedReason ? `\n\nNeeds a decision: ${entry.blockedReason.replace(/[.?!]+$/, "")}.` : "");
  const plan = [];
  const add = (entry, blockSlug, quote, body) => {
    const factId = factIdOf(blockSlug);
    if (!entry || !blockSlug || !factId || !quote) return;
    plan.push({ findingId: entry.id, blockSlug, factId, quote, content: `${source(entry.id)} ${body}${decision(entry)}${footer}` });
  };

  (result.contradictions || []).forEach((c, i) => {
    const entry = entries.get(`contradiction:${i}`);
    if (c.resolution === "edit" && c.targetBlockSlug && c.oldExcerpt && c.newExcerpt) {
      const otherIsB = c.targetBlockSlug !== c.blockBSlug;
      const other = otherIsB ? { title: c.blockBTitle, quote: c.blockBQuote } : { title: c.blockATitle, quote: c.blockAQuote };
      add(entry, c.targetBlockSlug, c.oldExcerpt, `This fact disagrees with **${other.title}**, which says:\n${quoteBlock(other.quote)}\n\n${swap(c.oldExcerpt, c.newExcerpt)}`);
      return;
    }
    // Nobody can tell from the text which side is right, so both blocks carry the question.
    const question = c.decisionNeeded || "which side is right?";
    const disagree = (ownQuote, otherTitle, otherQuote) => `This fact says:\n${quoteBlock(ownQuote)}\n\n**${otherTitle}** says:\n${quoteBlock(otherQuote)}\n\nThe audit could not tell which is right: ${question}`;
    add(entry, c.blockASlug, c.blockAQuote, disagree(c.blockAQuote, c.blockBTitle, c.blockBQuote));
    add(entry, c.blockBSlug, c.blockBQuote, disagree(c.blockBQuote, c.blockATitle, c.blockAQuote));
  });

  (result.overlaps || []).forEach((o, i) => {
    if (!o.oldExcerpt || !o.newExcerpt) return;
    const other = o.targetBlockSlug === o.blockASlug ? o.blockBTitle : o.blockATitle;
    add(entries.get(`overlap:${i}`), o.targetBlockSlug, o.oldExcerpt, `**${other}** states the same thing: ${o.whatsDuplicated}\n\n${swap(o.oldExcerpt, o.newExcerpt)}`);
  });

  (Array.isArray(result.candidates) ? result.candidates.filter(c => c.isGenuineFact !== false) : []).forEach((c, i) => {
    if (!c.targetBlockSlug || !c.oldExcerpt || !c.newExcerpt) return;
    const from = c.source === "task" ? `a fact capture, "${c.sourceLabel}"` : `a note, "${c.sourceLabel}"`;
    add(entries.get(`candidate:${i}`), c.targetBlockSlug, c.oldExcerpt, `Raised in ${from}.\n\n${swap(c.oldExcerpt, c.newExcerpt)}`);
  });

  return plan;
}

// A comment acted on or overtaken by a newer fact doesn't count as a repeat.
export function isRepeat(planned, existing, selfId) {
  const quote = normalize(planned.quote);
  return existing.some(c =>
    (selfId ? c.creator?.id === selfId : c.byAgent)
    && FOLLOWED.has(commentState(c))
    && normalize(c.content).includes(quote));
}

// A failed post is recorded and the run goes on, since the report still carries every finding.
export async function postFindingComments(plan, { selfId, dryRun = false, log = () => {} } = {}) {
  const posted = [], skipped = [], failed = [];
  const bySlug = new Map();
  for (const p of plan) bySlug.set(p.blockSlug, [...(bySlug.get(p.blockSlug) || []), p]);
  for (const [slug, items] of bySlug) {
    let existing;
    try { existing = await listBlockComments(slug); }
    catch (e) { items.forEach(p => failed.push({ ...p, error: e.message })); log(`  warn: could not read comments on ${slug}: ${e.message}`); continue; }
    for (const p of items) {
      if (isRepeat(p, existing, selfId)) { skipped.push(p); continue; }
      if (dryRun) { posted.push({ ...p, commentId: null }); continue; }
      try {
        const c = await commentOnBlock(slug, { content: p.content, factId: p.factId });
        posted.push({ ...p, commentId: c?.id || null });
        existing.push(c || { content: p.content, creator: { id: selfId }, byAgent: true });
      } catch (e) {
        failed.push({ ...p, error: e.message });
        log(`  warn: could not comment ${p.findingId} on ${slug}: ${e.message}`);
      }
    }
  }
  return { posted, skipped, failed };
}

export async function readCommentOutcomes(ledger, { now = new Date(), log = () => {} } = {}) {
  const counts = { approved: 0, proposed: 0, outdated: 0, expired: 0, gone: 0, open: 0 };
  const keep = [];
  const cache = new Map();
  const cutoff = now.getTime() - LEDGER_DAYS * 86_400_000;
  for (const row of ledger || []) {
    if (!row?.commentId || !row.blockSlug || !(Date.parse(row.postedAt || "") >= cutoff)) continue;
    const key = `${row.blockSlug} ${row.factId || ""}`;
    if (!cache.has(key)) {
      cache.set(key, await listBlockComments(row.blockSlug, { factId: row.factId }).catch(e => {
        log(`  warn: could not read comments on ${row.blockSlug}: ${e.message}`);
        return null;
      }));
    }
    const comments = cache.get(key);
    if (!comments) { keep.push(row); continue; }
    const state = commentState(comments.find(c => c.id === row.commentId));
    counts[state]++;
    if (FOLLOWED.has(state)) keep.push(row);
  }
  return { counts, keep };
}

export function ledgerRows(posted, postedAt) {
  return posted.filter(p => p.commentId).map(p => ({ commentId: p.commentId, findingId: p.findingId, blockSlug: p.blockSlug, factId: p.factId, postedAt }));
}

export function renderBlockComments({ posted = [], skipped = [], failed = [], outcomes = null, dryRun = false }) {
  const c = outcomes?.counts;
  const earlier = c && Object.values(c).some(Boolean)
    ? `Comments from earlier reports: ${c.approved} approved, ${c.proposed} with a change waiting for approval, ${c.open} still open, ${c.outdated} overtaken by a newer fact, ${c.expired + c.gone} expired or removed.`
    : "";
  if (!posted.length && !skipped.length && !failed.length && !earlier) return [];
  const line = p => `- \`${p.findingId}\` on \`${p.blockSlug}\``;
  const parts = ["", "## Block Comments"];
  parts.push(`Each finding about a current fact is also a comment on its block, where "Propose a change" in NOAN turns it into an edit for approval.`);
  if (posted.length) parts.push("", `${dryRun ? "Would comment" : "Commented"} on ${posted.length}:`, ...posted.map(line));
  if (skipped.length) parts.push("", `Already open on the block from an earlier report, not repeated (${skipped.length}):`, ...skipped.map(line));
  if (failed.length) parts.push("", `Could not comment (${failed.length}), so these are in this report only:`, ...failed.map(p => `${line(p)}: ${p.error}`));
  if (earlier) parts.push("", earlier);
  return parts;
}

export function blockCommentsSummary({ posted = [], skipped = [], failed = [], dryRun = false }) {
  if (!posted.length && !skipped.length && !failed.length) return null;
  const bits = [`${posted.length} finding comment(s) ${dryRun ? "would be posted" : "posted"} on their blocks`];
  if (skipped.length) bits.push(`${skipped.length} already open from an earlier report`);
  if (failed.length) bits.push(`${failed.length} failed`);
  return `${bits.join(", ")}. See Block Comments.`;
}
