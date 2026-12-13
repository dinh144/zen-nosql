import "@fontsource-variable/lora";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/nunito";
import "./globals.css";

export const metadata = {
  title: "zen — Desk studio",
  description:
    "Match a photographed desk to a budget and pin your favorite pieces.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
