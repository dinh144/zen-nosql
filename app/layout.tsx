import { headers } from "next/headers";
import { Suspense } from "react";
import { ZenTheme } from "./theme";
import RouteFocus from "./route-focus";
import { current } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import AssistantPanel from "./assistant/panel";
import { ChatPlacement } from "./assistant/placement";
import "@fontsource-variable/lora";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: "zen · Studio",
  icons: {
    icon: [
      { url: "/brand/icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/brand/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/brand/icon-180.png", sizes: "180x180", type: "image/png" },
  },
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = (await headers()).get("x-zen-language") === "en" ? "en" : "vi";
  const account = qaEnabled() ? await current() : null;
  return (
    <html lang={lang} suppressHydrationWarning>
      <body>
        <ZenTheme>
          <ChatPlacement>
            {qaEnabled() && <Suspense><AssistantPanel key={account?.role === "buyer" ? account._id : "guest"} buyer={account?.role === "buyer"} /></Suspense>}
            <div id="zen-page" className="contents">{children}</div>
          </ChatPlacement>
          <Suspense><RouteFocus /></Suspense>
        </ZenTheme>
      </body>
    </html>
  );
}
