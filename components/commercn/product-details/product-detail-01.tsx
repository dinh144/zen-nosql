import { Button } from "@/components/ui/button";
import Link from "next/link";
import type { ReactNode } from "react";

type ProductDetailOneProps = {
  productData: { image: string; name: string; price: string };
  studio?: { href: React.ComponentProps<typeof Link>["href"]; label: string; title: string };
  children: ReactNode;
};

export function ProductDetailOne({ productData, studio, children }: ProductDetailOneProps) {
  return (
    <article className="dir-g-panel">
      <img src={productData.image} alt="" />
      <div>
        <h2>{productData.name}</h2>
        <strong>{productData.price}</strong>
        {children}
      </div>
      <div className="offer-actions">
        {studio && <Button variant="zen" nativeButton={false} render={
          <Link role="link" className="dir-g-button offer-studio-link" aria-label={studio.label} href={studio.href} />
        }>{studio.title}</Button>}
      </div>
    </article>
  );
}
