"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Layers, Menu, ShieldCheck, Ship, X } from "lucide-react";
import { usePublicLang } from "./PublicLangProvider";

const WORDPRESS_NAV_LINKS = [
  { label: "Home", href: "https://vietargo.com/" },
  { label: "About Us", href: "https://vietargo.com/about-us/" },
  {
    label: "Export & Logistics",
    href: "https://vietargo.com/export-logistics/",
  },
  { label: "Products", href: "https://vietargo.com/products/" },
  { label: "Tool", href: "/" },
  { label: "News", href: "https://vietargo.com/news/" },
  { label: "Contact Us", href: "https://vietargo.com/contact-us/" },
];

const APP_TOOL_LINKS = [
  { label: "Xếp Container", href: "/container-packing", icon: Box },
  { label: "Xếp Pallet", href: "/pallet-packing", icon: Layers },
  { label: "Tracking", href: "/tracking", icon: Ship },
  { label: "Quản trị", href: "/admin", icon: ShieldCheck, accent: true },
];

export function SiteHeader() {
  const pathname = usePathname() || "";
  const [wpMenuOpen, setWpMenuOpen] = useState(false);
  const { lang, setLang, t } = usePublicLang();
  const isAdminRoute = pathname.startsWith("/admin");

  const toolLinks = [
    { label: isAdminRoute ? "Xếp Container" : t.navContainer, href: "/container-packing", icon: Box },
    { label: isAdminRoute ? "Xếp Pallet" : t.navPallet, href: "/pallet-packing", icon: Layers },
    { label: isAdminRoute ? "Tracking" : t.navTracking, href: "/tracking", icon: Ship },
    { label: isAdminRoute ? "Quản trị" : t.navAdmin, href: "/admin", icon: ShieldCheck, accent: true },
  ];

  return (
    <header className="sticky top-0 z-30 shadow-xs print:hidden">
      {/* Row 1: Exact vietargo.com WordPress Main Header (#217d3d) */}
      <div className="bg-[#217d3d] text-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-3 py-2 sm:gap-4 sm:px-6 sm:py-3">
          {/* Official White Horizontal VietArgo Logo -> links seamlessly back to vietargo.com */}
          <a
            href="https://vietargo.com/"
            className="flex shrink-0 items-center transition-opacity hover:opacity-90"
            title="Việt Argo — Your Profit Source"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-long.webp"
              alt="Việt Argo — Your Profit Source"
              className="h-8 w-auto sm:h-10"
            />
          </a>

          {/* Desktop WordPress Navigation Links (mirroring vietargo.com) */}
          <nav
            aria-label="VietArgo Main Website"
            className="hidden items-center gap-6 lg:flex"
          >
            {WORDPRESS_NAV_LINKS.map((item) => {
              const isTool = item.href === "/";
              return (
                <a
                  key={item.label}
                  href={item.href}
                  className={`text-sm font-bold tracking-tight transition hover:text-amber-200 ${
                    isTool
                      ? "text-amber-200 underline decoration-amber-200/80 decoration-2 underline-offset-4"
                      : "text-white/95"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Right: VI / EN toggle for public tools + Mobile WP menu button */}
          <div className="flex items-center gap-2.5">
            {!isAdminRoute && (
              <div
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold text-white"
                role="group"
                aria-label="Language toggle"
              >
                <button
                  type="button"
                  onClick={() => setLang("vi")}
                  className={`rounded-full px-1.5 py-0.5 transition ${
                    lang === "vi" ? "bg-white text-[#217d3d]" : "text-white/90 hover:text-amber-200"
                  }`}
                >
                  VI
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded-full px-1.5 py-0.5 transition ${
                    lang === "en" ? "bg-white text-[#217d3d]" : "text-white/90 hover:text-amber-200"
                  }`}
                >
                  EN
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setWpMenuOpen((v) => !v)}
              aria-label="Mở menu VietArgo"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/25 p-1.5 text-white hover:bg-white/10 lg:hidden"
            >
              {wpMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Collapsible WordPress Menu */}
        {wpMenuOpen && (
          <nav className="border-t border-white/15 bg-[#1b6933] px-4 py-2.5 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {WORDPRESS_NAV_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setWpMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-xs font-bold text-white/95 hover:bg-white/10"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </div>

      {/* Row 2: App Tools Sub-Bar (hidden on /admin/* mobile since MobileBottomNav + More Drawer handle navigation) */}
      <div
        className={`border-b border-[#e9e2d5] bg-white/95 backdrop-blur-xs ${
          isAdminRoute ? "hidden lg:block" : ""
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-1.5 sm:px-6 sm:py-2">
          <nav
            aria-label="VietArgo Logistics Tools"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:gap-2 sm:overflow-visible sm:pb-0"
          >
            {toolLinks.map((tool) => {
              const Icon = tool.icon;
              const isActive =
                pathname === tool.href ||
                (tool.href !== "/" && pathname.startsWith(`${tool.href}/`));
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:text-sm ${
                    isActive
                      ? tool.accent
                        ? "bg-[#f26b1d] text-white shadow-2xs"
                        : "bg-[#217d3d] text-white shadow-2xs"
                      : tool.accent
                        ? "border border-[#f26b1d]/40 bg-orange-50/70 text-[#b84d0f] hover:bg-[#f26b1d] hover:text-white"
                        : "border border-[#e9e2d5] bg-[#fffbf6] text-[#0d1b2a] hover:border-[#217d3d] hover:text-[#217d3d]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  {tool.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
