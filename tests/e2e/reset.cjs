// Œil du mot de passe + « mot de passe oublié » de bout en bout (e-mail lu dans Mailpit).
// Usage : BASE=http://localhost:3100 MAILPIT=http://127.0.0.1:54324 node tests/e2e/reset.cjs
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const MAILPIT = process.env.MAILPIT || "http://127.0.0.1:54324";
const SHOTS = process.env.SHOTS || "/tmp";
const seen = (loc) => loc.waitFor({ timeout: 10000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };

async function waitMail(to, subjectPart) {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent("to:" + to)}`).then((x) => x.json());
    const m = (r.messages || []).find((x) => x.Subject.includes(subjectPart));
    if (m) return fetch(`${MAILPIT}/api/v1/message/${m.ID}`).then((x) => x.json());
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error("e-mail non reçu : " + subjectPart);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  console.log("Inscription + bouton œil");
  const email = `reset-${Date.now()}@test.local`;
  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Koffi Mensah");
  await page.fill("#email", email);
  await page.fill("#password", "ancien-mdp-123");
  assert((await page.getAttribute("#password", "type")) === "password", "mot de passe masqué par défaut");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  assert((await page.getAttribute("#password", "type")) === "text", "œil → mot de passe visible");
  await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
  assert((await page.getAttribute("#password", "type")) === "password", "œil → masqué à nouveau");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await ctx.clearCookies();

  console.log("Mot de passe oublié");
  await page.goto(BASE + "/login");
  await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
  await page.waitForURL("**/forgot-password");
  await page.fill("#email", email);
  await page.click("button[type=submit]");
  assert(await seen(page.getByText("Si un compte existe avec cette adresse")), "message neutre affiché");
  await page.screenshot({ path: `${SHOTS}/20-oublie.png`, fullPage: true });

  // Compte inexistant : même message (on ne révèle pas quels e-mails existent)
  const p2 = await ctx.newPage();
  await p2.goto(BASE + "/forgot-password");
  await p2.fill("#email", `inconnu-${Date.now()}@test.local`);
  await p2.click("button[type=submit]");
  assert(await seen(p2.getByText("Si un compte existe avec cette adresse")), "même message pour un compte inconnu");
  await p2.close();

  const mail = await waitMail(email, "mot de passe");
  const link = (mail.HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/) || [])[1]?.replace(/&amp;/g, "&");
  assert(link && link.includes("type=recovery"), "e-mail reçu avec lien /auth/confirm");

  console.log("Lien ouvert dans un autre navigateur (ex. appli Gmail)");
  const ctx2 = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const q = await ctx2.newPage();
  q.on("pageerror", (e) => errors.push(e.message));
  await q.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await q.waitForURL("**/reset-password");
  assert(true, "lien valide → page nouveau mot de passe");
  await q.fill("#pw", "nouveau-mdp-456");
  await q.fill("#pw2", "autre-chose-789");
  await q.click("button[type=submit]");
  assert(await seen(q.getByText("Les deux mots de passe ne sont pas identiques.")), "confirmation différente refusée");
  await q.fill("#pw2", "nouveau-mdp-456");
  await q.screenshot({ path: `${SHOTS}/21-nouveau-mdp.png`, fullPage: true });
  await q.click("button[type=submit]");
  await q.waitForURL("**/login?reset=1");
  assert(await seen(q.getByText("Mot de passe modifié. Tu peux te connecter.")), "confirmation + retour connexion");

  console.log("Lien déjà utilisé");
  await q.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await q.waitForURL("**/forgot-password?expired=1");
  assert(await seen(q.getByText(/lien/i).first()), "lien réutilisé → message lien expiré");

  console.log("Connexion");
  await q.goto(BASE + "/login");
  await q.fill("#email", email);
  await q.fill("#password", "ancien-mdp-123");
  await q.click("button[type=submit]");
  await q.waitForTimeout(1500);
  assert(!q.url().includes("/dashboard"), "ancien mot de passe refusé");
  await q.fill("#password", "nouveau-mdp-456");
  await q.click("button[type=submit]");
  await q.waitForURL("**/dashboard");
  assert(await seen(q.getByText("Bonjour, Koffi Mensah")), "nouveau mot de passe accepté");

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  console.log("OK");
})().catch((e) => { console.error(e); process.exit(1); });
