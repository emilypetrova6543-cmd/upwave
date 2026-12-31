import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const TITLES: Record<string, string> = {
  "/": "Home",
  "/signin": "Sign In",
  "/signup": "Sign Up",
  "/about": "About",
  "/customer-service": "Customer Service",
  "/privacy": "Privacy Policy",
  "/terms": "Terms of Service",
  "/dashboard": "Dashboard",
  "/dashboard/submit": "Task Submission",
  "/dashboard/records": "Records",
  "/dashboard/wallet": "Wallet",
  "/dashboard/notifications": "Notifications",
  "/dashboard/profile": "Profile",
  "/dashboard/activities": "Activities",
  "/dashboard/terms": "Terms",
  "/dashboard/faq": "FAQ",
  "/dashboard/about": "About",
  "/dashboard/certificate": "Certificate",
  "/dashboard/daily-events": "Daily Events",
  "/admin": "Admin Dashboard",
  "/admin/tasks": "Task Assignment",
  "/admin/users": "Users",
  "/admin/training": "Training",
  "/admin/payments": "Payments",
  "/admin/admins": "Manage Admins",
  "/admin/settings": "Platform Settings",
  "/admin/chat": "Live Chat",
  "/admin/announcements": "Announcements",
  "/admin/warehouse": "Product Warehouse",
  "/admin/upgrades": "Upgrades",
  "/admin/leadership-photos": "Leadership Photos",
};

const BRAND = "Upwave-Work";

function titleFor(pathname: string) {
  if (TITLES[pathname]) return TITLES[pathname];
  const segs = pathname.split("/").filter(Boolean);
  const last = segs[segs.length - 1] || "Home";
  return last
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function setMeta(name: string, content: string, attr: "name" | "property" = "name") {
  let tag = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

export default function PageTitle() {
  const location = useLocation();
  useEffect(() => {
    const page = titleFor(location.pathname);
    const full = `${page} | ${BRAND}`;
    document.title = full;
    setMeta("description", full);
    setMeta("og:title", full, "property");
    setMeta("og:description", full, "property");
    setMeta("twitter:title", full);
    setMeta("twitter:description", full);
  }, [location.pathname]);
  return null;
}
