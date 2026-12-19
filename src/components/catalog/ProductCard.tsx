import Link from "next/link";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import { formatProductPrice, productDiscount, type CatalogProduct } from "@/data/catalog";

interface ProductCardProps {
  product: CatalogProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const primaryImage = product.images[0];
  const discount = productDiscount(product);

  return (
    <article className="group editorial-hover flex h-full min-w-0 flex-col border border-beige bg-white">
      <Link
        href={`/products/${product.slug}`}
        className="block shrink-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine"
        aria-label={`View ${product.name}`}
      >
        <div className="relative isolate overflow-hidden">
          <EditorialVisual
            src={primaryImage?.url}
            alt={primaryImage?.alt || product.name}
            motif={primaryImage?.motif || "blouse"}
            label={product.isSample ? "Sample Design Preview" : "Photography coming soon"}
            aspectClass="aspect-[4/5]"
            variant="beige"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-charcoal/50 via-charcoal/15 to-transparent px-4 py-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-ivory">
              View Silhouette
            </span>
            <span className="text-xs text-ivory" aria-hidden="true">
              →
            </span>
          </div>
        </div>

      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5">
        <Link href={`/products/${product.slug}`} className="block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-gold">
              <span>{product.categoryName}</span>
              <span className="text-charcoal-muted">{product.referenceCode}</span>
            </div>

            <h3 className="break-words font-serif text-2xl font-medium leading-[1.05] tracking-[-0.02em] text-charcoal transition-colors group-hover:text-wine sm:text-[1.75rem]">
              {product.name}
            </h3>

            <p className="line-clamp-2 text-xs leading-relaxed text-charcoal-muted">
              {product.shortDescription}
            </p>
          </div>
        </Link>

        <div className="flex min-w-0 items-center justify-between gap-3 border-t border-beige/80 pt-3.5">
            <span className="text-xs font-semibold tracking-[-0.01em] text-charcoal">
              {formatProductPrice(product)}
              {discount && (
                <>
                  {" "}<s className="font-normal text-charcoal-muted"><span className="sr-only">Original price </span>{discount.original}</s>
                  {discount.percent > 0 && <span className="text-wine"> {discount.percent}% off</span>}
                </>
              )}
              {product.stockStatus === "Out of Stock" && <span className="block text-wine">Out of Stock</span>}
            </span>

            <div className="flex items-center gap-1.5" aria-label="Available colours">
              {product.colors.slice(0, 3).map((color) => (
                <span
                  key={color.name}
                  title={color.name}
                  style={{ backgroundColor: color.hex }}
                  className="h-3.5 w-3.5 rounded-full border border-charcoal/25"
                />
              ))}
            </div>
        </div>
      </div>
    </article>
  );
}
