/*
 * Itinerary titles are free text authored in the CMS ("Day 2 - Porto -
 * Furadouro ( 47 KM)", "Day 7: São Pedro de Moel – Nazaré (29 Km) – praia do
 * norte"), so the structure is parsed out rather than stored. `\p{L}+` matches
 * the day word in any locale — Day / Dia / Tag / Jour / Día / Dag — and
 * anything that does not match this shape falls through with its title intact.
 *
 * Shared by the itinerary list and the tour facts strip, so the total distance
 * the page states at the top is the same one the itinerary adds up to.
 */
const DAY_PATTERN = /^\s*(\p{L}+)\s*\.?\s*(\d+)\s*[-–—:.]*\s*(.*)$/u;
const DISTANCE_PATTERN = /\(\s*(\d+(?:[.,]\d+)?)\s*km\s*\)/iu;

/*
 * Stage separators become an arrow. A hyphen only counts when it has a space
 * on both sides: unspaced hyphens belong to place names ("S. Miguel-o-Anjo",
 * "Póvoa-de-Varzim") and used to be split into "S. Miguel → O → Anjo". En and
 * em dashes are never part of a name, so they count spaced or not.
 */
const SEPARATOR_PATTERN = /\s+-\s+|\s*[–—]\s*/gu;

export type ItineraryDay = {
  dayNumber: number;
  label: string;
  distance: number | null;
  description: string;
  matched: boolean;
};

export function parseItinerary(
  itinerary: { title?: string; description?: string }[] = []
): ItineraryDay[] {
  return itinerary.map(({ title = '', description = '' }, index) => {
    const match = title.match(DAY_PATTERN);
    const dayNumber = match ? Number(match[2]) : index + 1;
    let rest = match ? match[3] : title;

    const distanceMatch = rest.match(DISTANCE_PATTERN);
    const distance = distanceMatch
      ? Number(distanceMatch[1].replace(',', '.'))
      : null;
    if (distanceMatch) rest = rest.replace(DISTANCE_PATTERN, '');

    const label = rest
      .replace(SEPARATOR_PATTERN, ' → ')
      .replace(/\s{2,}/gu, ' ')
      .replace(/^[\s→]+|[\s→]+$/gu, '')
      .trim();

    return {
      dayNumber,
      label: label || title.trim(),
      distance,
      description: description?.trim() ?? '',
      matched: Boolean(match)
    };
  });
}

export function totalItineraryDistance(days: ItineraryDay[]): number {
  return Math.round(days.reduce((sum, day) => sum + (day.distance ?? 0), 0));
}
