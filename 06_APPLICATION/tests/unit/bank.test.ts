import { describe, expect, it } from "vitest";
import { maskNumbers, parseBankCsv } from "@/lib/bankcsv";
import { senderName, suggest, type MatchFamily } from "@/lib/match";

const ok = (t: string, o = {}) => {
  const r = parseBankCsv(t, o);
  if (!r.ok) throw new Error(r.error);
  return r;
};
describe("bank CSV", () => {
  it("reads a five-column file with no header", () =>
    expect(ok("10/15/2026,E-TRANSFER   ***abc MARIA SANTOS,,250.00,1250.00\n10/16/2026,CHQ#00012,400.00,,850.00").rows).toMatchObject([
      { date: "2026-10-15", amount_cents: 25000 },
      { date: "2026-10-16", amount_cents: -40000 },
    ]));
  it("reads a signed CAD$ column with split descriptions", () => {
    const r = ok(
      '"Account Type","Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"\nChequing,01234-5678901,9/3/2026,,"e-Transfer received","Priya Nair",175.00,\nChequing,01234-5678901,9/14/2026,,"Misc Payment","ARENA",-90.10,',
    );
    expect(r.rows).toMatchObject([
      { description: "e-Transfer received Priya Nair", amount_cents: 17500 },
      { date: "2026-09-14", amount_cents: -9010 },
    ]);
    expect(JSON.stringify(r)).not.toContain("5678901");
  });
  it("reads debit and credit columns below a preamble", () =>
    expect(
      ok(
        "Account summary\n\nDate,Description,Withdrawals,Deposits,Balance\n2026-10-01,Interac e-Transfer,,50.00,50.00\n2026-10-02,Fee,1.25,,48.75",
      ).rows.map((r) => r.amount_cents),
    ).toEqual([5000, -125]));
  it("detects day-first dates", () =>
    expect(ok("Date,Description,Amount\n03/10/2026,A,5\n25/10/2026,B,6").rows[0]!.date).toBe("2026-10-03"));
  it("says when date order is a guess", () => {
    const t = "Date,Description,Amount\n03/10/2026,A,5";
    expect(ok(t).dateNote).toContain("month/day");
    expect(ok(t, { dayFirst: true }).rows[0]!.date).toBe("2026-10-03");
  });
  it("keeps two identical payments and stable fingerprints", () => {
    const t = "Date,Description,Amount\n2026-10-01,A,5\n2026-10-01,A,5";
    const f = ok(t).rows.map((r) => r.fingerprint);
    expect(new Set(f).size).toBe(2);
    expect(ok(t).rows.map((r) => r.fingerprint)).toEqual(f);
  });
  it.each(["", "hello", "%PDF-1.7 binary", "Date,Description,Amount\n"])("explains bad file %#", (t) =>
    expect(parseBankCsv(t).ok).toBe(false),
  );
  it("masks long numbers but not dates or short ones", () => {
    expect(maskNumbers("PAY 4520 1234 5678 9012 REF")).toBe("PAY ••012 REF");
    expect(maskNumbers("CHQ 00012")).toBe("CHQ 00012");
  });
});

const fam = (id: string, label: string, aliases: string[] = [], owing = 50000, expected = [25000]): MatchFamily => ({
  id,
  label,
  aliases,
  owing,
  expected,
});
const row = (description: string, amount_cents = 25000) => ({ description, amount_cents, date: "2026-10-15" });
describe("matching", () => {
  const fs = [fam("a", "Santos family"), fam("b", "Nair", ["Rohan Mehta"]), fam("c", "Côté family")];
  it("matches a surname", () =>
    expect(suggest(row("INTERAC E-TRF MARIA SANTOS"), fs, [])).toMatchObject({ type: "family", family_id: "a", confidence: "high" }));
  it("matches a learned sender with a different surname", () =>
    expect(suggest(row("e-Transfer Rohan Mehta"), fs, [])).toMatchObject({ family_id: "b" }));
  it("ignores accents", () => expect(suggest(row("VIREMENT INTERAC LUC COTE"), fs, [])).toMatchObject({ family_id: "c" }));
  it("does not match part of a word", () => expect(suggest(row("NAIRN PLUMBING", 999), fs, []).type).toBe("none"));
  it("never picks between same-name families", () =>
    expect(suggest(row("TRF J LEE"), [fam("x", "Lee (blue)"), fam("y", "Lee (red)")], [])).toMatchObject({
      type: "unsure",
      candidates: ["x", "y"],
    }));
  it("uses the amount to separate same-name families, with less confidence", () =>
    expect(suggest(row("TRF J LEE"), [fam("x", "Lee A"), fam("y", "Lee B", [], 100, [100])], [])).toMatchObject({
      family_id: "x",
      confidence: "medium",
    }));
  it("is unsure when a nameless amount fits several", () => expect(suggest(row("INTERAC E-TRANSFER"), fs, []).type).toBe("unsure"));
  it("finds an entry already typed in, instead of duplicating it", () => {
    const open = [{ id: "t1", kind: "income" as const, amount_cents: 25000, date: "2026-10-14", description: "", family_id: "a" }];
    expect(suggest(row("E-TRF SANTOS"), fs, open)).toMatchObject({ type: "existing", txn_id: "t1" });
    expect(suggest(row("E-TRF NAIR"), fs, open)).toMatchObject({ type: "family", family_id: "b" });
  });
  it("matches a cheque to its expense", () =>
    expect(
      suggest(row("CHQ 12", -40000), fs, [
        { id: "e", kind: "expense", amount_cents: 40000, date: "2026-10-09", description: "Ice", family_id: null },
      ]),
    ).toMatchObject({ type: "existing", txn_id: "e" }));
  it("extracts a sender name", () => expect(senderName("INTERAC E-TRANSFER RECEIVED Rohan Mehta 8Hk2")).toBe("rohan mehta"));
});
