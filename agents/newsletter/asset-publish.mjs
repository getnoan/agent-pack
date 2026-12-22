export const publishing = () => process.env.ASSET_PUBLISH === "1";

// NOAN refuses the whole write when a publish carries a slug outside this rule.
export const slugOk = (slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(slug ?? ""));

export function publishBody(slug) {
  return publishing() && slugOk(slug) ? { fields: { slug }, publish: true } : {};
}

// A live asset whose latest version is not the live one carries a person's unpublished edit.
export function republishable(asset) {
  const live = asset?.publishedVersion?.id;
  return Boolean(live) && live === asset?.activeVersion?.id;
}

// Publishes the asset's latest version under its stored slug.
export const publishLatest = (post, assetId) => post(`/assets/${assetId}/publish`, {});

// NOAN takes a time only with its offset, and publishes at once for one that has passed.
export function laterTime(at, now = Date.now()) {
  const text = String(at ?? "").trim();
  const ms = /T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/.test(text) ? Date.parse(text) : NaN;
  if (Number.isNaN(ms)) return { error: `"${text}" is not a date and time with its offset, e.g. 2027-01-18T09:00:00+00:00` };
  if (ms <= now + 60_000) return { error: `${text} has already passed` };
  return { at: new Date(ms).toISOString() };
}

// The version is fixed when scheduled, so a later edit stays a draft.
export const schedulePublish = (post, assetId, at) => post(`/assets/${assetId}/publish`, { at });

export const scheduleUnpublish = (post, assetId, at) => post(`/assets/${assetId}/unpublish`, { at });

// Cancels the scheduled publish and the scheduled unpublish together.
export const cancelSchedule = (del, assetId) => del(`/assets/${assetId}/schedule`);

// NOAN checks the key's publish permission before it refuses a version with no slug, and writes nothing on either refusal.
export async function publishAccess({ get, post }) {
  const page = await get("/assets?status=draft&per_page=100");
  const target = (page?.items || []).find(a => a.originalId && a.activeVersion?.id && !a.publishedVersion && !a.activeVersion?.fields?.slug);
  if (!target) return { result: "unknown", why: "no draft without a slug to probe against" };
  const path = `/assets/${target.originalId}`;
  try {
    await post(`${path}/publish`, { versionId: target.activeVersion.id });
  } catch (e) {
    const status = e?.noan?.status;
    if (status === 422) return { result: "yes", subtype: target.subtype ?? null };
    if (status === 403) return { result: "no", why: String(e.message || "").slice(0, 200) };
    return { result: "unknown", why: String(e?.message || e).slice(0, 200) };
  }
  await post(`${path}/unpublish`, {}).catch(() => {});
  return { result: "unknown", why: `the probe published draft ${target.originalId} and unpublished it again` };
}
