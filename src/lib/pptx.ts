import "server-only";
import PptxGenJS from "pptxgenjs";
import type { SummaryStored, SummaryTable } from "@/lib/ai/schemas";
import { DICTS, isRtl, type Locale } from "@/lib/i18n/dict";

/**
 * Présentation PowerPoint (16:9) d'un résumé, prête à projeter :
 * titre, vue d'ensemble, notions, définitions, tableaux, points à retenir, limites du cours.
 * Le contenu long est réparti sur plusieurs diapositives (« suite ») au lieu de déborder.
 */
const BLUE = "1D4ED8", DARK = "0F172A", SOFT = "EFF6FF", GREY = "475569", AMBER = "92400E";
const W = 13.333, H = 7.5, M = 0.6; // pouces (16:9)

type Block = { head?: string; body: string };

/** Répartit des blocs de texte en pages d'au plus `maxChars` caractères et `maxItems` blocs. */
export function paginate<T>(items: T[], size: (x: T) => number, maxChars: number, maxItems: number): T[][] {
  const pages: T[][] = [];
  let cur: T[] = [], n = 0;
  for (const it of items) {
    const s = size(it);
    if (cur.length && (n + s > maxChars || cur.length >= maxItems)) { pages.push(cur); cur = []; n = 0; }
    cur.push(it); n += s;
  }
  if (cur.length) pages.push(cur);
  return pages;
}

export async function summaryToPptx(s: SummaryStored, locale: Locale, courseTitle: string): Promise<Buffer> {
  const t = DICTS[locale];
  const rtl = isRtl(locale);
  const align = rtl ? "right" : "left";
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.rtlMode = rtl;
  pptx.author = "ScolarIA";
  pptx.title = s.title || courseTitle;
  pptx.defineSlideMaster({
    title: "SM",
    background: { color: "FFFFFF" },
    objects: [
      { rect: { x: 0, y: 0, w: W, h: 0.12, fill: { color: BLUE } } },
      { text: { text: "ScolarIA", options: { x: M, y: H - 0.45, w: 3, h: 0.3, fontSize: 10, color: BLUE, bold: true, align: rtl ? "right" : "left" } } },
    ],
    slideNumber: { x: rtl ? M : W - M - 0.6, y: H - 0.45, w: 0.6, h: 0.3, fontSize: 10, color: GREY },
  });

  const heading = (slide: PptxGenJS.Slide, title: string, more = false) =>
    slide.addText(more ? `${title} (${t.sum.slideMore})` : title, { x: M, y: 0.35, w: W - 2 * M, h: 0.8, fontSize: 28, bold: true, color: BLUE, align, rtlMode: rtl, fit: "shrink" });

  const blocksSlides = (title: string, blocks: Block[], maxChars = 520, maxItems = 3, bodySize = 20) => {
    paginate(blocks, (b) => (b.head?.length ?? 0) + b.body.length + 60, maxChars, maxItems).forEach((page, i) => {
      const slide = pptx.addSlide({ masterName: "SM" });
      heading(slide, title, i > 0);
      const runs: PptxGenJS.TextProps[] = [];
      page.forEach((b, j) => {
        const last = j === page.length - 1;
        if (b.head) runs.push({ text: b.head, options: { bold: true, color: DARK, fontSize: bodySize + 2, breakLine: true } });
        runs.push({ text: b.body, options: { color: GREY, fontSize: bodySize, breakLine: !last, paraSpaceAfter: last ? 0 : 14 } });
      });
      slide.addText(runs, { x: M, y: 1.3, w: W - 2 * M, h: H - 2.0, valign: "top", align, rtlMode: rtl, fit: "shrink" });
    });
  };

  const bulletSlides = (title: string, items: string[], color = GREY) => {
    paginate(items, (x) => x.length + 40, 600, 6).forEach((page, i) => {
      const slide = pptx.addSlide({ masterName: "SM" });
      heading(slide, title, i > 0);
      slide.addText(page.map((x, j) => ({ text: x, options: { bullet: true, breakLine: j < page.length - 1, paraSpaceAfter: 10 } })), {
        x: M, y: 1.3, w: W - 2 * M, h: H - 2.0, valign: "top", fontSize: 20, color, align, rtlMode: rtl, fit: "shrink",
      });
    });
  };

  const tableSlides = (tb: SummaryTable) => {
    const cols = Math.max(tb.headers.length, ...tb.rows.map((r) => r.length), 1);
    const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => r[i] ?? "");
    const header = pad(tb.headers).map((h) => ({ text: h, options: { bold: true, color: "FFFFFF", fill: { color: BLUE } } }));
    const longest = Math.max(...tb.rows.flat().map((c) => c.length), 10);
    const perSlide = longest > 60 ? 5 : longest > 30 ? 7 : 10;
    const fontSize = cols > 5 ? 12 : cols > 3 ? 14 : 16;
    let explained = false;
    for (let i = 0; i < Math.max(1, tb.rows.length); i += perSlide) {
      const slide = pptx.addSlide({ masterName: "SM" });
      const n = tb.rows.slice(i, i + perSlide).length;
      // explication sous le tableau quand elle tient sur la dernière diapositive
      if (i + perSlide >= tb.rows.length && tb.explanation && n <= 6 && longest <= 40 && tb.explanation.length <= 380) {
        slide.addText(tb.explanation, { x: M, y: H - 2.35, w: W - 2 * M, h: 1.7, fontSize: 17, color: GREY, valign: "top", align, rtlMode: rtl, fit: "shrink" });
        explained = true;
      }
      heading(slide, tb.title || t.sum.tables, i > 0);
      const body = tb.rows.slice(i, i + perSlide).map((r, k) => pad(r).map((c) => ({ text: c, options: { fill: { color: k % 2 ? "FFFFFF" : SOFT } } })));
      const rows = rtl ? [header, ...body].map((r) => [...r].reverse()) : [header, ...body];
      slide.addTable(rows, { x: M, y: 1.3, w: W - 2 * M, fontSize, color: DARK, border: { type: "solid", pt: 0.5, color: "CBD5E1" }, align, valign: "middle", margin: 0.08 });
    }
    if (tb.explanation && !explained) blocksSlides(tb.title || t.sum.tables, [{ body: tb.explanation }]);
  };

  // 1. Titre
  const cover = pptx.addSlide();
  cover.background = { color: BLUE };
  cover.addText(s.title || courseTitle, { x: M, y: 2.2, w: W - 2 * M, h: 1.8, fontSize: 40, bold: true, color: "FFFFFF", align, rtlMode: rtl, fit: "shrink" });
  cover.addText(`${t.sum.slideSummary} · ScolarIA`, { x: M, y: 4.1, w: W - 2 * M, h: 0.6, fontSize: 20, color: "DBEAFE", align, rtlMode: rtl });
  cover.addText(t.slogan, { x: M, y: H - 1.1, w: W - 2 * M, h: 0.5, fontSize: 14, italic: true, color: "BFDBFE", align, rtlMode: rtl });

  // 2. Contenu
  blocksSlides(t.sum.overview, [{ body: s.overview }], 900, 1, 22);
  if (s.essentials.length) blocksSlides(t.sum.essentials, s.essentials.map((e) => ({ head: e.concept, body: e.explanation })));
  if (s.definitions.length) blocksSlides(t.sum.definitions, s.definitions.map((d) => ({ head: d.term, body: d.definition })));
  for (const tb of s.tables ?? []) tableSlides(tb);
  if (s.key_points.length) bulletSlides(t.sum.keyPoints, s.key_points);
  if (s.gaps.length) bulletSlides(t.sum.gaps, s.gaps, AMBER);

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

/** Nom de fichier sûr pour l'en-tête Content-Disposition. */
export function pptxFileName(title: string) {
  const base = title.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
  return `${base || "resume"}-ScolarIA.pptx`;
}
