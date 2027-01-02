import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { PublicLangProvider } from "@/components/PublicLangProvider";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#217d3d",
};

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
      <body className="flex min-h-screen flex-col antialiased">
        <PublicLangProvider>
          <SiteHeader />

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 sm:px-6 sm:py-6 print:m-0 print:max-w-none print:p-0">
            {children}
          </main>
        </PublicLangProvider>

        <footer className="mt-auto border-t border-[#dce3df] bg-white py-5 text-center text-xs text-slate-600 print:hidden">
          <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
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
