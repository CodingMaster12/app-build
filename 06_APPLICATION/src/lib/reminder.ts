import { money } from "./money";
import { niceDate } from "./dates";
import type { FamilyStatus } from "./fees";
/** Plain and private. States the fact, the date and the way out. No shame and no false urgency. */
export function reminder(i: { label: string; team: string; s: FamilyStatus; payTo: string; link: string }) {
  const { s } = i;
  const ask =
    s.behind > 0
      ? `Our records show ${money(s.behind)} from an earlier payment date is still open.`
      : s.next
        ? `Your next team fee payment is ${money(s.next.amount_cents)}, due ${niceDate(s.next.due_date)}.`
        : `Our records show ${money(s.owing)} still open for this season.`;
  return `Hi ${i.label},\n\n${ask}${i.payTo ? ` You can e-Transfer it to ${i.payTo}.` : ""}\n\nYour own page shows what we have received: ${i.link}\n\nIf you already sent it, or a different schedule would help, just reply and we will sort it out.\n\nThanks,\n${i.team}`;
}
