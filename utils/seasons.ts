/*
 * Season codes on multi-day tours.
 *
 * Pricing rows say "Single room supplement LS", and what LS means is written
 * in the tour's pricing notes (`afterPricing`) further down the page:
 *
 *   * LS - Low season: Nov 01 to Mar 25
 *   * RS – Zwischensaison: 26. März bis 25. Juni und 26. Sept. bis 31. Okt.
 *
 * Reading those lines lets the table put the name and dates beside each row,
 * so the reader no longer has to decode the table from a list underneath it.
 * Nothing here changes what editors write in the CMS.
 */
export type Season = { code: string; name: string; dates: string };

const SEASON_LINE =
  /^\s*[*-]\s+\**([A-Z]{2,3})\**\s*[-–—]\s*([^:\n]+?)\s*:\s*(.+?)\s*$/u;

export function parseSeasons(markdown = ''): Season[] {
  const seasons: Season[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(SEASON_LINE);
    if (!match) continue;
    const [, code, name, dates] = match;
    if (seasons.some((season) => season.code === code)) continue;
    seasons.push({
      code,
      name: name.replace(/\*+/g, '').trim(),
      dates: dates.replace(/\*+/g, '').trim()
    });
  }
  return seasons;
}

/** The pricing notes without the season list the table now carries. */
export function withoutSeasonLines(markdown = '', seasons: Season[]): string {
  if (seasons.length === 0) return markdown;
  const codes = new Set(seasons.map((season) => season.code));
  return markdown
    .split('\n')
    .filter((line) => {
      const match = line.match(SEASON_LINE);
      return !(match && codes.has(match[1]));
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

const codePattern = (code: string) =>
  new RegExp(`\\(?\\b${code}\\b\\)?`, 'u');

/**
 * "* Low Season (LS)"        → { title: "Low Season", dates: "Nov 01 to Mar 25" }
 * "Single room supplement LS" → { title: "Single room supplement · Low season", … }
 * Rows with no code come back unchanged.
 */
export function describeSeasonRow(
  title: string,
  seasons: Season[]
): { title: string; dates?: string } {
  const season = seasons.find((s) => codePattern(s.code).test(title));
  if (!season) return { title };
  const bare = title
    .replace(codePattern(season.code), '')
    .replace(/^[\s*•]+/u, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const namesSeason = bare
    .toLocaleLowerCase()
    .includes(season.name.toLocaleLowerCase());
  return {
    title: namesSeason || !bare ? bare || season.name : `${bare} · ${season.name}`,
    dates: season.dates
  };
}
