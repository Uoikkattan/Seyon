/**
 * The four policy pages. While POLICIES_ARE_DRAFT is true each page shows a draft notice,
 * asks search engines not to index it and stays out of the sitemap. Set it to false only
 * after the owner has replaced every <Confirm> marker in those pages with approved wording.
 */
export const POLICIES_ARE_DRAFT: boolean = true;

export const policyLinks = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Shipping Policy", href: "/shipping" },
  { label: "Returns & Refunds", href: "/returns" },
] as const;
