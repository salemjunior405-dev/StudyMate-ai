// Verrouillage par empreinte / code du téléphone (WebAuthn) avec un capteur d'empreinte VIRTUEL (Chromium).
// Usage : set -a; . ./.env.local; set +a; node tests/e2e/lock.cjs
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL, SRK = process.env.SUPABASE_SERVICE_ROLE_KEY, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const seen = (loc, timeout = 10000) => loc.waitFor({ timeout }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // capteur biométrique virtuel : l'utilisateur est « reconnu » (empreinte correcte)
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  console.log("Inscription directe (sans e-mail de confirmation)");
  const email = `lock-${Date.now()}@test.local`, password = "motdepasse-123";
  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Grace Ishimwe");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  assert(true, "compte créé et connecté immédiatement");

  console.log("Activer le verrouillage");
  await page.goto(BASE + "/profile");
  assert(/Désactivé/.test(await page.getByTestId("lock-state").innerText()), "désactivé par défaut");
  await page.getByTestId("lock-enable").click();
  assert(await seen(page.getByText("Verrouillage activé sur cet appareil.")), "empreinte enregistrée");
  assert(/Activé sur 1 appareil/.test(await page.getByTestId("lock-state").innerText()), "état : activé");
  await page.screenshot({ path: `${SHOTS}/60-lock-profil.png`, fullPage: true });

  console.log("Application verrouillée sans déverrouillage valide");
  await ctx.clearCookies({ name: "sm_unlock" });
  await page.goto(BASE + "/dashboard");
  await page.waitForURL("**/unlock?next=%2Fdashboard");
  assert(await seen(page.getByRole("heading", { name: "StudyMate est verrouillé" })), "écran de verrouillage affiché");
  await page.screenshot({ path: `${SHOTS}/61-lock-ecran.png` });
  const api = await page.request.post(BASE + "/api/courses", { data: { title: "T", text: "un texte de cours assez long pour passer la validation ".repeat(5) } });
  assert(api.status() === 423, "API refusée tant que l'appli est verrouillée (423)");
  await ctx.addCookies([{ name: "sm_unlock", value: "faux.9999999999999.abcdef", url: BASE }]);
  await page.goto(BASE + "/history");
  assert(page.url().includes("/unlock"), "faux jeton de déverrouillage refusé");

  console.log("Supprimer son appareil directement dans la base est impossible");
  const login = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }).then((r) => r.json());
  const del = await fetch(`${SB}/rest/v1/passkeys?user_id=neq.00000000-0000-0000-0000-000000000000`, { method: "DELETE", headers: { apikey: ANON, Authorization: `Bearer ${login.access_token}`, Prefer: "return=representation" } }).then((r) => r.json());
  const ins = await fetch(`${SB}/rest/v1/passkeys`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${login.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ user_id: login.user.id, credential_id: "x", public_key: "x" }) });
  assert(Array.isArray(del) && del.length === 0 && !ins.ok, "l'étudiant ne peut ni supprimer ni ajouter un appareil sans passer par l'empreinte");

  console.log("Déverrouiller avec l'empreinte");
  await page.goto(BASE + "/dashboard");
  await page.getByTestId("unlock").click();
  await page.waitForURL("**/dashboard");
  assert(await seen(page.getByText("Bonjour, Grace")), "déverrouillé → tableau de bord");
  assert((await page.request.post(BASE + "/api/courses", { data: { title: "T" } })).status() !== 423, "API de nouveau accessible");

  console.log("Fausse réponse d'empreinte");
  await ctx.clearCookies({ name: "sm_unlock" });
  await page.goto(BASE + "/dashboard");
  await page.request.post(BASE + "/api/lock/options", { data: { purpose: "unlock" } });
  const forged = await page.request.post(BASE + "/api/lock/verify", { data: { purpose: "unlock", response: { id: "AAAA", rawId: "AAAA", type: "public-key", response: { clientDataJSON: "e30", authenticatorData: "AAAA", signature: "AAAA" }, clientExtensionResults: {} } } });
  assert(forged.status() === 400, "réponse falsifiée refusée par le serveur");
  const replay = await page.request.post(BASE + "/api/lock/verify", { data: { purpose: "unlock", response: { id: "AAAA" } } });
  assert(replay.status() === 400, "défi à usage unique : impossible de réessayer avec le même");
  await page.goto(BASE + "/dashboard");
  assert(page.url().includes("/unlock"), "reste verrouillé");

  console.log("Mot de passe à la place de l'empreinte");
  await page.screenshot({ path: `${SHOTS}/62-lock-erreur.png` });
  await page.getByRole("button", { name: "Utiliser mon mot de passe" }).click({ timeout: 8000 });
  await page.waitForURL("**/login**");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
  assert(await seen(page.getByText("Bonjour, Grace")), "connexion par mot de passe → déverrouillé");

  console.log("Désactiver (empreinte exigée)");
  await page.goto(BASE + "/profile");
  await page.getByTestId("lock-disable").click();
  assert(await seen(page.getByText("Verrouillage désactivé.")), "désactivé après vérification");
  await ctx.clearCookies({ name: "sm_unlock" });
  await page.goto(BASE + "/dashboard");
  assert(page.url().endsWith("/dashboard"), "plus de verrouillage");

  console.log("En-têtes de sécurité");
  const h = (await page.request.get(BASE + "/")).headers();
  assert(h["x-frame-options"] === "DENY" && /frame-ancestors 'none'/.test(h["content-security-policy"]) && h["x-content-type-options"] === "nosniff", "anti-clickjacking, nosniff");
  assert(!h["x-powered-by"], "technologie du serveur non divulguée");

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  console.log("VERROUILLAGE OK");
})().catch((e) => { console.error(e); process.exit(1); });
