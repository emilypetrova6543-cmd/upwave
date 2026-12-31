import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const distDir = join(process.cwd(), "dist");
const indexFile = join(distDir, "index.html");

if (!existsSync(indexFile)) {
  throw new Error("Cannot create route fallbacks because dist/index.html does not exist.");
}

const publishedRefreshRoutes = [
  "login",
  "signin",
  "signup",
  "about",
  "customer-service",
  "privacy",
  "terms",
  "dashboard",
  "dashboard/submit",
  "dashboard/records",
  "dashboard/wallet",
  "dashboard/notifications",
  "dashboard/profile",
  "dashboard/activity",
  "dashboard/activities",
  "dashboard/terms",
  "dashboard/faq",
  "dashboard/about",
  "dashboard/certificate",
  "dashboard/daily-events",
  "admin",
  "admin/tasks",
  "admin/users",
  "admin/training",
  "admin/payments",
  "admin/admins",
  "admin/settings",
  "admin/chat",
  "admin/live-chat",
  "admin/announcements",
  "admin/warehouse",
  "admin/upgrades",
  "admin/landing-images",
  "admin/leadership-photos",
];

for (const route of publishedRefreshRoutes) {
  const fallbackFile = join(distDir, route, "index.html");
  mkdirSync(dirname(fallbackFile), { recursive: true });
  copyFileSync(indexFile, fallbackFile);
}

copyFileSync(indexFile, join(distDir, "404.html"));

console.log(`Created ${publishedRefreshRoutes.length} published refresh fallbacks.`);