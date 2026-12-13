import Link from "next/link";
import { qaEnabled } from "../lib/assistant/qa-contract";
import "@fontsource-variable/lora";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/nunito";
import "./globals.css";

export const metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: "zen · Studio",
  description: "Phối góc làm việc theo ngân sách của bạn.",
  icons: {
    icon: [
      { url: "/brand/icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/brand/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/brand/icon-180.png", sizes: "180x180", type: "image/png" },
  },
  openGraph: {
    title: "zen · Studio",
    description: "Phối góc làm việc theo ngân sách của bạn.",
    locale: "vi_VN",
    alternateLocale: "en",
    type: "website",
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        {children}
        {qaEnabled() && (
          <footer className="live"><Link href="/catalogue">Hỏi về danh mục</Link></footer>
        )}
      </body>
    </html>
  );
}
