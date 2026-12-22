/**
 * What a customer-facing agent's model may read from the fact layer.
 *
 * The agents that write to customers, prospects and leads give their model two
 * read tools, list_blocks and get_facts, and both go through this. A block is
 * readable when:
 *   - its stack is one of the customer-safe stacks below, or
 *   - its slug appears in the agent's own Config or Playbook, so whoever edits
 *     that fact decides which further blocks it grounds on.
 * Anything else is refused, including a slug the block index does not know.
 *
 * CUSTOMER_SAFE_STACKS (comma-separated stack slugs) replaces the default list.
 */

import { noanGetAll } from "../shared/noan.mjs";
import { factsForModel } from "./capabilities.mjs";

export const DEFAULT_CUSTOMER_SAFE_STACKS = [
  "edce9658-product-manual",
  "1-pricing",
  "products-and-services",
  "71d1dc9d-brand",
  "brand-guidelines",
  "533841a4-use-cases",
  "0c73303d-objection-handling",
  "customer-policies",
  "8b80bb31-implementation-kb",
  "00f05d18-experience",
];

export const REFUSED_NOTE = "[not available: this block is internal and cannot be used in customer-facing writing]";

export function safeStacks(env = process.env) {
  const raw = env.CUSTOMER_SAFE_STACKS ? env.CUSTOMER_SAFE_STACKS.split(",") : DEFAULT_CUSTOMER_SAFE_STACKS;
  return new Set(raw.map(s => s.trim().toLowerCase()).filter(Boolean));
}

/** Every string inside `values`, however deeply nested. */
function stringsIn(values) {
  const out = [];
  const walk = (v) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(values);
  return out;
}

/** The known block slugs that appear as whole tokens in `texts`. */
export function namedSlugs(texts, knownSlugs) {
  const hay = stringsIn(texts).join("\n").toLowerCase();
  const named = new Set();
  for (const slug of knownSlugs) {
    let i = hay.indexOf(slug);
    while (i !== -1) {
      const before = i === 0 ? "" : hay[i - 1];
      const after = hay[i + slug.length] || "";
      if (!/[a-z0-9-]/.test(before) && !/[a-z0-9-]/.test(after)) { named.add(slug); break; }
      i = hay.indexOf(slug, i + 1);
    }
  }
  return named;
}

let indexPromise = null;
/** slug -> stack slug, for every block, read once per process. */
function blockIndex(list = noanGetAll) {
  if (!indexPromise) {
    indexPromise = list("/blocks?per_page=100")
      .then(items => new Map(items.map(b => [String(b.slug).toLowerCase(), String(b.stack?.slug || "").toLowerCase()])))
      .catch(e => { indexPromise = null; throw e; });
  }
  return indexPromise;
}

export function resetBlockIndex() { indexPromise = null; }

/**
 * A reader for one run. `grounding` is the agent's brain (Config, Playbook and
 * any other text it was given); every block slug named there stays readable.
 */
export function customerSafeReader(grounding, { env = process.env, list = noanGetAll, facts = factsForModel } = {}) {
  const stacks = safeStacks(env);
  let named = null;
  const allowed = async (slug) => {
    const idx = await blockIndex(list);
    if (!named) named = namedSlugs(grounding, idx.keys());
    const s = String(slug || "").trim().toLowerCase();
    if (!idx.has(s)) return false;
    return named.has(s) || stacks.has(idx.get(s));
  };
  return {
    allowed,
    async listBlocks(title) {
      const q = title ? `?title=${encodeURIComponent(title)}&per_page=100` : `?per_page=100`;
      const items = await list(`/blocks${q}`);
      const out = [];
      for (const b of items) if (await allowed(b.slug)) out.push({ slug: b.slug, title: b.title, stack: b.stack?.slug });
      return out;
    },
    async facts(slug) {
      if (!(await allowed(slug))) return { items: [{ content: REFUSED_NOTE }] };
      return facts(slug);
    },
  };
}
