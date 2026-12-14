"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export default function RouteFocus() {
  const path = usePathname();
  const params = useSearchParams();
  const route = path + (path.startsWith("/products/") ? "?" + (params.get("with") ?? "") : "");
  const previous = useRef(route);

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
