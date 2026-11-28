import { publishedGlob } from 'src/schemas/published-glob';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { languageSchema, languageCodes } from 'src/schemas/language';
import { postTagsCollection } from 'src/schemas/blog-tags';
import { seoSchema } from 'src/schemas/seo';
import { teamCollection } from 'src/schemas/team';
import { testimonialCollection } from 'src/schemas/testimonal';
import { tourRegionsCollection } from 'src/schemas/tour-regions';
import { tourTagsCollection } from 'src/schemas/tour-tags';
import { tourRiderLevelsCollection } from 'src/schemas/tour-rider-levels';
import { bikeCategoriesCollection } from 'src/schemas/bike-categories';
import { bikesCollection } from 'src/schemas/bikes';
import { tourCollection } from 'src/schemas/tours';

const blogCollection = defineCollection({
  loader: publishedGlob({
    pattern: '**/*.{md,mdx}',
    base: './src/content/blog'
  }),
  schema: z.object({
    id: z.string().uuid(),
    path: z.string().optional().nullable(),
    date: z.string().or(z.date()),
    title: z.string(),
    tags: z.array(z.string().uuid()).optional().default([]),
    author: z.string().optional().nullable(),
    thumb_image_path: z.string(),
    thumb_image_alt: z.string(),
    language: languageSchema,
    relatedPosts: z.array(z.string().uuid()).optional().default([]),
    // Tours this article actually discusses. Rendered under the post, and the
    // only structured way to link a post to a tour — 38 posts covered these
    // routes in prose while linking none of them.
    relatedTours: z.array(z.string().uuid()).optional().default([]),
    image: z.object({
      src: z.string(),
      alt: z.string()
    }),
    seo: seoSchema
  })
});

const pageSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  language: languageSchema,
  template: z.string().optional().nullable(),
  path: z.string().optional().nullable(),
  content_blocks: z.array(z.any()),
  content_blocks_after: z.array(z.any()).optional().nullable(),
  seo: seoSchema,
  showPageTitle: z.boolean().optional().default(false),
  // Breadcrumb ancestors between Home and this page. Every generic page was
  // rendered as `Home → <title>`, which asserts that each one is a depth-1
  // leaf with no parent — including destination pages that are really
  // children of a region hub, and whose tours already breadcrumb up to that
  // hub. The `'tours'` shorthand resolves through `getToursCrumb` so the
  // translated label and the tours URL stay defined in one place.
  breadcrumb_parents: z
    .array(
      z.union([
        z.literal('tours'),
        z.object({ name: z.string(), url: z.string() })
      ])
    )
    .optional()
    .default([]),
  // Tours this page sells. A standalone page is not a taxonomy term, so
  // nothing can infer its inventory the way the region and tag templates do
  // from `region`/`tags` — but a commercial page that lists tours in prose
  // still needs them in structured data and in an `ItemList`. Set this to the
  // tours the page's own copy describes, in the order the copy describes them.
  // `/bike-tours-porto-portugal/` is the case it exists for: its six day
  // tours are compared in a table rather than rendered as a card grid, so
  // without this the page would publish six prices to readers and none to a
  // crawler.
  tours: z.array(z.string().uuid()).optional().default([])
});

const featuredPostSchema = z.object({
  main_feature: z.string().uuid().optional().nullable(),
  feature_list: z.array(z.string().uuid()).optional().nullable()
});

export type FeaturedPost = z.infer<typeof featuredPostSchema>;

const paginatedCollectionSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  language: languageSchema,
  template: z.string().optional().nullable(),
  path: z.string().optional().nullable(),
  page_size: z.number().positive(),
  featured_posts: featuredPostSchema,
  showPageTitle: z.boolean().optional().default(false),
  seo: seoSchema
});

const pagesCollection = defineCollection({
  loader: publishedGlob({
    // One folder per non-default language, no deeper — a stray subfolder
    // must not turn into a page.
    pattern: [
      './*.{md,mdx}',
      ...languageCodes.filter((l) => l !== 'en').map((l) => `./${l}/*.{md,mdx}`)
    ],
    base: './src/content/pages'
  }),
  schema: z.union([paginatedCollectionSchema, pageSchema])
});

export const collections = {
  blog: blogCollection,
  postTags: postTagsCollection,
  pages: pagesCollection,
  tours: tourCollection,
  tourTags: tourTagsCollection,
  tourRiderLevels: tourRiderLevelsCollection,
  tourRegions: tourRegionsCollection,
  team: teamCollection,
  testimonials: testimonialCollection,
  bikeCategories: bikeCategoriesCollection,
  bikes: bikesCollection
};
