// PDF avec tableau → résumé lisible (tableau remis au propre, sans valeur inventée) ; PowerPoint ; arabe (RTL) ; invitation à mettre à jour l'appli 2.0.
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");
const JSZip = require("jszip");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const fx = (f) => path.join(__dirname, "..", "fixtures", f);
const vis = (l) => l.waitFor({ timeout: 15000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR", acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  await page.goto(BASE + "/signup");
  await page.fill("#email", `feat-${Date.now()}@test.local`);
  await page.fill("#password", "motdepasse-123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  console.log("PDF avec tableau");
  await page.goto(BASE + "/courses/new");
  await page.getByRole("button", { name: "Importer un PDF" }).click();
  await page.setInputFiles("input[type=file]", fx("cours-tableau.pdf"));
  await page.click("button[type=submit]");
  await page.waitForURL(/\/courses\/[0-9a-f-]{36}$/, { timeout: 30000 });
  const courseUrl = page.url();
  assert(await vis(page.getByText("Congo (Léopoldville) | 30 juin 1960 | Belgique | Patrice Lumumba")), "cellules du tableau séparées à l'extraction (plus de texte collé ambigu)");

  await page.goto(courseUrl + "/summary");
  await page.getByRole("button", { name: "Générer" }).click();
  const table = page.getByTestId("summary-table");
  assert(await vis(table), "tableau remis au propre dans le résumé");
  assert(await vis(table.getByText("Patrice Lumumba").first()), "valeurs du cours affichées");
  assert(!(await page.getByText("Valeur inventée").count()), "ligne absente du cours écartée (aucune valeur inventée)");
  assert(await vis(table.getByText("Belgique").first()) && (await table.locator("dl").count()) === 6, "téléphone : une carte lisible par ligne (6 lignes)");
  assert(await noSideScroll(), "aucun glissement de côté avec le tableau");
  await page.screenshot({ path: `${SHOTS}/90-tableau-resume.png`, fullPage: true });

  console.log("PowerPoint");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("pptx").click()]);
  assert(/\.pptx$/.test(dl.suggestedFilename()), `fichier téléchargé : ${dl.suggestedFilename()}`);
  const file = path.join(SHOTS, "resume.pptx");
  await dl.saveAs(file);
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  const all = (await Promise.all(slides.map((f) => zip.file(f).async("string")))).join("\n");
  assert(slides.length >= 6, `présentation de ${slides.length} diapositives`);
  assert(all.includes("Vue d&apos;ensemble") || all.includes("Vue d'ensemble"), "diapositive « Vue d'ensemble »");
  assert(all.includes("Patrice Lumumba") && all.includes("<a:tbl>"), "le tableau du cours est un vrai tableau PowerPoint");
  assert(!all.includes("Valeur inventée"), "aucune valeur inventée dans la présentation");
  const other = await page.request.get(BASE + "/api/summaries/00000000-0000-4000-8000-000000000000/pptx");
  assert(other.status() === 404, "résumé d'un autre / inexistant : refusé");

  console.log("Arabe");
  await page.goto(BASE + "/dashboard");
  await page.getByRole("button", { name: "العربية" }).first().click();
  await page.waitForFunction(() => document.documentElement.dir === "rtl", null, { timeout: 15000 });
  assert(await page.evaluate(() => document.documentElement.lang === "ar"), "page en arabe, de droite à gauche");
  assert(await vis(page.getByText("ماذا تريد أن تراجع اليوم؟")), "textes traduits");
  for (const u of ["/dashboard", courseUrl + "/summary", courseUrl + "/tutor", "/premium", "/profile", "/history"]) {
    await page.goto(u.startsWith("http") ? u : BASE + u);
    await page.waitForTimeout(300);
    assert(await noSideScroll(), `arabe ${u.replace(BASE, "").replace(/[0-9a-f-]{36}/, "…")} : pas de glissement de côté`);
  }
  await page.goto(courseUrl + "/summary");
  await page.screenshot({ path: `${SHOTS}/91-arabe-resume.png` });
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByTestId("pptx").click()]);
  const zip2 = await JSZip.loadAsync(fs.readFileSync(await dl2.path()));
  const s1 = await zip2.file("ppt/slides/slide2.xml").async("string");
  assert(s1.includes("نظرة عامة") && s1.includes('rtl="1"'), "PowerPoint en arabe, de droite à gauche");
  await page.goto(BASE + "/profile");
  await page.locator("#lang").selectOption("fr");
  await page.getByRole("button", { name: "حفظ" }).first().click();
  await page.waitForFunction(() => document.documentElement.dir === "ltr", null, { timeout: 15000 });
  assert(true, "retour au français depuis le profil");

  console.log("Application Android 2.0 → invitation à mettre à jour");
  for (const [ua, expect] of [["ScolarIAApp/2", true], ["ScolarIAApp/2.1", false]]) {
    const c = await browser.newContext({ ...devices["Pixel 7"], userAgent: devices["Pixel 7"].userAgent + " " + ua, storageState: await ctx.storageState() });
    const p = await c.newPage();
    await p.goto(BASE + "/dashboard");
    await p.waitForTimeout(800);
    const shown = (await p.getByTestId("app-update").count()) > 0;
    assert(shown === expect, `${ua} : invitation ${expect ? "affichée" : "absente"}`);
    if (expect) {
      const btn = p.getByTestId("app-update-btn");
      const href = await btn.getAttribute("href");
      assert(href.startsWith("googlechrome://navigate?url=") && decodeURIComponent(href).includes("https://studymate-rw.vercel.app/download/ScolarIA.apk"), "le bouton ouvre le téléchargement dans Chrome, hors du domaine lié à l'application");
      // Ici Chrome ne s'ouvre pas (la page reste visible) : la marche à suivre manuelle doit apparaître.
      await p.evaluate(() => document.querySelector('[data-testid="app-update-btn"]').addEventListener("click", (e) => e.preventDefault()));
      await btn.click();
      await p.getByTestId("app-update-manual").waitFor({ timeout: 5000 });
      assert((await p.getByTestId("app-update-manual").textContent()).includes("/apk"), "adresse courte /apk affichée si Chrome ne s'ouvre pas");
      const r = await p.request.get(BASE + "/apk", { maxRedirects: 0 });
      assert([307, 308].includes(r.status()) && r.headers()["location"].endsWith("/download/ScolarIA.apk"), "/apk redirige vers l'APK");
    }
    await c.close();
  }

  console.log("Onglets : pas de barre de chargement en haut, onglet allumé tout de suite");
  await page.goto(courseUrl);
  await page.evaluate(() => {
    window.__bars = 0;
    new MutationObserver(() => {
      for (const el of document.body.querySelectorAll("body > div, body > span"))
        if (getComputedStyle(el).position === "fixed" && el.getBoundingClientRect().top <= 1 && el.getBoundingClientRect().height <= 6 && el.getBoundingClientRect().width > 0) window.__bars++;
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await page.getByRole("link", { name: /Quiz/ }).first().click();
  const lit = await page.getByRole("link", { name: /Quiz/ }).first().getAttribute("aria-current");
  assert(lit === "page", "l'onglet Quiz s'allume dès le toucher");
  await page.waitForURL(/\/quiz$/);
  await page.waitForTimeout(500);
  assert((await page.evaluate(() => window.__bars)) === 0, "aucune barre de progression en haut de l'écran");

  console.log("Statistiques : réservées au propriétaire");
  const st = await page.goto(BASE + "/stats");
  assert(st.status() === 404, "un compte ordinaire ne voit pas /stats (404)");
  await page.goto(BASE + "/profile");
  assert((await page.getByTestId("stats-link").count()) === 0, "pas de lien Statistiques pour un compte ordinaire");

  console.log("Erreurs des visiteurs : enregistrées pour diagnostic");
  const ce = await page.request.post(BASE + "/api/client-error", { data: { message: "[test] erreur e2e " + Date.now(), url: "/test" } });
  assert(ce.status() === 204, "erreur du navigateur acceptée (204)");
  const big = await page.request.post(BASE + "/api/client-error", { data: { message: "x".repeat(5000) } });
  assert(big.status() === 204, "message trop long accepté mais tronqué");
  const st2 = await page.request.get(BASE + "/stats");
  assert(st2.status() === 404, "les erreurs ne sont lisibles que par le propriétaire");

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  console.log("FONCTIONNALITÉS OK");
})().catch((e) => { console.error(e); process.exit(1); });
