import Image from "next/image";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type ShoppingCartOneProps = {
  cartItem: { name: string; category: string; image: string; quantity: number; total: string; price: string; sku: string };
  single: boolean;
  children: React.ReactNode;
};

export function ShoppingCartOne({ cartItem, single, children }: ShoppingCartOneProps) {
  return (
    <Card className="purchase-item block rounded-none bg-transparent py-0 text-[length:inherit] ring-0 overflow-visible">
      <Separator aria-hidden="true" className={single ? "my-2" : "my-[15px]"} />
      <div className="purchase-line">
        <Image src={cartItem.image} alt="" width={68} height={68} sizes="(max-width: 820px) 48px, 68px" />
        <div>
          <b>{cartItem.name}</b>
          <small>{cartItem.category} · {cartItem.sku}</small>
          <small>{cartItem.quantity} × {cartItem.price}</small>
        </div>
        <b>{cartItem.total}</b>
      </div>
      {children}
    </Card>
  );
}
