"use client";

import { Home, History, Scale, BarChart3 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNav() {
  const pathname = usePathname();

  // Hide during active workout to prevent accidental navigation
  if (pathname.startsWith("/workout")) return null;

  const navItems = [
    { href: "/", label: "Inicio", icon: Home },
    { href: "/history", label: "Historial", icon: History },
    { href: "/stats", label: "Stats", icon: BarChart3 },
    { href: "/weight", label: "Peso", icon: Scale },
  ];

  return (
    <>
      {/* Velo inferior: el contenido se desvanece bajo la barra flotante en vez
          de asomar por los lados. No captura toques. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-1/2 z-20 h-36 w-full max-w-[480px] -translate-x-1/2 bg-gradient-to-t from-[var(--surface-app)] from-40% via-[var(--surface-app)]/90 via-65% to-transparent"
      />
      <nav className="fx-nav fixed bottom-[max(10px,env(safe-area-inset-bottom))] z-30 w-[calc(100%-24px)] max-w-[430px] left-1/2 -translate-x-1/2 overflow-hidden rounded-[22px] glass-titanium dark:shadow-[0_18px_45px_rgba(0,0,0,0.85)] shadow-[0_12px_30px_rgba(0,0,0,0.10)]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/45 to-transparent" />
      <div className="flex justify-around items-center h-[64px] px-2 relative">
        {navItems.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              data-active={isActive ? "true" : "false"}
              className={`fx-nav-item relative flex-col items-center justify-center h-14 w-16 gap-1 transition-colors duration-200 flex ${
                isActive
                  ? "text-primary font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium"
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-6 rounded-full bg-primary shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                />
              )}
              <Icon
                className="fx-nav-icon w-5 h-5 transition-transform duration-200"
                fill={isActive ? "currentColor" : "none"}
                strokeWidth={isActive ? 2.5 : 1.8}
              />
              <span className="font-label-caps text-[12px] tracking-wide">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
    </>
  );
}
