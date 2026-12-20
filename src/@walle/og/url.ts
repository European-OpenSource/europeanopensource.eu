import config from "@walle/config";
import { withBase } from "../utils/base-path";

/**
 * The URL an injected OG image is served at: `/og/default.png` for the site default,
 * `/og/<collection>/<id>.png` for a collection entry, matching `route.ts`'s
 * `/og/[...slug].png` pattern and its own `getStaticPaths`.
 */
export function ogImageUrl(collection?: string, id?: string): string {
  const segments = collection
    ? [collection, id].filter((s): s is string => Boolean(s))
    : ["default"];
  return withBase(`/og/${segments.join("/")}.png`, config.app.astro.basePath);
}

/** Whether `path` is one the `/og` route renders, as returned by {@link ogImageUrl}. */
export function isGeneratedOgImage(path: string): boolean {
  const og = config.app.seo?.ogImage;
  if (!og?.enabled || !path.endsWith(".png")) return false;
  const site = ogImageUrl();
  const root = site.slice(0, -"default.png".length);
  return path === site || (og.collections ?? []).some((c) => path.startsWith(`${root}${c}/`));
}
