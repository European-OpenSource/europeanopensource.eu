import type { PriceData } from "../../elements/price";

/**
 * Product shape rendered by ProductCard and reused for Product JSON-LD.
 * Mirrors schema.org Product/Offer so one object feeds both the visible
 * card and the structured data. Headless-commerce providers map their
 * payload onto this shape in the consumer site.
 */
export interface ProductData {
  name: string;
  description?: string;
  image: {
    src: ImageMetadata | string;
    alt: string;
  };
  price: PriceData;
  availability?: "in_stock" | "out_of_stock" | "preorder";
  badge?: {
    text: string;
    variant?: "primary" | "secondary";
  };
  /**
   * Product detail page URL
   */
  href: string;
}
