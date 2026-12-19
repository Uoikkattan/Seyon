export interface ProductDescriptionInput {
  name: string;
  category: string;
  shortDescription?: string;
  colors?: string[];
  sizes?: string[];
  customizationInfo?: string;
  photoEvidence?: string[];
}

/**
 * Builds an editable description from facts the admin supplied or approved.
 * It deliberately avoids fabric, construction, fit, or availability claims.
 * This is a deterministic fallback because no AI provider is configured in
 * this project; it must not be presented as an AI-generated description.
 */
export function buildProductDescription(input: ProductDescriptionInput): string {
  const name = input.name.trim();
  const category = input.category.trim() || "SEYON design";
  const shortDescription = input.shortDescription?.trim();
  const colors = (input.colors ?? []).map((value) => value.trim()).filter(Boolean);
  const sizes = (input.sizes ?? []).map((value) => value.trim()).filter(Boolean);
  const customization = input.customizationInfo?.trim();
  const photoEvidence = (input.photoEvidence ?? []).map((value) => value.trim()).filter(Boolean);

  const paragraphs = [
    `${name} is a ${category.toLowerCase()} reference from SEYON Threadline Designs.`,
    shortDescription ? shortDescription.replace(/[.!?]?$/, ".") : "The description below is based on the details currently supplied for this catalogue entry.",
  ];

  if (photoEvidence.length > 0) {
    paragraphs.push(`Visible details recorded from the supplied photography: ${photoEvidence.join("; ")}.`);
  }
  if (colors.length > 0) paragraphs.push(`Recorded colour direction: ${colors.join(", ")}.`);
  if (sizes.length > 0) paragraphs.push(`Available sizing information: ${sizes.join(", ")}.`);
  if (customization) paragraphs.push(customization.replace(/[.!?]?$/, "."));

  return paragraphs.join(" ").slice(0, 5000);
}
