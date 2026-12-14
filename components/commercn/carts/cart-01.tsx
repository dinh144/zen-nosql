"use client";

import {
	Card,
	CardTitle,
	CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Minus, Plus, Trash2 } from "lucide-react";

type ShoppingCartOneProps = {
	cartItem: { name: string; category: string; image: string; quantity: number; total: string };
	onQuantityChange: (quantity: number) => void;
	onRemove: () => void;
};

export function ShoppingCartOne({ cartItem, onQuantityChange, onRemove }: ShoppingCartOneProps) {
	const { quantity } = cartItem;

	return (
		<Card className="w-full max-w-[480px] bg-muted border-0 shadow-none rounded-xl not-prose p-4 flex-row gap-4">
			<div className="w-20 h-20 bg-white rounded-xl overflow-hidden flex-shrink-0">
				<img
					src={cartItem.image}
					alt={cartItem.name}
					className="w-full h-full object-cover"
				/>
			</div>
			<div className="flex-1 flex flex-col space-y-4">
				<div className="flex gap-4">
					<div className="flex-1">
						<CardDescription>{cartItem.category}</CardDescription>
						<CardTitle>{cartItem.name}</CardTitle>
					</div>

					<Button size="icon" variant="ghost" aria-label="Remove item" onClick={onRemove}>
						<Trash2 className="h-4 w-4" />
					</Button>
				</div>

				<div className="flex items-center justify-between">
					<div className="flex items-center bg-background text-foreground rounded-lg border border-gray-200">
						<Button
							variant="ghost"
							size="icon"
							className="h-8 w-8 rounded-lg hover:bg-muted"
							aria-label="Decrease quantity"
							disabled={quantity <= 1}
							onClick={() => onQuantityChange(quantity - 1)}
						>
							<Minus className="h-4 w-4" />
						</Button>
						<span className="w-8 text-center text-sm font-medium">
							{quantity}
						</span>

						<Button
							variant="ghost"
							size="icon"
							className="h-8 w-8 rounded-lg hover:bg-muted"
							aria-label="Increase quantity"
							onClick={() => onQuantityChange(quantity + 1)}
						>
							<Plus className="h-4 w-4" />
						</Button>
					</div>

					<p className="text-xl font-semibold">
						{cartItem.total}
					</p>
				</div>
			</div>
		</Card>
	);
}
