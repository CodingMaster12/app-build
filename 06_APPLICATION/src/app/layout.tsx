import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "Dueline: the team treasurer’s book", template: "%s | Dueline" },
  description:
    "Budgets, team fees and e-Transfer matching for minor hockey and ringette treasurers. Give parents one page that shows where the money went.",
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
};
export const viewport: Viewport = { themeColor: "#ffffff" };
export default async function Root({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en-CA">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
