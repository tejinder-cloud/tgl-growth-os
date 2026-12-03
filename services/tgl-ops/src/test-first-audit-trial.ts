// Offline check (3 Dec 2026): a brand-new trial (no end date until TGL verifies the setup) gets its first audit
// within minutes, but not daily runs; an expired trial gets neither. Found in the stranger sign-up test.
import assert from "node:assert/strict";
import { supabaseStore } from "./agents/aeo-audit-engine/store.js";

function fakeSb(tables: Record<string, any[]>) {
  // A chainable stand-in: filters are ignored; each table returns its rows (enough for the entitlement check).
  return {
    from(table: string) {
      const rows = tables[table] || [];
      const b: any = {};
      for (const m of ["select", "in", "eq", "or", "order", "not", "gte", "limit"]) b[m] = () => b;
      b.then = (ok: any, bad: any) => Promise.resolve({ data: rows, error: null }).then(ok, bad);
      return b;
    },
  } as any;
}

const brand = { id: "b1", tenant_id: "t1", name: "New Clinic", primary_domain: "newclinic.in", setup_status: "pending_verification" };
const base = {
  brands: [brand],
  tenants: [{ id: "t1", country: "IN", parent_tenant_id: null }],
  brand_variants: [], domains: [], competitors: [], products_icps: [],
  prompts: [{ id: "q1", brand_id: "b1", text: "best clinic", language: "en" }],
};

async function main() {
  const fresh = supabaseStore(fakeSb({ ...base, subscriptions: [{ tenant_id: "t1", plan: "trial", status: "trialing", trial_ends_at: null }] }));
  assert.equal((await fresh.loadEligibleBrands("b1", { includeUnverified: true })).length, 1, "first audit runs for an unstarted trial");
  assert.equal((await fresh.loadEligibleBrands("b1")).length, 0, "daily runs still wait for a started trial");

  const expired = supabaseStore(fakeSb({ ...base, subscriptions: [{ tenant_id: "t1", plan: "trial", status: "trialing", trial_ends_at: "2026-01-01T00:00:00Z" }] }));
  assert.equal((await expired.loadEligibleBrands("b1", { includeUnverified: true })).length, 0, "an ended trial gets no first audit");

  const started = supabaseStore(fakeSb({ ...base, subscriptions: [{ tenant_id: "t1", plan: "trial", status: "trialing", trial_ends_at: "2099-01-01T00:00:00Z" }] }));
  assert.equal((await started.loadEligibleBrands("b1")).length, 1, "a started trial runs daily, as before");

  const cancelled = supabaseStore(fakeSb({ ...base, subscriptions: [{ tenant_id: "t1", plan: "trial", status: "canceled", trial_ends_at: null }] }));
  assert.equal((await cancelled.loadEligibleBrands("b1", { includeUnverified: true })).length, 0, "a cancelled trial gets nothing");

  console.log("test-first-audit-trial: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
