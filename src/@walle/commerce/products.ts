import { getCollection } from "astro:content";
import type { ShopifyProduct } from "./shopify";

/**
 * The `products` collection exists only with commerce on, so it is typed here rather than through
 * the site's generated content types, which do not know it when commerce is off.
 */
export async function getProducts(): Promise<ShopifyProduct[]> {
  const entries = (await getCollection("products" as never)) as { data: ShopifyProduct }[];
  return entries.map((e) => e.data);
}
