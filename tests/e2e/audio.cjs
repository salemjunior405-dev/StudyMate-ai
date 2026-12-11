// Lecture audio (synthèse vocale) + taille du texte. La synthèse est remplacée par un enregistreur :
// on vérifie CE QUI serait lu, dans quelle langue, et les commandes pause / reprise / vitesse / arrêt.
// Usage : BASE=http://localhost:3100 node tests/e2e/audio.cjs   (serveur lancé avec AI_MOCK=1)
const { chromium, devices } = require("playwright");
// Voix naturelle : /api/tts (mode test : bip MP3). Voix du téléphone : remplacée par un enregistreur.
const path = require("path");
const fs = require("fs");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const seen = (loc) => loc.waitFor({ timeout: 15000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };

const fakeSpeech = () => {
  window.__spoken = [];
  window.__state = "idle";
  const synth = {
    _q: [], paused: false, speaking: false,
    getVoices: () => [{ lang: "fr-FR", name: "fr", localService: true }, { lang: "en-US", name: "en", localService: true }],
    addEventListener() {}, removeEventListener() {},
    speak(u) { window.__spoken.push({ text: u.text, lang: u.lang, rate: u.rate }); this._q.push(u); this.speaking = true; window.__state = "speaking";
      // fin simulée après 150 ms, sauf en pause
      const tick = () => { if (this.paused) return setTimeout(tick, 50); if (this._q[0] === u) { this._q.shift(); u.onend && u.onend(); } if (!this._q.length) { this.speaking = false; window.__state = "idle"; } };
      setTimeout(tick, 150); },
    pause() { this.paused = true; window.__state = "paused"; },
    resume() { this.paused = false; window.__state = "speaking"; },
    cancel() { const q = this._q; this._q = []; q.forEach((u) => u.onerror && u.onerror({ error: "canceled" })); this.speaking = false; window.__state = "canceled"; },
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.lang = ""; this.rate = 1; };
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  await ctx.addInitScript(fakeSpeech);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Jean Habimana");
  await page.fill("#email", `audio-${Date.now()}@test.local`);
  await page.fill("#password", "motdepasse-123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  console.log("Taille du texte");
  const fs_ = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  assert(fs_ >= 17, `texte de base agrandi (${fs_}px)`);

  await page.goto(BASE + "/courses/new");
  await page.fill("#title", "Photosynthèse");
  await page.fill("textarea", fs.readFileSync(path.join(__dirname, "..", "fixtures", "cours.txt"), "utf8"));
  await page.click("button[type=submit]");
  await page.waitForURL(/\/courses\/[0-9a-f-]{36}$/);
  const courseUrl = page.url();

  console.log("Voix naturelle (serveur) sur le résumé");
  const ttsCalls = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/tts") && r.method() === "POST") ttsCalls.push(JSON.parse(r.postData() || "{}")); });
  await page.goto(courseUrl + "/summary");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("summary").waitFor();
  await page.getByRole("button", { name: "Écouter" }).click();
  assert(await seen(page.getByRole("button", { name: "Pause" })), "lecture lancée (bouton Pause)");
  const title = await page.getByTestId("summary").locator("h2").first().innerText();
  assert(ttsCalls.length >= 1 && ttsCalls[0].text.includes(title) && ttsCalls[0].locale === "fr", "voix naturelle demandée au serveur, en français, en commençant par le titre");
  assert(ttsCalls[0].text.length <= 200 && ttsCalls.every((c) => c.text.length <= 600), "1er passage court (démarrage rapide), puis 600 caractères maximum");
  await page.getByRole("button", { name: "Pause" }).click();
  assert(await seen(page.getByRole("button", { name: "Reprendre" })), "pause → Reprendre");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await page.getByRole("button", { name: "Vitesse de lecture" }).click();
  assert(await seen(page.getByRole("button", { name: "Vitesse de lecture" }).filter({ hasText: "1.25×" })), "vitesse 1,25×");
  await page.screenshot({ path: `${SHOTS}/40-audio-resume.png` });
  await page.getByRole("button", { name: "Écouter" }).waitFor({ timeout: 60000 });
  const spokenNatural = await page.evaluate(() => window.__spoken.length);
  assert(spokenNatural === 0, `lecture complète en voix naturelle, sans voix du téléphone (${ttsCalls.length} passages)`);

  console.log("Secours : quota de voix atteint → voix du téléphone");
  await page.route("**/api/tts", (r) => r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "voiceQuota" }) }));
  await page.evaluate(() => { window.__spoken = []; });
  await page.getByRole("button", { name: "Écouter" }).click();
  assert(await seen(page.getByText("Quota de voix naturelle du mois atteint")), "message clair affiché");
  await page.waitForFunction(() => window.__spoken.length > 0);
  const sp = await page.evaluate(() => window.__spoken);
  assert(sp[0].text.includes(title) && sp[0].lang === "fr-FR" && sp.every((u) => u.text.length <= 220), "la lecture continue avec la voix du téléphone, sans rien perdre");
  await page.getByRole("button", { name: "Arrêter la lecture" }).click();
  assert(await seen(page.getByRole("button", { name: "Écouter" })), "arrêt → Écouter");
  await page.unroute("**/api/tts");

  console.log("Flashcards : lecture automatique de la face visible");
  await page.goto(courseUrl + "/flashcards");
  ttsCalls.length = 0;
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("flashcard").waitFor();
  const card = page.getByTestId("flashcard");
  const front = await card.locator("p").first().innerText();
  const back = await card.locator("p").nth(1).innerText();
  await page.waitForTimeout(800);
  assert(ttsCalls.length === 1 && ttsCalls[0].text === front, "recto lu automatiquement à l'arrivée, sans cliquer sur Écouter");
  ttsCalls.length = 0;
  await card.click();
  await page.waitForTimeout(800);
  assert(await card.evaluate((el) => !!el.querySelector(".flipped")), "toucher la carte la retourne");
  assert(ttsCalls.length >= 1 && ttsCalls.map((c) => c.text).join(" ") === back, "verso lu automatiquement (seulement le texte affiché)");
  await page.screenshot({ path: `${SHOTS}/42-flashcard-auto.png` });
  ttsCalls.length = 0;
  await card.click();
  await page.waitForTimeout(800);
  assert(ttsCalls.length >= 1 && ttsCalls.map((c) => c.text).join(" ") === front, "retourner à nouveau → recto relu");
  ttsCalls.length = 0;
  await page.getByRole("button", { name: "Suivante" }).click();
  await page.waitForTimeout(800);
  const front2 = await card.locator("p").first().innerText();
  assert(ttsCalls.length === 1 && ttsCalls[0].text === front2 && front2 !== front, "carte suivante → son recto est lu");
  await page.getByTestId("autoread").click();
  ttsCalls.length = 0;
  await card.click();
  await page.waitForTimeout(800);
  assert(ttsCalls.length === 0, "lecture auto désactivable");
  await page.reload();
  await page.getByTestId("flashcard").waitFor();
  await page.waitForTimeout(800);
  assert(ttsCalls.length === 0 && /désactivée/.test(await page.getByTestId("autoread").innerText()), "choix mémorisé sur l'appareil");
  await page.getByRole("button", { name: "Écouter" }).click();
  await page.waitForTimeout(500);
  assert(ttsCalls.length === 1, "bouton Écouter toujours disponible");
  await page.getByRole("button", { name: "Arrêter la lecture" }).click().catch(() => undefined);

  console.log("Anglais");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Listen" }).waitFor();
  ttsCalls.length = 0;
  await page.getByRole("button", { name: "Listen" }).click();
  await page.waitForTimeout(500);
  assert(ttsCalls[0]?.locale === "en", "voix anglaise quand le site est en anglais");
  await page.getByRole("button", { name: "Stop reading" }).click().catch(() => undefined);
  await page.getByRole("button", { name: "Français" }).click();
  await page.getByRole("button", { name: "Écouter" }).waitFor();

  console.log("Écouter le tuteur");
  await page.goto(courseUrl + "/tutor");
  await page.fill("input[aria-label]", "Qu'est-ce que le cycle de Calvin ?");
  await page.keyboard.press("Enter");
  await page.getByTestId("msg-assistant").waitFor();
  assert(await seen(page.getByRole("button", { name: "Écouter" })), "bouton Écouter sous la réponse du tuteur");
  await page.screenshot({ path: `${SHOTS}/41-audio-tuteur.png` });

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  console.log("AUDIO OK");
})().catch((e) => { console.error(e); process.exit(1); });
