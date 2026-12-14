"use client";

import { cn } from "@/lib/utils";
import { Heart } from "lucide-react";
import {
	Card,
	CardContent,
	CardTitle,
	CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type ProductCardOneProps = {
	productData: { name: string; description: string; price: string; image: string; isFavorited?: boolean };
	onToggleFavorite?: () => void;
	onAddToCart?: () => void;
};

export function ProductCardOne({ productData, onToggleFavorite, onAddToCart }: ProductCardOneProps) {
	return (
		<Card className="w-full max-w-[320px]">
			<CardContent>
				{/* Product Image */}
				<div className="relative mb-6">
					<div className="bg-gray-100 rounded-2xl flex items-center justify-center h-[280px] relative overflow-hidden">
						<img
							src={productData.image}
							alt={productData.name}
							className="w-full h-full object-fit"
						/>

						{onToggleFavorite && <Button
							aria-label="Favorite"
							aria-pressed={!!productData.isFavorited}
							onClick={onToggleFavorite}
							variant="ghost"
							size="icon"
							className="absolute top-2 right-2"
						>
							<Heart
								className={cn(
									"w-6 h-6 transition-colors",
									productData.isFavorited
										? "fill-red-500 text-red-500"
										: "text-gray-800 hover:text-red-500",
								)}
							/>
						</Button>}
					</div>
				</div>

				{/* Product Info */}
				<div className="mb-4">
					<CardTitle className="text-xl leading-tight mb-2">
						{productData.name}
					</CardTitle>
					<CardDescription className="text-sm">
						{productData.description}
					</CardDescription>
				</div>

				<div className="flex items-center justify-between">
					<p className="text-2xl font-bold">{productData.price}</p>

					{onAddToCart && <Button onClick={onAddToCart}>Add to Cart</Button>}
				</div>
			</CardContent>
		</Card>
	);
}
