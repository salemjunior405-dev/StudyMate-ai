// Parcours complet dans Chromium (vue mobile). Usage : BASE=http://localhost:3100 node tests/e2e/flow.cjs
const { chromium, devices } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const fx = (f) => path.join(__dirname, "..", "fixtures", f);
const fs = require("fs");
// attend l'élément (les pages affichent d'abord un squelette de chargement)
const vis = (l) => l.waitFor({ timeout: 15000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

  console.log("Accueil + protection des pages");
  await page.goto(BASE + "/");
  assert(await vis(page.getByRole("heading", { level: 1, name: "Étudie intelligemment, réussis brillamment." })), "slogan affiché");
  await shot("01-accueil");
  await page.goto(BASE + "/dashboard");
  assert(page.url().includes("/login"), "tableau de bord protégé → redirection connexion");

  console.log("Inscription");
  const email = `e2e-${Date.now()}@test.local`;
  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Awa Diallo");
  await page.fill("#email", email);
  await page.fill("#password", "court");
  await page.click("button[type=submit]");
  assert(await vis(page.getByText("Mot de passe trop court")), "mot de passe faible refusé");
  await page.fill("#password", "motdepasse-123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  await page.getByText("Bonjour, Awa").waitFor();
  assert(true, "tableau de bord personnel");
  await shot("02-dashboard");

  console.log("Import texte");
  await page.goto(BASE + "/courses/new");
  await page.fill("#title", "Photosynthèse");
  await page.fill("textarea", fs.readFileSync(fx("cours.txt"), "utf8"));
  await shot("03-import");
  await page.click("button[type=submit]");
  await page.waitForURL(/\/courses\/[0-9a-f-]{36}$/);
  const courseUrl = page.url();
  assert(await vis(page.getByText("cycle de Calvin").first()), "cours enregistré et affiché");

  console.log("Résumé");
  await page.goto(courseUrl + "/summary");
  await page.selectOption("#level", "master");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("summary").waitFor();
  assert(await vis(page.getByText("Notions essentielles")), "résumé structuré affiché");
  assert(!(await page.getByText("Définition absente du cours").isVisible()), "définition non retrouvée dans le cours écartée");
  await shot("04-resume");
  await page.reload();
  assert(await vis(page.getByTestId("summary")), "résumé sauvegardé (persiste après rechargement)");

  console.log("Quiz");
  await page.goto(courseUrl + "/quiz");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByText("Question 1 sur 10").waitFor();
  await shot("05-quiz");
  await page.getByRole("button", { name: "Suivante" }).click();
  for (let i = 1; i < 10; i++) {
    // Répond toujours « A » : score attendu déterministe avec le mode test.
    await page.getByRole("radio").first().click();
    if (i < 9) await page.getByRole("button", { name: "Suivante" }).click();
  }
  await page.getByRole("button", { name: "Valider le quiz" }).click();
  assert(await vis(page.getByText("Réponds à toutes les questions")), "validation bloquée si une question est sans réponse");
  for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Précédente" }).click();
  await page.getByRole("radio").first().click();
  for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Suivante" }).click();
  await page.getByRole("button", { name: "Valider le quiz" }).click();
  await page.getByTestId("quiz-score").waitFor();
  const score = await page.getByTestId("quiz-score").innerText();
  assert(/3 \/ 10/.test(score), `score calculé côté serveur (${score.replace(/\n/g, " ")})`);
  assert(await vis(page.getByText("Corrections")) && (await page.getByText("Explication").count()) === 10, "10 corrections avec explications");
  await shot("06-quiz-correction");
  await page.reload();
  assert(await vis(page.getByText("Tentatives précédentes")), "tentative sauvegardée");

  console.log("Flashcards");
  await page.goto(courseUrl + "/flashcards");
  await page.getByRole("button", { name: "Générer" }).click();
  await page.getByTestId("flashcard").waitFor();
  await page.getByTestId("flashcard").click();
  await page.getByRole("button", { name: "Marquer difficile" }).click();
  await page.getByRole("button", { name: "Suivante" }).click();
  await shot("07-flashcards");
  await page.reload();
  assert(await vis(page.getByRole("button", { name: /Seulement les difficiles \(1\)/ })), "carte difficile sauvegardée");

  console.log("Tuteur");
  await page.goto(courseUrl + "/tutor");
  await page.fill("input[maxlength='4000']", "Qu'est-ce que le cycle de Calvin ?");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await page.getByText("Hors cours").waitFor();
  assert(await vis(page.getByTestId("msg-assistant")), "réponse du tuteur reçue en flux");
  await shot("08-tuteur");
  await page.reload();
  assert((await page.getByTestId("msg-assistant").count()) === 1, "conversation sauvegardée");

  console.log("Import PDF texte + PDF scanné (OCR)");
  for (const [file, expect] of [["cours-texte.pdf", "cycle de Calvin"], ["cours-scanne.pdf", "Texte simulé obtenu par OCR"]]) {
    await page.goto(BASE + "/courses/new");
    await page.getByRole("button", { name: "Importer un PDF" }).click();
    await page.setInputFiles("input[type=file]", fx(file));
    await page.click("button[type=submit]");
    await page.waitForURL(/\/courses\/[0-9a-f-]{36}$/, { timeout: 30000 });
    assert(await vis(page.getByText(expect).first()), `${file} importé et texte extrait`);
  }
  assert(await vis(page.getByText("reconnaissance de caractères")), "avertissement OCR affiché");

  console.log("PDF invalide");
  await page.goto(BASE + "/courses/new");
  await page.getByRole("button", { name: "Importer un PDF" }).click();
  await page.setInputFiles("input[type=file]", { name: "faux.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 cassé") });
  await page.click("button[type=submit]");
  await page.getByText("Impossible de lire ce document").waitFor({ timeout: 20000 });
  assert(await vis(page.getByText("Impossible de lire ce document")), "message clair pour un document illisible");

  console.log("Historique, profil, Premium, langue");
  await page.goto(BASE + "/history");
  assert(await vis(page.getByText("meilleur score : 30 %")), "historique avec meilleur score");
  await shot("09-historique");
  await page.goto(BASE + "/premium");
  assert(await vis(page.getByRole("button", { name: /Payer 1 mois/ })) && await vis(page.getByRole("button", { name: /Payer 1 an/ })), "offres mensuelle et annuelle séparées");
  await shot("10-premium");
  const r = await page.request.post(BASE + "/api/billing/checkout", { data: { method: "card" } });
  assert([400, 501].includes(r.status()), "aucun paiement sans période valide ni compte configuré (" + r.status() + ")");
  console.log("Sélecteur de langue");
  assert((await page.getByRole("button", { name: "Français" }).getAttribute("aria-pressed")) === "true", "FR surligné quand le site est en français");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("heading", { name: "Go Premium" }).waitFor();
  assert((await page.getByRole("button", { name: "English" }).getAttribute("aria-pressed")) === "true", "toucher EN → site en anglais, EN surligné");
  await page.getByRole("button", { name: "Français" }).click();
  await page.getByRole("heading", { name: "Passe à Premium" }).waitFor();
  assert(true, "toucher FR → retour en français");
  await page.goto(BASE + "/profile");
  await page.selectOption("#lang", "en");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("Profile & settings").waitFor();
  assert(await vis(page.getByText("Profile & settings")), "interface passée en anglais");
  await page.goto(BASE + "/dashboard");
  assert(await vis(page.getByText("What do you want to study today?")), "tableau de bord en anglais");
  const usage = await page.getByTestId("usage").innerText();
  assert(usage.trim() === "5 / 20", `compteur de générations (${usage})`);

  console.log("Accès aux données d'un autre étudiant");
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(BASE + "/signup");
  await p2.fill("#email", `e2e-b-${Date.now()}@test.local`);
  await p2.fill("#password", "motdepasse-123");
  await p2.click("button[type=submit]");
  await p2.waitForURL("**/dashboard");
  const resp = await p2.goto(courseUrl);
  assert(resp.status() === 404, "le cours d'un autre étudiant renvoie 404");
  const api = await p2.request.post(BASE + "/api/ai/quiz", { data: { courseId: courseUrl.split("/").pop() } });
  assert(api.status() === 404, "l'API IA refuse le cours d'un autre étudiant");

  assert(errors.length === 0, "aucune erreur JavaScript dans la page" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log("\nTOUS LES SCÉNARIOS E2E SONT PASSÉS");
})().catch((e) => { console.error(e.message); process.exit(1); });
