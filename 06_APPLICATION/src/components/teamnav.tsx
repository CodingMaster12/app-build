"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
const N = [
  ["", "Overview"],
  ["/families", "Families"],
  ["/budget", "Budget"],
  ["/ledger", "Ledger"],
  ["/bank", "Bank"],
  ["/statement", "Statements"],
  ["/settings", "Settings"],
] as const;
export function TeamNav({ id }: { id: string }) {
  const p = usePathname(),
    b = `/app/t/${id}`,
    list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [p]);
  return (
    <nav aria-label="Team" className="-mx-4 mt-3 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul ref={list} className="flex gap-1 lg:flex-col">
        {N.map(([h, l]) => {
          const on = p === b + h || (h === "/statement" && p === b + "/close");
          return (
            <li key={h}>
              <Link
                href={b + h}
                aria-current={on ? "page" : undefined}
                className={`nav-item flex min-h-11 items-center rounded-[4px] px-3 whitespace-nowrap ${on ? "bg-ink font-semibold text-white" : "hover:bg-white"}`}
              >
                {l}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
