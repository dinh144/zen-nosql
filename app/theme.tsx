"use client";

import { Button } from "../components/ui/button";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";

export function ZenTheme({ children }: { children: ReactNode }) {
  const theme = useSearchParams().get("theme");
  return (
    <ThemeProvider attribute={["class", "data-theme"]} storageKey="zen-theme" defaultTheme="system"
      forcedTheme={theme === "light" || theme === "dark" ? theme : undefined}>
      {children}
    </ThemeProvider>
  );
}

export function useAppearance() {
  const { forcedTheme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Only the browser knows the saved preference and system colour scheme.
  const dark = (forcedTheme ?? (mounted && resolvedTheme)) === "dark";
  return { dark, setTheme, next: dark ? "light" : "dark" };
}

export function Scene(props: ComponentProps<"main">) {
  const { dark } = useAppearance();
  return <main {...props} data-theme={dark ? "dark" : "light"} />;
}

export function ThemeLink({ path, query }: { path: string; query: Record<string, string> }) {
  const { dark, next, setTheme } = useAppearance();
  const label = query.lang === "en" ? (dark ? "Light theme" : "Dark theme") : (dark ? "Giao diện sáng" : "Giao diện tối");
  return (
    <Button variant="zen" nativeButton={false} render={<Link role="link" className="dir-g-icon" scroll={false} aria-label={label} onNavigate={() => setTheme(next)}
      href={{ pathname: path, query: { ...query, theme: next } }} />}>
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
