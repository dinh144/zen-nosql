"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const Target = createContext<HTMLSpanElement | null>(null);
const Place = createContext<((node: HTMLSpanElement | null) => void) | undefined>(undefined);

export function ChatPlacement({ children }: { children: ReactNode }) {
  const [target, place] = useState<HTMLSpanElement | null>(null);
  return <Place value={place}><Target value={target}>{children}</Target></Place>;
}

export function ChatSlot() {
  return <span className="zen-chat-slot" ref={useContext(Place)} />;
}

export function ChatTrigger({ children }: { children: ReactNode }) {
  const target = useContext(Target);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && target && createPortal(children, target);
}
