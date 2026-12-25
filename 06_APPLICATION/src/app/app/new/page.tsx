import type { Metadata } from "next";
import { ActionForm } from "@/components/client";
import { Field, Options, Select } from "@/components/ui";
import { today } from "@/lib/dates";
import { createTeam } from "../../actions";
export const metadata: Metadata = { title: "Start a team" };
export default function Page() {
  return (
    <div className="mx-auto max-w-xl">
      <h1>Start a team</h1>
      <p className="mt-2">You can change these later. Next you will add families, then the budget.</p>
      <ActionForm action={createTeam} submit="Create team" className="box mt-6 grid gap-5 p-6">
        <Field label="Team name" name="name" placeholder="Maple Creek U13 Herons" required maxLength={80} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Sport" name="sport">
            <Options of={["Hockey", "Ringette", "Lacrosse", "Baseball", "Softball", "Soccer", "Basketball", "Volleyball", "Other"]} />
          </Select>
          <Field label="Season" name="season" placeholder="2026–27" required maxLength={40} />
        </div>
        <div className="grid items-end gap-5 sm:grid-cols-2">
          <Field
            label="Records start on"
            hint="Bank rows before this are ignored."
            name="openingDate"
            type="date"
            defaultValue={today()}
            required
          />
          <Field
            label="Bank balance that day"
            hint="Use 0 for a new account."
            name="opening"
            inputMode="decimal"
            defaultValue="0"
            required
          />
        </div>
        <Field
          label="e-Transfer address for fees (optional)"
          hint="Shown to families on their private page."
          name="payTo"
          maxLength={120}
        />
      </ActionForm>
    </div>
  );
}
