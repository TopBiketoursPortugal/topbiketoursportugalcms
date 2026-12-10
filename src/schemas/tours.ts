import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';

import { languageSchema } from './language';
import { publishedGlob } from 'src/schemas/published-glob';
import { seoSchema } from './seo';

// Schema for individual image objects
const imageSchema = z.object({
  src: z.string(),
  alt: z.string()
});

export const baseSchema = {
  id: z.string().uuid(),
  title: z.string(),
  subTitle: z.string().optional(),
  content: z.string().nullable().optional(),
  image: imageSchema.nullable().optional(),
  order: z.number().optional()
};

// Helper for the location field within itinerary
const locationSchema = z.object({
  lat: z.string().optional(),
  lng: z.string().optional(),
  country: z.enum(['pt', 'es']).optional().default('pt'),
  region: z.string().optional().default(''),
  city: z.string().optional()
});

// Helper for the price object within packages
const priceSchema = z.object({
  currency: z.enum(['EUR', 'USD']).default('EUR'),
  price: z.number().optional().nullable(),
  promo: z.number().optional().nullable(),
  bestValue: z.boolean().optional().nullable().default(false)
});

// Schema for the itinerary items
const itinerarySchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  location: locationSchema.optional()
});

// Schema for the packages
const tourPackageSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  price: priceSchema,
  popular: z.boolean().default(false),
  duration: z.coerce.string().default(''),
  // The WeTravel trip this package books. Set per package rather than guessed
  // from the title: "Guided Premium" is not the Guided trip, and a column
  // that opens the wrong checkout is worse than one that offers an enquiry.
  // Empty means the column's button is an enquiry.
  wetravelUuid: z.coerce.string().optional().nullable(),
  included: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
        included: z.boolean().default(false),
        info: z.string().default('')
      })
    )
    .optional()
    .nullable()
});

const groupSizeSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional()
});

const reviewSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  author: z
    .object({
      familyName: z.string().optional().nullable(),
      givenName: z.string(),
      country: z.string()
    })
    .optional(),
  travelerType: z
    .union([z.literal('Couple'), z.literal('Solo'), z.literal('Family')])
    .optional(),
  content: z.string(),
  title: z.string(),
  image: imageSchema.optional().nullable(),
  publishDate: z.date().optional(),
  rating: z.number().optional().default(5),
  source: z
    .object({
      name: z.string(),
      url: z.string().url().optional().nullable()
    })
    .optional()
    .nullable()
});

const faqsSchema = z.object({
  question: z.string(),
  answer: z.string()
});

const featureSchema = z.object({
  // align: z.enum(['center', 'left', 'right']).optional().default('center'),
  // imageAlign: z
  //   .string()
  //   .regex(/^(center|left|right) (center|top|bottom)$/)
  //   .optional()
  //   .default('center center'),
  bokunLink: z.string().url().optional().nullable(),
  bokunId: z.string().optional(),
  textcolor: z.enum(['white', 'black', 'custom']).optional().default('white'),
  subtitle: z.string().optional(),
  title: z.string(),
  image: z.string().refine((val) => val.startsWith('/src/assets/images/'), {
    message: "Image path must start with '/src/assets/images/'"
  }),
  bokunLinkText: z.string().optional().default('Book now')
});

// Main schema for the "tours" collection
const tourSchema = z.object({
  code: z.string(),
  path: z.string().optional().nullable(),
  language: languageSchema, // Assuming `languageField` is a string, adjust as necessary
  id: z.string().uuid(),
  title: z.string(),
  subTitle: z.string().optional(),
  content: z.string().nullable().optional(),
  image: imageSchema.nullable().optional(),
  order: z.number().optional(),
  description: z.string().optional(),
  // One line written for the tour card, used wherever the card is listed. Left
  // empty the card falls back to the opening of `content`, which is how the
  // same paragraph ended up as the dominant text on a region page, a day-tour
  // page, a tag page and a bike-type page simultaneously.
  cardSummary: z.string().max(160).optional(),
  afterPricing: z.string().optional().nullable(),
  packagesTitle: z.string().optional().nullable(),
  packages2: z.array(tourPackageSchema).optional().nullable(),
  packages2Title: z.string().optional().nullable(),
  packages3: z.array(tourPackageSchema).optional().nullable(),
  packages3Title: z.string().optional().nullable(),
  region: z.string().optional().default(''),
  // Further regions this tour cycles through, beyond `region`. `region` stays
  // the primary one and keeps owning the breadcrumb, the card label and
  // related-tour scoring, so those stay unambiguous. A point-to-point tour
  // belongs on both endpoint region pages: Porto to Lisbon was filed under
  // Porto/North only, so `/tours/regions/lisbon/` — the page meant to hold
  // "bike tours lisbon portugal" — never listed the one tour with Lisbon in
  // its name. Transfers do not count; a tour that is met at Lisbon airport and
  // driven to the Alentejo does not cycle in Lisbon.
  additionalRegions: z.array(z.string().uuid()).optional().default([]),
  template: z.string().optional().default('Layout.astro'),
  images: z.array(imageSchema).optional().nullable(),
  itinerary: z.array(itinerarySchema).optional(),
  packages: z.array(tourPackageSchema).optional(),
  seo: seoSchema.optional(),
  tags: z.array(z.string().uuid()).optional().default([]),
  riderLevels: z.array(z.string().uuid()).optional().default([]),
  bikeCategories: z.array(z.string().uuid()).optional().default([]),
  duration: z.coerce.string().optional().nullable(),
  distance: z.number().optional(),
  // Cumulative ascent for the whole route, in metres. Seven tours already
  // state this in their route-description prose; nothing read it, so no card,
  // table or schema could use it and eight weeks of drafts recorded it as
  // "not published anywhere on the site". It is the figure that actually
  // separates these weeks — the Camino Central Way is 243 km with 3,561 m of
  // climbing while the Silver Coast is 243 km and graded Easy — and no
  // competitor on any of these SERPs publishes it.
  //
  // Leave it unset where the route does not publish one. A missing figure
  // renders as "—" and is omitted from structured data; it is never inferred
  // from distance or grade. Where a tour publishes a figure for a *reduced*
  // option only (North of Portugal's 1,894 m describes its 152 km variant,
  // not the full 238 km route) this stays unset until the full-route number
  // exists.
  elevationGain: z.number().optional(),
  difficulty: z.number().min(1).max(5).optional(),
  skill: z.number().min(1).max(5).optional(),
  length: z.number().optional(),
  mapUrl: z.string().optional(),
  groupSize: groupSizeSchema.optional().nullable(),
  minAge: z.number().optional(),
  highlight: z.enum(['HotTrip', 'BestSeller', 'New']).optional(),
  content_blocks: z.array(z.any()).optional().nullable(),
  tourtype: z
    .enum(['CityTour', 'DayTour', 'PackageTour', 'WalkingTour'])
    .default('PackageTour'),
  reviews: z.array(reviewSchema).optional().default([]),
  faqs: z.array(faqsSchema).optional().default([]),
  relatedTours: z.array(z.string().uuid()).optional().default([]),
  feature: featureSchema.optional().nullable(),
  wetravel: z
    .object({
      uid: z.string().optional().default('2317568'),
      guidedUuid: z.string().optional().nullable(),
      selfGuidedUuid: z.string().optional().nullable()
    })
    .optional()
    .nullable(),
  closestAirport: z.string().optional().nullable(),
  // Day tours only. A visitor already in Porto decides in minutes on a phone,
  // so when, how long and where to meet lead the page instead of sitting in
  // the prose. All three are optional; an empty field prints nothing.
  startTimes: z.array(z.string()).optional().nullable(),
  durationHours: z.number().optional().nullable(),
  meetingPoint: z.string().optional().nullable(),
  hotelPickup: z.boolean().optional().nullable().default(false),
  isNewTour: z.boolean().optional().nullable().default(false)
});

export type TourSchema = z.infer<typeof tourSchema>;
export type TourPackageSchema = z.infer<typeof tourPackageSchema>;
export type ReviewSchema = z.infer<typeof reviewSchema>;
export const tourCollection = defineCollection({
  loader: publishedGlob({
    pattern: '**/*.md(x)?',
    base: './src/content/tours'
  }),
  schema: tourSchema
});
