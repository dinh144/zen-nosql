"use client";

import { BuyerLink as Link } from "@/app/buyer-link";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { ReactNode } from "react";

type ProductCardOneProps = {
  href: React.ComponentProps<typeof Link>["href"];
  productData: { name: string; description: string; price: string; image: string; sku: string; shop: string };
  stock: ReactNode;
};

export function ProductCardOne({ productData, href, stock }: ProductCardOneProps) {
  return (
    <Card className="contents ring-0 text-[length:inherit] leading-[inherit]">
      <Link className="dir-g-panel browse-card" prefetch={false} href={href} onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          !document.startViewTransition || !CSS.supports("view-transition-name", "zen-product") ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const image = event.currentTarget.querySelector("img");
        if (!image) return;
        image.style.viewTransitionName = "zen-product";
        const transition = document.startViewTransition(() => new Promise<void>((resolve) => {
          let settled = false;
          const finish = (ready: boolean) => {
            if (settled) return;
            settled = true;
            observer.disconnect();
            clearTimeout(timeout);
            if (!ready) transition.skipTransition();
            resolve();
          };
          const probe = () => {
            const destination = document.querySelector<HTMLImageElement>(".offer-grid > :first-child > img");
            if (!destination) return;
            observer.disconnect();
            void destination.decode().then(() => finish(true), () => finish(false));
          };
          const observer = new MutationObserver(probe);
          observer.observe(document.body, { childList: true, subtree: true });
          const timeout = window.setTimeout(() => finish(false), 3000);
          probe();
        }));
        void transition.ready.catch(() => {});
        void transition.finished.then(
          () => { image.style.viewTransitionName = ""; },
          () => { image.style.viewTransitionName = ""; },
        );
      }}>
        <img src={productData.image} alt="" />
        <span className="browse-heading"><strong>{productData.name}</strong><ArrowUpRight aria-hidden="true" /></span>
        <small className="browse-shop">{productData.shop}</small>
        <span className="browse-spec">{productData.description}</span>
        <span className="browse-price"><b>{productData.price}</b><small>{productData.sku}</small></span>
        {stock}
      </Link>
    </Card>
  );
}
