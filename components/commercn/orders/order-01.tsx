import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

type OrderOneProps = {
  href: React.ComponentProps<typeof Link>["href"];
  orderData: {
    orderNumber: string; status: string; state: string; orderDate: string;
    image: string; total: string; quantity: string;
  };
};

export function OrderOne({ orderData, href }: OrderOneProps) {
  return (
    <Card className="rounded-none bg-transparent p-0 ring-0 overflow-visible text-[length:inherit]">
      <Link className="purchase-order" prefetch={false} href={href}>
        <img src={orderData.image} alt="" />
        <span><b>#{orderData.orderNumber}</b><small>{orderData.orderDate}</small></span>
        <span><Badge variant="order" data-state={orderData.state}>{orderData.status}</Badge></span>
        <span><strong>{orderData.total}</strong><small>{orderData.quantity}</small></span>
        <ChevronRight />
      </Link>
    </Card>
  );
}
