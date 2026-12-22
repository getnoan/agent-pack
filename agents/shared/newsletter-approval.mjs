/**
 * Approving an issue without a hand-applied tag.
 *
 * Pure on purpose: everything here is a decision about whether hundreds of
 * people get an email, so it is all testable without a live fact, a live board
 * or a live inbox. The worker does the reads; this file does the judging.
 *
 * No model reads an approval. A commander types a word, code matches it
 * literally, and the bindings are arithmetic. An approval path that
 * needed a model to decide what someone meant would be a worse gate than the
 * tag it replaces.
 */
import { agentName } from "./required-env.mjs";
import { commentText } from "./task-comments.mjs";

/** Anchored at the START of the body, never merely contained in it.
 *  "I would approve this if the CTA were shorter" must not send to 290 people,
 *  which is the whole reason the approvals path upstream anchors the same way. */
const escapeRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, m => "\\" + m);
const LEAD = () => "^\\s*(?:@?" + escapeRx(agentName()) + "[,:\\s]+)?";
const APPROVE_RX = () => new RegExp(LEAD() + "(approve[ds]?|send(?:\\s+it)?|go\\s+ahead)\\b", "i");
// The apostrophe class takes the curly one too: macOS and iOS type "Don’t" by
// default, and a "Don’t send" that matched nothing would drop a commander's no.
const DECLINE_RX = () => new RegExp(LEAD() + "(no|hold|stop|wait|not\\s+yet|don['’]?t|do\\s+not)\\b", "i");

/**
 * "Don't <do something>" addressed to the drafter is steering, not a verdict,
 * so "@<agent> dont offer to book a demo" does not lock out a later "send".
 *
 * Deliberately the ONLY carve-out, and a narrow one. Every other opener
 * (no / hold / stop / wait / not yet) stays a decline however it continues,
 * because reading a real no as chatter is the direction that sends mail. It is
 * steering only when the word after don't is not one that stops a send ("don't
 * send", "don't do it", "don't let it go", "don't yet") AND the comment says
 * nothing about sending anywhere ("don't change anything, and don't send").
 */
const HOLD_NEXT = "send|sending|ship|publish|release|launch|deliver|mail|email|schedule|post|push|go|proceed|approve|do|let|yet|it|this|that|now|today|until|till|for|you|we|just|please";
const STEER_RX = () => new RegExp(LEAD() + "(?:don['’]?t|do\\s+not)\\s+(?!(?:" + HOLD_NEXT + ")\\b)[a-z]", "i");
const SEND_MENTION_RX = /\b(?:send|sending|sent|ship|shipping|publish|publishing|release|launch|deliver|approved?|go(?:es|ing)?\s+(?:out|live|ahead))\b/i;
const isSteering = t => STEER_RX().test(t) && !SEND_MENTION_RX.test(t);

/**
 * "approve" | "decline" | null.
 *
 * Decline is matched FIRST: "no, don't send" opens with a decline word and
 * also contains "send", and reading that as approval is the one misreading
 * that cannot be taken back. Steering (isSteering above) is null: neither a
 * yes nor a no, ignored like any other discussion.
 */
export function parseApproval(text) {
  const t = String(text || "");
  if (!t.trim()) return null;
  if (isSteering(t)) return null;
  if (DECLINE_RX().test(t)) return "decline";
  if (APPROVE_RX().test(t)) return "approve";
  return null;
}

/**
 * Only an address on COMMANDERS, on either surface, and never the agent
 * itself. `commanders` is the caller's already-resolved set, so an unset
 * COMMANDERS means an empty set means nobody approves - the standing rule,
 * failing closed.
 */
export function isApprover(email, commanders) {
  const e = String(email || "").trim().toLowerCase();
  return Boolean(e && commanders && commanders.has(e));
}

/**
 * What an approval was given FOR, checked again at send time.
 *
 * The version and the tag are equality. The count is a tolerance, because the
 * audience is computed from a live sweep at send time rather than named by a
 * person: this is the only send in the fleet whose recipient list can grow
 * between the yes and the send, so it is the only approval that needs this.
 *
 * Growth only. A list that SHRANK is not a reason to re-ask: nobody receives
 * mail they were not approved for.
 */
export function approvalBindingsOk(approval, { version, tag, recipients, driftPct = 10 } = {}) {
  if (!approval) return { ok: false, reason: "no approval on record" };
  if (approval.declined) return { ok: false, reason: `declined by ${approval.by || "a commander"}; a new test clears it` };
  if (approval.version !== version) {
    return { ok: false, reason: `approved version ${String(approval.version || "?").slice(0, 8)}, ${String(version || "?").slice(0, 8)} is live; test it again` };
  }
  // A test taken before approval binding shipped recorded no tag or count, so
  // there is nothing to check the approval against. Refuse in the same words
  // liveGate uses for its own version-tracking gap rather than comparing
  // against a missing value and telling a commander they approved "null".
  if (approval.tag == null) return { ok: false, reason: "the test this approval refers to predates approval binding; test it again" };
  if (String(approval.tag).toLowerCase() !== String(tag || "").toLowerCase()) {
    return { ok: false, reason: `approved for "${approval.tag}", this send is to "${tag}"` };
  }
  const was = Number(approval.count);
  if (Number.isFinite(was) && was > 0 && Number.isFinite(recipients)) {
    const growth = ((recipients - was) / was) * 100;
    if (growth > driftPct) {
      return { ok: false, reason: `the audience grew from ${was} to ${recipients} (${growth.toFixed(0)}%, over the ${driftPct}% allowed) since it was approved; test and approve it again` };
    }
  }
  return { ok: true };
}

// The webhook stores when it received the event, which lands a little after
// NOAN sets publishedAt.
const PUBLISH_MATCH_BEFORE_MS = 60_000;
const PUBLISH_MATCH_AFTER_MS = 15 * 60_000;
// A scheduled version goes live within about a minute of its time.
const SCHEDULED_PUBLISH_LATE_MS = 15 * 60_000;

/**
 * A commander publishing the proofed version in the NOAN app is a yes. The
 * asset doesn't say who published it, so that comes from the webhook's
 * asset.published records ({ verb, identityId, actorKind, at }). Only
 * actorKind "app" counts: API keys, the in-app assistant and connected apps
 * never approve.
 *
 * With `anyone`, there are no webhook records and any publish is a yes, as
 * long as the proof found that the agent's own key can't publish.
 */
export function verdictFromPublish(asset, tested, { events = [], emailOf = () => "", commanders, anyone = false } = {}) {
  const live = asset?.publishedVersion;
  if (!live?.id) return null;
  const no = reason => ({ verdict: null, reason });
  if (live.id !== asset?.activeVersion?.id) return no("the issue was edited after it was published; publish the latest version");
  if (!tested?.version || tested.version !== live.id) return no("the published version has not been proofed yet");
  const publishedAt = Date.parse(live.publishedAt);
  const proofedAt = Date.parse(tested.at);
  if (!Number.isFinite(publishedAt) || !Number.isFinite(proofedAt)) return no("the publish time or the proof time cannot be read");
  if (publishedAt < proofedAt) return no("it was published before this proof was sent; unpublish it and publish it again to approve this proof");
  const setFor = Date.parse(tested.publishSetFor);
  if (Number.isFinite(setFor) && publishedAt >= setFor && publishedAt <= setFor + SCHEDULED_PUBLISH_LATE_MS) {
    return no("it was already scheduled to publish when this proof was sent; unpublish it and publish it again to approve this proof");
  }
  if (anyone) {
    if (tested.keyCanPublish === "yes") return no("the agent's NOAN key can publish assets, so this publish may be the agent's own; turn Publish assets off on the key and send a new test");
    if (tested.keyCanPublish !== "no") return no("the proof could not check that the agent's NOAN key cannot publish; send a new test while the issue is an unpublished draft with no slug");
    return { verdict: "approve", by: "a publish in NOAN", at: live.publishedAt, via: "publish" };
  }
  const event = (events || [])
    .filter(e => e?.verb === "asset.published")
    .filter(e => {
      const at = Date.parse(e?.at);
      return at >= publishedAt - PUBLISH_MATCH_BEFORE_MS && at <= publishedAt + PUBLISH_MATCH_AFTER_MS;
    })
    .at(-1);
  if (!event) return no("there is no record of who published it");
  if (event.actorKind !== "app") return no(`it was published by ${event.actorKind || "an unknown actor"}, not by a person in the NOAN app`);
  const email = String(emailOf(event.identityId) || "").trim().toLowerCase();
  if (!isApprover(email, commanders)) return no(`it was published by ${email || "someone"}, who is not a commander`);
  return { verdict: "approve", by: email, at: live.publishedAt, via: "publish" };
}

/** The earliest of several verdicts: the first yes or no wins, whichever road it came by. */
export function firstVerdict(...verdicts) {
  return verdicts
    .filter(v => v?.verdict && Number.isFinite(Date.parse(v.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] || null;
}

/**
 * The first usable verdict in a task's comments, oldest first.
 *
 * FIRST, not last: the rule is that the first approval wins and later ones are
 * logged. A decline after an approval does not un-send an email that already
 * went, so pretending the last word rules would be a lie about what happened.
 * Comments that are neither are ignored entirely, which is what makes it safe
 * to discuss an issue on its own task.
 *
 * `since` is when the proof being judged was test-sent (state.tested[id].at),
 * and a comment older than that is not a verdict on it: the copy it answered no
 * longer exists, or had not been sent yet, and an edit needs a fresh yes. Passed,
 * it fails closed: a comment whose time cannot be read is skipped, and an
 * unreadable `since` admits nothing.
 */
export function verdictFromComments(comments, commanders, { since } = {}) {
  const floor = since === undefined ? null : Date.parse(since);
  if (since !== undefined && !Number.isFinite(floor)) return null;
  for (const c of comments || []) {
    // NOT a human. normalizeComments marks an agent-authored comment
    // `kind: "self"` (its creator.id is one of the agent's identity ids).
    // Never pass a raw API comment here: it carries nothing that marks it as
    // the agent's own, so `kind` is the entire guard.
    if (c?.kind === "self" || c?.fromAgent) continue;
    const email = c?.creator?.email || c?.email;
    if (!isApprover(email, commanders)) continue;
    // `at` on a normalized comment, `createdAt` on a raw one.
    const at = c?.at || c?.createdAt || null;
    if (floor !== null && !(Date.parse(at) >= floor)) continue;
    const verdict = parseApproval(commentText(c));
    if (verdict) return { verdict, by: String(email).toLowerCase(), at, commentId: c?.id || null };
  }
  return null;
}
