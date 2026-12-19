import type { Metadata } from "next";
import { StyleStudioExperience } from "@/components/style-studio/StyleStudioExperience";
import { getCatalog } from "@/lib/catalog-source";

export const metadata: Metadata = {
  title: "Style Studio",
  description: "Discover a personal SEYON style through a considered, catalogue-led styling journey.",
};

export default async function StyleStudioPage() {
  const { products } = await getCatalog();
  return <StyleStudioExperience products={products} />;
}
