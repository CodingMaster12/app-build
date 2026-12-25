export const PRICES = { season: 3900, association: 34900 } as const;
export const ASSOCIATION_TEAM_LIMIT = 20;
export const FREE_TEAM_LIMIT = 2;
export type Feature = "bank" | "receipts" | "approvals" | "reconcile" | "close";
export const PAID: Record<Feature, string> = {
  bank: "Bank import and e-Transfer matching",
  receipts: "Receipts",
  approvals: "Second-signer approval",
  reconcile: "Monthly reconciliation",
  close: "Season close",
};
/** v1 has no live mode. A live key in the environment is refused so nobody can be charged by accident. */
export function billingMode(env: Record<string, string | undefined> = process.env): "test" | "off" {
  if (Object.values(env).some((v) => v?.startsWith("sk_live_") || v?.startsWith("rk_live_")))
    throw new Error("A live payment key was found. This version supports test mode only.");
  return env.BILLING_MODE === "off" ? "off" : "test";
}
