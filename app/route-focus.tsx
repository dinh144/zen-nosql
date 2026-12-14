"use client";

import { useEffect, useRef } from "react";
import { pageTitle } from "./page-title";
import { usePathname, useSearchParams } from "next/navigation";

export default function RouteFocus() {
  const path = usePathname();
  const params = useSearchParams();
  const route = path + (path.startsWith("/products/") ? "?" + (params.get("with") ?? "") : "");
  const previous = useRef(route);
  const lang = params.get("lang") === "en" ? "en" : "vi";
  useEffect(() => {
    document.documentElement.lang = lang;
    // Studio switches language in place so a photo or unsaved edit survives.
    if (path !== "/") return;
    const { description, openGraph } = pageTitle({ lang }, "Studio", "Studio");
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:locale"]')?.setAttribute("content", openGraph.locale);
    document.querySelector('meta[property="og:locale:alternate"]')?.setAttribute("content", openGraph.alternateLocale);
  }, [lang, path]);

  useEffect(() => {
    if (previous.current === route) return;
    previous.current = route;
    const active = document.activeElement;
    const focus = () => {
      if (document.querySelector("dialog[open]")) return true;
      if (document.activeElement !== active && document.activeElement !== document.body) return true;
      const heading = document.querySelector<HTMLElement>("main h1");
      if (!heading) return false;
      heading.tabIndex = -1;
      heading.focus();
      return true;
    };
    if (focus()) return;
    const observer = new MutationObserver(() => { if (focus()) observer.disconnect(); });
    observer.observe(document.body, { childList: true, subtree: true });
    const timeout = window.setTimeout(() => observer.disconnect(), 2000);
    return () => { observer.disconnect(); window.clearTimeout(timeout); };
  }, [route]);

  return null;
}
