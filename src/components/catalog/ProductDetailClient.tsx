"use client";

import { useSettings } from "@/context/SettingsContext";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductCard } from "@/components/catalog/ProductCard";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import { normalizeQuantity, useCart } from "@/context/CartContext";
import {
  formatProductPrice,
  productDiscount,
  type CatalogProduct,
} from "@/data/catalog";
import {
  buildProductWhatsAppMessage,
  buildWhatsAppUrl,
  siteConfig,
} from "@/lib/site-config";

interface ProductDetailClientProps {
  product: CatalogProduct;
  relatedProducts: CatalogProduct[];
}

export function ProductDetailClient({
  product,
  relatedProducts,
}: ProductDetailClientProps) {
  const { addItem } = useCart();
  const settings = useSettings();
  const router = useRouter();
  const discount = productDiscount(product);

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState(product.sizes[0] || "Custom Fit");
  const [selectedColor, setSelectedColor] = useState(
    product.colors[0] || { name: "Studio Ivory", hex: "#F7F2E9" }
  );
  const [quantity, setQuantity] = useState(1);
  const [customizationNote, setCustomizationNote] = useState("");
  const [addedFeedback, setAddedFeedback] = useState(false);

  const activeImage = product.images[activeImageIndex] || product.images[0];

  const productUrl = siteConfig.siteUrl
    ? `${siteConfig.siteUrl}/products/${product.slug}`
    : `/products/${product.slug}`;

  const whatsappMessage = buildProductWhatsAppMessage({
    productName: product.name,
    referenceCode: product.referenceCode,
    selectedSize,
    selectedColor: selectedColor.name,
    enquiryNote: customizationNote,
    productUrl,
  });

  const whatsappUrl = buildWhatsAppUrl(whatsappMessage, settings.whatsappNumber);

  const isOutOfStock = product.stockStatus === "Out of Stock";

  const putInBag = (replaceQuantity: boolean) => {
    if (isOutOfStock) return false;
    addItem({
      productId: product.id,
      slug: product.slug,
      referenceCode: product.referenceCode,
      name: product.name,
      categoryName: product.categoryName,
      priceInr: product.priceInr,
      priceNote: product.priceNote,
      size: selectedSize,
      colorName: selectedColor.name,
      colorHex: selectedColor.hex,
      quantity: normalizeQuantity(quantity),
      customizationNote,
      motif: activeImage?.motif || "blouse",
      imageUrl: activeImage?.url || null,
    }, { replaceQuantity });
    return true;
  };

  const handleAddToCart = () => {
    if (putInBag(false)) setAddedFeedback(true);
  };

  // Checkout requires sign-in and re-checks price and stock on the server.
  const handleBuyNow = () => {
    if (putInBag(true)) router.push("/checkout");
  };

  return (
    <div className="bg-ivory">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-charcoal-muted">
          <Link href="/" className="hover:text-wine transition-colors">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/collections" className="hover:text-wine transition-colors">
            Collections
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/collections?category=${product.categorySlug}`}
            className="hover:text-wine transition-colors"
          >
            {product.categoryName}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-charcoal font-medium">{product.name}</span>
        </nav>

        {/* Main 2-Column Product Showcase */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left: Product Image Gallery */}
          <div className="lg:col-span-6 space-y-4">
            <div className="border border-gold/40 bg-white p-3 shadow-[0_20px_60px_-45px_rgba(55,31,40,.55)] sm:p-4">
              <EditorialVisual
                src={activeImage?.url}
                alt={activeImage?.alt || product.name}
                motif={activeImage?.motif || "blouse"}
                label={activeImage?.caption || (product.isSample ? "Sample Gallery Frame" : "Photography coming soon")}
                aspectClass="aspect-[4/5]"
                variant="beige"
              />
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {product.images.map((img, idx) => {
                  const isCurrent = idx === activeImageIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      aria-label={`View image ${idx + 1}: ${img.caption}`}
                      className={`border p-1.5 transition-all cursor-pointer ${
                        isCurrent
                          ? "border-wine bg-white ring-1 ring-wine"
                          : "border-beige bg-ivory-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <EditorialVisual
                        src={img.url}
                        alt={img.alt}
                        motif={img.motif}
                        label={`0${idx + 1}`}
                        aspectClass="aspect-[4/5]"
                        variant="ivory"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Product Specifications & Controls */}
          <div className="lg:col-span-6 space-y-6 lg:pt-4">
            <div className="space-y-3 border-b border-beige pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/collections?category=${product.categorySlug}`}
                  className="editorial-label hover:text-wine"
                >
                  {product.categoryName}
                </Link>
                {product.isSample && (
                  <span className="border border-wine/25 bg-ivory-soft px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-wine">
                    Sample Catalogue Item
                  </span>
                )}
              </div>

              <h1 className="font-serif text-4xl font-normal leading-[.95] tracking-[-0.025em] text-charcoal sm:text-5xl lg:text-[4.25rem]">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-4 text-xs text-charcoal-muted">
                <span>Ref: {product.referenceCode}</span>
                <span>&bull;</span>
                <span className="font-medium text-charcoal">
                  {product.stockStatus}
                </span>
              </div>

              <p className="flex flex-wrap items-baseline gap-3 pt-2 font-sans text-2xl font-semibold tracking-[-0.02em] text-wine">
                <span>{formatProductPrice(product)}</span>
                {discount && (
                  <>
                    <s className="text-lg text-charcoal-muted"><span className="sr-only">Original price </span>{discount.original}</s>
                    {discount.percent > 0 && <span className="font-sans text-sm font-medium">{discount.percent}% off</span>}
                  </>
                )}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-charcoal-muted sm:text-base">
              {product.description}
            </p>

            {/* Size Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium uppercase tracking-[0.2em] text-charcoal">
                  Available Sizes
                </span>
                <span className="text-charcoal-muted">Selected: {selectedSize}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setSelectedSize(size);
                        setAddedFeedback(false);
                      }}
                      className={`px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                        active
                          ? "bg-wine text-ivory"
                          : "border border-beige bg-white text-charcoal hover:border-wine"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Colour Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium uppercase tracking-[0.2em] text-charcoal">
                  Available Colours
                </span>
                <span className="text-charcoal-muted">
                  Selected: {selectedColor.name}
                </span>
              </div>
              <div className="flex flex-wrap gap-3">
                {product.colors.map((color) => {
                  const active = selectedColor.name === color.name;
                  return (
                    <button
                      key={color.name}
                      type="button"
                      onClick={() => {
                        setSelectedColor(color);
                        setAddedFeedback(false);
                      }}
                      className={`inline-flex items-center gap-2 border px-3 py-2 text-xs transition-colors cursor-pointer ${
                        active
                          ? "border-wine bg-ivory-soft text-wine font-medium"
                          : "border-beige bg-white text-charcoal hover:border-wine/50"
                      }`}
                    >
                      <span
                        style={{ backgroundColor: color.hex }}
                        className="h-3.5 w-3.5 rounded-full border border-charcoal/25"
                      />
                      <span>{color.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Customisation / Enquiry Note */}
            <div className="space-y-2">
              <label
                htmlFor="product-custom-note"
                className="block text-xs font-medium uppercase tracking-[0.2em] text-charcoal"
              >
                Customisation / Enquiry Note (Optional)
              </label>
              <textarea
                id="product-custom-note"
                rows={2}
                value={customizationNote}
                onChange={(e) => setCustomizationNote(e.target.value)}
                placeholder="e.g., Elbow-length sleeves, saree colour matching, neckline depth..."
                className="w-full border border-beige bg-white px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-muted/65 focus:border-wine focus:outline-none"
              />
            </div>

            {/* Quantity & Primary Actions */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-stretch gap-3">
                {/* Quantity Selector */}
                <div className="inline-flex items-center border border-beige bg-white">
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => normalizeQuantity(q - 1))}
                    aria-label="Decrease quantity"
                    className="h-12 w-11 text-lg text-charcoal hover:bg-ivory-soft disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    &minus;
                  </button>
                  <span
                    aria-label="Quantity"
                    className="w-10 text-center text-sm font-medium text-charcoal"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity >= 99}
                    onClick={() => setQuantity((q) => normalizeQuantity(q + 1))}
                    aria-label="Increase quantity"
                    className="h-12 w-11 text-lg text-charcoal hover:bg-ivory-soft disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    +
                  </button>
                </div>

                {/* Add to Cart */}
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={handleAddToCart}
                  className="flex-1 min-w-[190px] bg-wine px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep disabled:bg-beige disabled:text-charcoal-muted disabled:cursor-not-allowed cursor-pointer"
                >
                  {isOutOfStock ? "Out of Stock" : "Add to Shopping Bag"}
                </button>
                {!isOutOfStock && !product.isSample && product.priceInr !== null && (
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="flex-1 min-w-[150px] border border-charcoal bg-charcoal px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep cursor-pointer"
                  >
                    Buy Now
                  </button>
                )}
              </div>

              {/* WhatsApp Enquiry Button */}
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 border border-wine bg-ivory-soft px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-wine hover:text-ivory"
                >
                  <span>Enquire on WhatsApp with Selection</span>
                  <span aria-hidden="true">↗</span>
                </a>
              ) : (
                <Link
                  href="/contact"
                  className="flex w-full items-center justify-center gap-2 border border-wine bg-ivory-soft px-6 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-wine hover:text-ivory"
                >
                  Ask about this design
                </Link>
              )}

              {addedFeedback && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 border border-wine/30 bg-white px-4 py-3 text-xs text-charcoal"
                >
                  <span>
                    Added <strong>{quantity}</strong> &times; {product.name} ({selectedSize},{" "}
                    {selectedColor.name}) to your Shopping Bag.
                  </span>
                  <Link
                    href="/cart"
                    className="font-semibold uppercase tracking-[0.18em] text-wine underline underline-offset-4"
                  >
                    View Bag →
                  </Link>
                </div>
              )}
            </div>

            {/* Customisation Information */}
            <div className="border border-beige bg-ivory-soft p-5 space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
                Sewing Lab Customisation Information
              </p>
              <p className="text-xs leading-relaxed text-charcoal-muted sm:text-sm">
                {product.customizationInfo}
              </p>
              <Link
                href="/custom-stitching"
                className="inline-block pt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-wine underline underline-offset-4"
              >
                Submit full custom measurements →
              </Link>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section
            aria-labelledby="related-products-heading"
            className="mt-16 border-t border-beige pt-14"
          >
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">
                  Continue Exploring
                </p>
                <h2
                  id="related-products-heading"
                  className="mt-1 font-serif text-3xl text-charcoal"
                >
                  {product.isSample ? "Related Silhouettes (Sample)" : "Related Designs"}
                </h2>
              </div>
              <Link
                href="/collections"
                className="text-xs font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4"
              >
                All Collections →
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProducts.map((related) => (
                <ProductCard key={related.id} product={related} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
