// Lecture audio (synthèse vocale) + taille du texte. La synthèse est remplacée par un enregistreur :
// on vérifie CE QUI serait lu, dans quelle langue, et les commandes pause / reprise / vitesse / arrêt.
// Usage : BASE=http://localhost:3100 node tests/e2e/audio.cjs   (serveur lancé avec AI_MOCK=1)
const { chromium, devices } = require("playwright");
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

  console.log("Écouter le résumé");
  await page.goto(courseUrl + "/summary");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("summary").waitFor();
  const listen = page.getByRole("button", { name: "Écouter" });
  await listen.click();
  assert(await seen(page.getByRole("button", { name: "Pause" })), "bouton passe en Pause pendant la lecture");
  const spoken = await page.evaluate(() => window.__spoken);
  const title = await page.getByTestId("summary").locator("h2").first().innerText();
  assert(spoken.length >= 1 && spoken[0].text.includes(title), "la lecture commence par le titre du résumé");
  assert(spoken.every((u) => u.lang === "fr-FR"), "voix française quand le site est en français");
  assert(spoken.every((u) => u.text.length <= 220), "texte découpé en morceaux courts");
  await page.getByRole("button", { name: "Pause" }).click();
  assert(await page.evaluate(() => window.__state) === "paused" && await seen(page.getByRole("button", { name: "Reprendre" })), "pause puis bouton Reprendre");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await page.getByRole("button", { name: "Vitesse de lecture" }).click();
  await page.waitForTimeout(200);
  const last = (await page.evaluate(() => window.__spoken)).pop();
  assert(last.rate === 1.25, "vitesse 1,25×");
  await page.screenshot({ path: `${SHOTS}/40-audio-resume.png` });
  await page.getByRole("button", { name: "Arrêter la lecture" }).click();
  assert(await seen(page.getByRole("button", { name: "Écouter" })), "arrêt → retour à Écouter");
  await page.evaluate(() => { window.__spoken = []; });
  await listen.click();
  await page.waitForFunction(() => window.__state === "idle" && window.__spoken.length > 3, null, { timeout: 30000 });
  const all = (await page.evaluate(() => window.__spoken)).map((u) => u.text).join(" ");
  assert(all.includes("Points clés") || all.includes("Notions essentielles"), "le résumé entier est lu jusqu'au bout");
  assert(await seen(page.getByRole("button", { name: "Écouter" })), "fin de lecture → retour à Écouter");

  console.log("Écouter une flashcard");
  await page.goto(courseUrl + "/flashcards");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("flashcard").waitFor();
  await page.evaluate(() => { window.__spoken = []; });
  await page.getByRole("button", { name: "Écouter" }).click();
  const front = await page.getByTestId("flashcard").locator("p").first().innerText();
  await page.waitForTimeout(200);
  assert((await page.evaluate(() => window.__spoken))[0].text.includes(front.slice(0, 20)), "lit le recto de la carte");
  assert(!(await page.getByTestId("flashcard").evaluate((el) => el.querySelector(".flipped"))), "le bouton audio ne retourne pas la carte");

  console.log("Anglais");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Listen" }).waitFor();
  await page.evaluate(() => { window.__spoken = []; });
  await page.getByRole("button", { name: "Listen" }).click();
  await page.waitForTimeout(200);
  assert((await page.evaluate(() => window.__spoken))[0].lang === "en-US", "voix anglaise quand le site est en anglais");
  await page.getByRole("button", { name: "Français" }).click();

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
