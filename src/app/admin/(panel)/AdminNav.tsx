"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../admin.module.css";

const LINKS = [
  { href: "/admin", label: "Analytics" },
  { href: "/admin/menu", label: "Menu & prices" },
  { href: "/admin/banners", label: "Offers & banners" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/whatsapp", label: "WhatsApp" },
  { href: "/admin/team", label: "Team & password" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className={styles.nav} aria-label="Admin">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
