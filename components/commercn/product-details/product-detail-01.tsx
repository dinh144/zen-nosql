"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";

type ProductDetailOneProps = {
	productData: {
		name: string;
		description: string;
		category: string;
		price: string;
		originalPrice?: string;
		images: readonly string[];
		sizes?: readonly string[];
		stockMessage?: string;
	};
	onAddToCart?: (selection: { size?: string; quantity: number }) => void;
};

export function ProductDetailOne({ productData, onAddToCart }: ProductDetailOneProps) {
	const [imageIndex, setCurrentImageIndex] = useState(0);
	const currentImageIndex = Math.min(imageIndex, Math.max(0, productData.images.length - 1));
	const [size, setSelectedSize] = useState<string>();
	const selectedSize = size && productData.sizes?.includes(size) ? size : productData.sizes?.[0];
	const [quantity, setQuantity] = useState(1);

	const nextImage = () => {
		setCurrentImageIndex((prev) => (prev + 1) % productData.images.length);
	};

	const prevImage = () => {
		setCurrentImageIndex(
			(prev) =>
				(prev - 1 + productData.images.length) % productData.images.length,
		);
	};

	const incrementQuantity = () => setQuantity((prev) => prev + 1);
	const decrementQuantity = () => setQuantity((prev) => Math.max(1, prev - 1));

	return (
		<div className="w-full max-w-6xl mx-auto p-6 not-prose">
			<div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
				{/* Image Section */}
				<div className="flex gap-2">
					<div className="flex flex-col w-28 gap-2">
						{productData.images.map((image, index) => (
							<button
								key={index}
								onClick={() => setCurrentImageIndex(index)}
								className={cn(
									"aspect-square bg-gray-100 rounded-lg overflow-hidden border-2 transition-colors",
									currentImageIndex === index
										? "border-gray-900"
										: "border-transparent",
								)}
							>
								<img
									src={image}
									alt={`${productData.name} ${index + 1}`}
									className="w-full h-full object-cover"
								/>
							</button>
						))}
					</div>

					<div className="flex-1 relative aspect-[3/4] bg-gray-100 rounded-lg overflow-hidden">
						{productData.images.length > 0 && <img
							src={productData.images[currentImageIndex]}
							alt={productData.name}
							className="w-full h-full object-cover"
						/>}

						{/* Navigation Arrows */}
						{productData.images.length > 1 && <Button
							aria-label="Previous image"
							variant="outline"
							size="icon"
							className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/80 backdrop-blur-sm rounded-full"
							onClick={prevImage}
						>
							<ChevronLeft className="w-4 h-4" />
						</Button>}
						{productData.images.length > 1 && <Button
							aria-label="Next image"
							variant="outline"
							size="icon"
							className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/80 backdrop-blur-sm rounded-full"
							onClick={nextImage}
						>
							<ChevronRight className="w-4 h-4" />
						</Button>}
					</div>
				</div>

				{/* Product Info Section */}
				<div className="space-y-6">
					<div>
						<p className="text-muted-foreground mb-2">{productData.category}</p>
						<h1 className="text-3xl font-bold">{productData.name}</h1>
						<p className="text-muted-foreground">{productData.description}</p>
					</div>

					<div className="flex items-end gap-2">
						<p className="text-3xl font-bold">{productData.price}</p>
						{productData.originalPrice && <p className="text-muted-foreground font-medium text-2xl line-through">
							{productData.originalPrice}
						</p>}
					</div>

					{productData.sizes?.length ? <div>
						<h3 className="text-sm font-medium mb-2">Available Sizes:</h3>
						<div className="flex gap-2">
							{productData.sizes.map((size) => (
								<Button
									key={size}
									variant={selectedSize === size ? "default" : "outline"}
									size="sm"
									onClick={() => setSelectedSize(size)}
								>
									{size}
								</Button>
							))}
						</div>
					</div> : null}

					{productData.stockMessage && <p>{productData.stockMessage}</p>}
					{onAddToCart && <div className="flex items-center gap-4">
						<div className="flex items-center border border-gray-300 rounded-lg">
							<Button
								variant="ghost"
								size="icon"
								className="h-10 w-10 rounded-lg hover:bg-gray-100"
								aria-label="Decrease quantity"
								onClick={decrementQuantity}
							>
								<Minus className="w-4 h-4" />
							</Button>
							<span className="w-12 text-center font-medium">{quantity}</span>
							<Button
								variant="ghost"
								size="icon"
								className="h-10 w-10 rounded-lg hover:bg-gray-100"
								aria-label="Increase quantity"
								onClick={incrementQuantity}
							>
								<Plus className="w-4 h-4" />
							</Button>
						</div>
						<Button size="lg" onClick={() => onAddToCart({ size: selectedSize, quantity })}>Add to cart</Button>
					</div>}
				</div>
			</div>
		</div>
	);
}
