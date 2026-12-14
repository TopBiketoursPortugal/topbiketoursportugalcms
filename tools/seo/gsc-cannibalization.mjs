#!/usr/bin/env node
/**
 * Find keyword cannibalization in a Google Search Console query × page export.
 *
 * Input: a CSV with one row per (query, page) — and optionally country/date —
 * carrying clicks, impressions and position. The GSC web UI cannot export
 * query and page together; use the Search Analytics for Sheets add-on, Looker
 * Studio, or the Search Console API with dimensions [query, page].
 * Header names are matched loosely (Query/Top queries, Page/Landing page,
 * Clicks, Impressions, Position/Avg. position, Country, Date).
 *
 *   node tools/seo/gsc-cannibalization.mjs export.csv [--min-impr 5] [--min-share 0.1] [--out report.md]
 *
 * A query is flagged when two or more *distinct live URLs* each take at least
 * --min-share of its impressions. Rows for URLs that now redirect are folded
 * into their destination (and listed separately, since Google still showing a
 * redirected URL is its own signal). With a Date column it also reports
 * queries whose top URL flipped between months.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i === -1 ? dflt : args.splice(i, 2)[1];
};
const MIN_IMPR = Number(opt('--min-impr', 5));
const MIN_SHARE = Number(opt('--min-share', 0.1));
const OUT = opt('--out', null);
const file = args[0];
if (!file) {
  console.error(
    'usage: gsc-cannibalization.mjs export.csv [--min-impr N] [--min-share F] [--out report.md]'
  );
  process.exit(2);
}

// Keyword groups from the cannibalization map, with the URL meant to own each.
const GROUPS = [
  ['Douro Valley bike tour', /douro/, '/tours/bike-tours-douro-valley/'],
  [
    'Camino / Santiago',
    /camino|santiago|compostela|caminho/,
    '/tours/porto-santiago-compostela-bike-tour-coastal-way/'
  ],
  ['Porto to Lisbon', /lisbo|lisbon/, '/tours/porto-to-lisbon-bike-tour/'],
  [
    'Silver Coast / Coimbra',
    /silver coast|costa d[ae] prata|coimbra|aveiro|nazar|obidos|óbidos/,
    '/tours/atlantic-coast-to-lisbon-bike-tour/'
  ],
  [
    'Alentejo',
    /alentejo/,
    '/tours/biketour-in-alentejo-wine-country-and-castles/'
  ],
  [
    'Algarve / Vicentine',
    /algarve|vicentin/,
    '/tours/south-portugal-biketour/'
  ],
  [
    'Minho / North',
    /minho|north(ern)? portugal|norte/,
    '/tours/north-of-portugal-en/'
  ],
  // Porto queries that aren't really about a multi-day route out of Porto
  [
    'Porto day tours',
    /^(?!.*(lisbo|santiago|camino|compostela|coimbra|douro)).*\b(porto|oporto)\b/,
    '/bike-tours-porto-portugal/'
  ]
];

// ---- CSV ----------------------------------------------------------------
function parseCsv(text) {
  const rows = [];
  let row = [],
    f = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"';
        i++;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f);
      f = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else f += c;
  }
  row.push(f);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}
const raw = parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''));
const header = raw.shift().map((h) => h.trim().toLowerCase());
const col = (...names) =>
  header.findIndex((h) => names.some((n) => h === n || h.includes(n)));
const C = {
  query: col('query', 'queries'),
  page: col('page', 'landing page', 'url'),
  clicks: col('clicks'),
  impr: col('impressions'),
  pos: col('position'),
  country: col('country'),
  date: col('date', 'month')
};
for (const k of ['query', 'page', 'impr']) {
  if (C[k] === -1) {
    console.error(`missing column: ${k} (header: ${header.join(', ')})`);
    process.exit(2);
  }
}
const num = (s) => Number(String(s ?? '').replace(/[%,\s]/g, '')) || 0;

// ---- redirects ------------------------------------------------------------
const redirects = new Map();
for (const f of ['data/url-history.json', 'data/routing.json']) {
  // routing.json wins
  for (const r of JSON.parse(readFileSync(join(ROOT, f), 'utf8')).routes) {
    redirects.set(norm(r.from), norm(r.destination));
  }
}
function norm(u) {
  let p = u.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
  try {
    p = decodeURI(p);
  } catch {}
  if (!p.startsWith('/')) p = '/' + p;
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
  return p;
}
function resolve(p) {
  const seen = new Set();
  let cur = p;
  while (redirects.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    cur = redirects.get(cur);
  }
  // case-insensitive fallback (old capitalised blog URLs)
  if (cur === p) {
    for (const [from, to] of redirects)
      if (from.toLowerCase() === p.toLowerCase()) return to;
  }
  return cur;
}

// ---- aggregate ----------------------------------------------------------
const byQuery = new Map(); // query -> Map(livePath -> {impr, clicks, posW})
const redirectedHits = new Map(); // oldPath -> {to, impr, queries:Set}
const monthly = new Map(); // query -> Map(month -> Map(path -> impr))
let totalImpr = 0;
for (const r of raw) {
  const query = (r[C.query] || '').trim().toLowerCase();
  if (!query) continue;
  const path = norm(r[C.page] || '');
  const live = resolve(path);
  const impr = num(r[C.impr]);
  const clicks = C.clicks >= 0 ? num(r[C.clicks]) : 0;
  const pos = C.pos >= 0 ? num(r[C.pos]) : 0;
  totalImpr += impr;
  if (live !== path) {
    const h = redirectedHits.get(path) ?? {
      to: live,
      impr: 0,
      queries: new Set()
    };
    h.impr += impr;
    h.queries.add(query);
    redirectedHits.set(path, h);
  }
  const m = byQuery.get(query) ?? new Map();
  const e = m.get(live) ?? { impr: 0, clicks: 0, posW: 0 };
  e.impr += impr;
  e.clicks += clicks;
  e.posW += pos * impr;
  m.set(live, e);
  byQuery.set(query, m);
  if (C.date >= 0) {
    const month = String(r[C.date]).slice(0, 7);
    const mq = monthly.get(query) ?? new Map();
    const mm = mq.get(month) ?? new Map();
    mm.set(live, (mm.get(live) ?? 0) + impr);
    mq.set(month, mm);
    monthly.set(query, mq);
  }
}

// ---- report ---------------------------------------------------------------
const out = [];
const p = (s = '') => out.push(s);
const fmtPos = (e) => (e.impr ? (e.posW / e.impr).toFixed(1) : '–');
p(`# GSC cannibalization report`);
p();
p(
  `Source: \`${file}\` — ${raw.length} rows, ${byQuery.size} queries, ${totalImpr} impressions. ` +
    `Thresholds: ≥${MIN_IMPR} impressions per query, ≥${Math.round(MIN_SHARE * 100)}% share per URL.`
);
p();

const flagged = [];
for (const [q, pages] of byQuery) {
  const tot = [...pages.values()].reduce((a, e) => a + e.impr, 0);
  if (tot < MIN_IMPR) continue;
  const competing = [...pages.entries()]
    .filter(([, e]) => e.impr / tot >= MIN_SHARE)
    .sort((a, b) => b[1].impr - a[1].impr);
  if (competing.length >= 2) flagged.push({ q, tot, competing });
}
flagged.sort((a, b) => b.tot - a.tot);
p(`## Queries split across URLs (${flagged.length})`);
p();
if (!flagged.length) p('None at these thresholds.');
else {
  p('| Query | Impr. | URL | Share | Clicks | Pos |');
  p('|---|---:|---|---:|---:|---:|');
  for (const f of flagged) {
    f.competing.forEach(([u, e], i) =>
      p(
        `| ${i ? '' : f.q} | ${i ? '' : f.tot} | \`${u}\` | ${Math.round((e.impr / f.tot) * 100)}% | ${e.clicks} | ${fmtPos(e)} |`
      )
    );
  }
}
p();

// URL pairs that keep colliding — the actionable unit
const pairs = new Map();
for (const f of flagged) {
  const urls = f.competing.map(([u]) => u).sort();
  for (let i = 0; i < urls.length; i++)
    for (let j = i + 1; j < urls.length; j++) {
      const k = `${urls[i]}  ⇄  ${urls[j]}`;
      const e = pairs.get(k) ?? { n: 0, impr: 0 };
      e.n++;
      e.impr += f.tot;
      pairs.set(k, e);
    }
}
p(`## Colliding URL pairs`);
p();
if (!pairs.size) p('None.');
else {
  p('| Pair | Shared queries | Impr. on those queries |');
  p('|---|---:|---:|');
  for (const [k, e] of [...pairs].sort((a, b) => b[1].impr - a[1].impr))
    p(`| \`${k}\` | ${e.n} | ${e.impr} |`);
}
p();

if (C.date >= 0) {
  const flips = [];
  for (const [q, months] of monthly) {
    const tops = [...months.entries()]
      .sort()
      .map(([m, pg]) => [m, [...pg].sort((a, b) => b[1] - a[1])[0]]);
    const distinct = new Set(
      tops.filter(([, t]) => t[1] >= 2).map(([, t]) => t[0])
    );
    if (distinct.size >= 2) flips.push({ q, tops });
  }
  p(`## Top URL changed month to month (${flips.length})`);
  p();
  for (const f of flips)
    p(
      `- **${f.q}**: ` + f.tops.map(([m, t]) => `${m} \`${t[0]}\``).join(' → ')
    );
  p();
}

p(`## Keyword groups: intended owner vs. where impressions land`);
p();
p('| Group | Intended owner | Owner share | Top URLs (impr.) |');
p('|---|---|---:|---|');
for (const [name, re, owner] of GROUPS) {
  const agg = new Map();
  let tot = 0;
  for (const [q, pages] of byQuery) {
    if (!re.test(q)) continue;
    for (const [u, e] of pages) {
      agg.set(u, (agg.get(u) ?? 0) + e.impr);
      tot += e.impr;
    }
  }
  if (!tot) {
    p(`| ${name} | \`${owner}\` | – | no impressions |`);
    continue;
  }
  const top = [...agg]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([u, n]) => `\`${u}\` (${n})`)
    .join('<br>');
  p(
    `| ${name} | \`${owner}\` | ${Math.round(((agg.get(owner) ?? 0) / tot) * 100)}% | ${top} |`
  );
}
p();

p(`## Google still showing redirected URLs (${redirectedHits.size})`);
p();
if (!redirectedHits.size) p('None.');
else {
  p('| Old URL | Redirects to | Impr. | Queries |');
  p('|---|---|---:|---:|');
  for (const [u, h] of [...redirectedHits].sort(
    (a, b) => b[1].impr - a[1].impr
  ))
    p(`| \`${u}\` | \`${h.to}\` | ${h.impr} | ${h.queries.size} |`);
}
p();

const md = out.join('\n');
if (OUT) {
  writeFileSync(OUT, md);
  console.log(`wrote ${OUT}`);
} else console.log(md);
