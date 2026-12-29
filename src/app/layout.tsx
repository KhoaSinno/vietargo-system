import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Link from "next/link";
import { Box, Layers } from "lucide-react";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
});

export const metadata: Metadata = {
  title: "Vietargo 3D Packing — Tính xếp Container & Pallet",
  description:
    "Công cụ tính toán và mô phỏng 3D xếp hàng vào container 20', 40', 40' HC, 45' HC và pallet, kiểm tra an toàn theo chuẩn CTU Code.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-[#fffbf6]/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/xep-container" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Box className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-slate-900">
                  Vietargo Packing 3D
                </div>
                <div className="text-[11px] text-slate-500">
                  Tối ưu xếp Container &amp; Pallet · Chuẩn CTU Code
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/xep-container"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:text-sm"
              >
                <Box className="h-4 w-4" />
                Xếp Container
              </Link>
              <Link
                href="/xep-pallet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-stone-100 sm:text-sm"
              >
                <Layers className="h-4 w-4" />
                Xếp Pallet
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
