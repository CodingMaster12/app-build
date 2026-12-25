import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const b = process.env.APP_URL || "http://localhost:3000";
  return ["", "/calculator", "/pricing", "/privacy", "/terms"].map((p) => ({ url: b + p }));
}
