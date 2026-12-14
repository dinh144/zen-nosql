"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function CategoryTabs({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = ref.current;
    const selected = nav?.querySelector("[aria-current=page]");
    if (!nav || !selected) return;
    function reveal() {
      if (!nav || !selected || nav.scrollWidth <= nav.clientWidth) return;
      const viewport = nav.getBoundingClientRect();
      const tab = selected.getBoundingClientRect();
      if (tab.left < viewport.left) nav.scrollLeft += tab.left - viewport.left - 4;
      else if (tab.right > viewport.right) nav.scrollLeft += tab.right - viewport.right + 4;
    }
    reveal();
    document.fonts.ready.then(reveal);
    // A restored document keeps its old horizontal scroll offset.
    window.addEventListener("pageshow", reveal);
    return () => window.removeEventListener("pageshow", reveal);
  }, [children]);

  return <nav id="catalogue-categories" ref={ref} tabIndex={-1} aria-label={label}>{children}</nav>;
}
