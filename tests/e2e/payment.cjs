// Paiements Premium contre un FAUX serveur Flutterwave local (aucun argent réel, aucun appel externe).
// Le serveur Next doit tourner avec : FLW_API_BASE=http://127.0.0.1:3200 FLW_SECRET_KEY=test-secret FLW_WEBHOOK_HASH=test-hash
// Usage : set -a; . ./.env.local; set +a; node tests/e2e/payment.cjs
const http = require("http");
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL, SRK = process.env.SUPABASE_SERVICE_ROLE_KEY;
const seen = (loc) => loc.waitFor({ timeout: 10000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };
const DAY = 86400e3;

// ---- Faux Flutterwave ----
const created = new Map(); // tx_ref -> requête /payments
const txs = new Map();     // id -> transaction
let nextId = Date.now() % 1e12, outcome = "success"; // identifiants uniques entre deux lancements
const mock = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (req.headers.authorization !== "Bearer test-secret" && !u.pathname.startsWith("/checkout")) return send(401, { message: "bad key" });
  if (req.method === "POST" && u.pathname === "/payments") {
    let b = ""; for await (const c of req) b += c;
    const p = JSON.parse(b); created.set(p.tx_ref, p);
    return send(200, { status: "success", data: { link: `http://127.0.0.1:3200/checkout?tx_ref=${p.tx_ref}` } });
  }
  if (u.pathname === "/checkout") {
    const p = created.get(u.searchParams.get("tx_ref"));
    if (outcome === "cancel") { res.writeHead(302, { Location: `${p.redirect_url}?status=cancelled&tx_ref=${p.tx_ref}` }); return res.end(); }
    const id = nextId++;
    txs.set(id, {
      id, tx_ref: p.tx_ref, currency: p.currency, payment_type: "mobilemoneyrw",
      amount: outcome === "underpaid" ? 0.5 : p.amount,
      status: outcome === "failed" ? "failed" : "successful",
    });
    if (u.searchParams.get("noredirect")) return send(200, { id });
    res.writeHead(302, { Location: `${p.redirect_url}?status=${txs.get(id).status}&tx_ref=${p.tx_ref}&transaction_id=${id}` });
    return res.end();
  }
  const m = u.pathname.match(/^\/transactions\/(\d+)\/verify$/);
  if (m && txs.has(+m[1])) return send(200, { status: "success", data: txs.get(+m[1]) });
  send(404, { message: "not found" });
});

async function profile(email) {
  const h = { apikey: SRK, Authorization: `Bearer ${SRK}` };
  const users = await fetch(`${SB}/auth/v1/admin/users?per_page=1000`, { headers: h }).then((r) => r.json());
  const id = users.users.find((x) => x.email === email).id;
  const [p] = await fetch(`${SB}/rest/v1/profiles?id=eq.${id}&select=plan,plan_expires_at`, { headers: h }).then((r) => r.json());
  return p;
}
const daysLeft = (p) => (new Date(p.plan_expires_at).getTime() - Date.now()) / DAY;
const cal = (m) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() + m); return (d.getTime() - Date.now()) / DAY; };

(async () => {
  await new Promise((r) => mock.listen(3200, "127.0.0.1", r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const email = `pay-${Date.now()}@test.local`;
  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Aline Uwase");
  await page.fill("#email", email);
  await page.fill("#password", "motdepasse-123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  console.log("Page Premium");
  await page.goto(BASE + "/premium");
  const monthly = page.getByTestId("offer-premium").getByRole("button");
  const annual = page.getByTestId("offer-premium_annual").getByRole("button");
  assert(await seen(page.getByRole("heading", { name: "Premium Mensuel" })) && await seen(page.getByRole("heading", { name: "Premium Annuel" })), "offres mensuelle et annuelle séparées");
  assert(/3,30\s?€/.test(await page.locator("[data-testid=offer-premium]").innerText()), "offre mensuelle 3,30 €");
  assert(/33,00\s?€/.test(await page.locator("[data-testid=offer-premium_annual]").innerText()), "offre annuelle 33,00 €");
  await page.screenshot({ path: `${SHOTS}/30-premium.png`, fullPage: true });

  console.log("Prix imposé par le serveur");
  const r = await page.request.post(BASE + "/api/billing/checkout", { data: { period: "monthly", amount: 1, currency: "USD" } });
  const tamperRef = [...created.keys()].pop();
  assert(r.ok() && created.get(tamperRef).amount === 3.3 && created.get(tamperRef).currency === "EUR", "montant/devise envoyés par le navigateur ignorés (3,30 EUR facturés)");
  assert((await page.request.post(BASE + "/api/billing/checkout", { data: { period: "lifetime" } })).status() === 400, "période inconnue refusée");

  console.log("Paiement annulé / échoué / montant insuffisant");
  outcome = "cancel"; await monthly.click(); await page.waitForURL("**/premium?payment=canceled");
  assert(await seen(page.getByText("Paiement annulé.")), "annulation affichée");
  outcome = "failed"; await page.goto(BASE + "/premium"); await monthly.click(); await page.waitForURL("**/premium?payment=failed");
  assert(await seen(page.getByText("Le paiement n'a pas abouti")), "échec affiché");
  outcome = "underpaid"; await page.goto(BASE + "/premium"); await monthly.click(); await page.waitForURL("**/premium?payment=failed");
  const underpaidId = nextId - 1;
  assert((await profile(email)).plan === "free", "0,50 € payés au lieu de 3,30 € → reste Gratuit");

  console.log("Faux retour navigateur");
  await page.goto(`${BASE}/billing/return?status=successful&tx_ref=${tamperRef}&transaction_id=999999`);
  assert((await profile(email)).plan === "free", "transaction inexistante → rien activé");

  console.log("Paiement mensuel réussi");
  outcome = "success"; await page.goto(BASE + "/premium"); await monthly.click();
  await page.waitForURL("**/premium?payment=active");
  assert(await seen(page.getByText("Paiement confirmé, merci !")), "confirmation affichée");
  let p = await profile(email);
  assert(p.plan === "premium" && Math.abs(daysLeft(p) - cal(1)) < 0.1, "Premium actif 1 mois (même jour le mois suivant)");
  assert(await seen(page.getByTestId("premium-until")), "date de fin affichée");
  await page.screenshot({ path: `${SHOTS}/31-premium-actif.png`, fullPage: true });
  const goodId = nextId - 1, goodRef = txs.get(goodId).tx_ref;

  console.log("Rejeu et détournement");
  await page.goto(`${BASE}/billing/return?status=successful&tx_ref=${goodRef}&transaction_id=${goodId}`);
  assert(Math.abs(daysLeft(await profile(email)) - cal(1)) < 0.1, "même paiement rejoué → pas de jours en plus");
  await page.goto(`${BASE}/billing/return?status=successful&tx_ref=${tamperRef}&transaction_id=${goodId}`);
  assert(page.url().includes("payment=failed"), "paiement réussi réutilisé avec une autre référence → refusé");
  await page.goto(`${BASE}/billing/return?status=successful&tx_ref=${txs.get(underpaidId).tx_ref}&transaction_id=${underpaidId}`);
  assert(Math.abs(daysLeft(await profile(email)) - cal(1)) < 0.1, "paiement insuffisant rejoué → toujours refusé");

  console.log("Renouvellement annuel : la durée s'ajoute");
  await page.goto(BASE + "/premium");
  assert(await seen(page.getByRole("button", { name: "Prolonger d'1 an" })), "bouton prolonger pour un Premium");
  await annual.click(); await page.waitForURL("**/premium?payment=active");
  p = await profile(email);
  assert(Math.abs(daysLeft(p) - cal(13)) < 0.1, "1 mois + 1 an (calendaires)");
  assert(p.plan === "premium_annual", "achat annuel → niveau Premium Annuel (avantages supérieurs)");

  console.log("Webhook (paiement confirmé sans retour navigateur)");
  const r2 = await page.request.post(BASE + "/api/billing/checkout", { data: { period: "monthly" } });
  const link = (await r2.json()).url;
  const { id } = await fetch(link + "&noredirect=1").then((x) => x.json());
  const hook = (hash) => fetch(BASE + "/api/billing/webhook", { method: "POST", headers: { "Content-Type": "application/json", "verif-hash": hash }, body: JSON.stringify({ event: "charge.completed", data: { id } }) });
  assert((await hook("mauvais")).status === 401, "webhook sans le bon secret → 401");
  assert(Math.abs(daysLeft(await profile(email)) - cal(13)) < 0.1, "rien activé par le faux webhook");
  assert((await hook("test-hash")).status === 200, "webhook authentique accepté");
  p = await profile(email);
  assert(Math.abs(daysLeft(p) - cal(14)) < 0.1, "webhook → +1 mois");
  assert(p.plan === "premium_annual", "un mois ajouté pendant un Annuel garde le niveau Annuel");
  assert((await hook("test-hash")).status === 200 && Math.abs(daysLeft(await profile(email)) - cal(14)) < 0.1, "webhook reçu deux fois → compté une fois");

  console.log("Un étudiant ne peut pas s'activer lui-même");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const login = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: anon, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "motdepasse-123" }) }).then((x) => x.json());
  const uh = { apikey: anon, Authorization: `Bearer ${login.access_token}`, "Content-Type": "application/json" };
  const rpc = await fetch(`${SB}/rest/v1/rpc/activate_premium`, { method: "POST", headers: uh, body: JSON.stringify({ p_tx_ref: goodRef, p_provider_ref: "x", p_payment_type: "x" }) });
  assert(rpc.status === 401 || rpc.status === 403 || rpc.status === 404, `activate_premium interdit aux étudiants (${rpc.status})`);
  const ins = await fetch(`${SB}/rest/v1/subscriptions`, { method: "POST", headers: uh, body: JSON.stringify({ user_id: login.user.id, provider: "flutterwave", status: "active" }) });
  assert(ins.status >= 400, `insertion directe d'un abonnement refusée (${ins.status})`);

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close(); mock.close();
  console.log("PAIEMENTS OK");
})().catch((e) => { console.error(e); process.exit(1); });
