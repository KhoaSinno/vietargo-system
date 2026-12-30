import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Link from "next/link";
import { Box, ExternalLink, Layers, ShieldCheck, Ship } from "lucide-react";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
});

export const metadata: Metadata = {
  title: "VietArgo Export & 3D Packing System",
  description:
    "Hệ thống tính toán mô phỏng 3D xếp Container & Pallet, quản trị xuất khẩu và tra cứu hành trình vận chuyển của VietArgo (vietargo.com).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-[#1a1a1a] text-white print:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link href="/xep-container" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#217d3d] text-white shadow-xs">
                <Box className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold tracking-tight text-white">
                  VIET ARGO
                </div>
                <div className="text-[11px] text-stone-300">
                  Import · Export · 3D Packing &amp; Logistics
                </div>
              </div>
            </Link>

            <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Link
                href="/xep-container"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a6531] sm:text-sm"
              >
                <Box className="h-4 w-4" />
                Xếp Container
              </Link>
              <Link
                href="/xep-pallet"
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-600 bg-stone-800/80 px-3 py-1.5 text-xs font-semibold text-stone-100 transition hover:bg-stone-700 sm:text-sm"
              >
                <Layers className="h-4 w-4" />
                Xếp Pallet
              </Link>
              <Link
                href="/tracking"
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-600 bg-stone-800/80 px-3 py-1.5 text-xs font-semibold text-stone-100 transition hover:bg-stone-700 sm:text-sm"
              >
                <Ship className="h-4 w-4" />
                Tracking
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#f26b1d]/70 bg-[#f26b1d]/15 px-3 py-1.5 text-xs font-semibold text-orange-200 transition hover:bg-[#f26b1d] hover:text-white sm:text-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                Quản trị
              </Link>
              <a
                href="https://vietargo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden items-center gap-1 text-xs font-medium text-stone-400 transition hover:text-white md:inline-flex"
              >
                vietargo.com
                <ExternalLink className="h-3 w-3" />
              </a>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>

        <footer className="mt-12 border-t border-[#e9e2d5] bg-white py-6 text-center text-xs text-slate-500 print:hidden">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
            <div>
              © {new Date().getFullYear()}{" "}
              <a
                href="https://vietargo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#217d3d] hover:underline"
              >
                VietArgo Co., Ltd
              </a>{" "}
              — Charcoal &amp; Agricultural Export Logistics
            </div>
            <div className="flex items-center gap-4">
              <a
                href="https://vietargo.com/products/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#217d3d]"
              >
                Products
              </a>
              <a
                href="https://vietargo.com/contact-us/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#217d3d]"
              >
                Contact VietArgo
              </a>
            </div>
          </div>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "SoftwareApplication",
                name: "VietArgo 3D Container & Pallet Packing Tool",
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                url: "https://app.vietargo.com",
                publisher: {
                  "@type": "Organization",
                  name: "VietArgo",
                  url: "https://vietargo.com/",
                },
              }),
            }}
          />
        </footer>
      </body>
    </html>
  );
}
