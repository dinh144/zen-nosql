import { BuyerLink as Link } from "@/app/route-loading";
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
      <Link className="dir-g-panel browse-card" prefetch={false} href={href}>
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
