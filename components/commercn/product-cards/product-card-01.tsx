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
        event.preventDefault();
        image.style.viewTransitionName = "zen-product";
        window.location.assign(event.currentTarget.href);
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
