// Paiements Premium via SasPay contre un FAUX serveur SasPay local (aucun argent réel, aucun appel externe).
// Serveur Next dédié : SASPAY_API_KEY=sk_live_fake SASPAY_API_BASE=http://127.0.0.1:3201 SASPAY_WEBHOOK_SECRET=whsec-test next start -p 3101
// Usage : set -a; . ./.env.local; set +a; BASE=http://localhost:3101 node tests/e2e/saspay.cjs
const http = require("http");
const crypto = require("crypto");
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3101";
const SHOTS = process.env.SHOTS || "/tmp";
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL, SRK = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SECRET = "whsec-test";
const seen = (loc) => loc.waitFor({ timeout: 10000 }).then(() => true, () => false);
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };
const DAY = 86400e3;

// ---- Faux SasPay (enveloppe { success, data, code }, montants en chaînes décimales) ----
const sessions = new Map(); // id -> session
const payments = new Map(); // id -> paiement
let n = Date.now() % 1e9, outcome = "success";
function pay(s, requested = s.amount) {
  const id = `pay_${n++}`;
  payments.set(id, {
    id, status: "SUCCESS", currency: s.currency, requested_amount: requested, network_code: "mtn_rw",
    amounts: { requested, charged: requested, net: requested, currency: s.currency }, checkout_session: s.id, metadata: s.metadata,
  });
  s.status = "PAID"; s.transaction_id = id; s.transaction_status = "SUCCESS";
  return id;
}
const mock = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (u.pathname.startsWith("/pay/")) {
    const s = sessions.get(u.pathname.slice(5));
    if (outcome === "expire") { s.status = "EXPIRED"; res.writeHead(200); return res.end("expirée"); }
    if (outcome === "pending") { s.transaction_id = `pay_${n++}`; s.transaction_status = "PENDING"; payments.set(s.transaction_id, { id: s.transaction_id, status: "PENDING", currency: s.currency }); res.writeHead(200); return res.end("en attente"); }
    pay(s, outcome === "underpaid" ? "100.00" : s.amount);
    if (outcome === "noredirect") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end("<h1>Paiement réussi (reçu)</h1>"); }
    res.writeHead(302, { Location: s.return_url }); return res.end();
  }
  if (req.headers.authorization !== "Bearer sk_live_fake") return send(401, { success: false, error: { code: "unauthorized", message: "bad key" }, code: 401 });
  if (req.method === "POST" && u.pathname === "/checkout-sessions/") {
    let b = ""; for await (const c of req) b += c;
    const p = JSON.parse(b);
    const id = crypto.randomUUID();
    sessions.set(id, { ...p, id, status: "PENDING", transaction_id: null, transaction_status: null });
    return send(201, { success: true, data: { id, checkout_url: `http://127.0.0.1:3201/pay/${id}`, status: "PENDING" }, code: 201 });
  }
  let m = u.pathname.match(/^\/checkout-sessions\/([\w-]+)\/status\/$/);
  if (m && sessions.has(m[1])) { const s = sessions.get(m[1]); return send(200, { success: true, data: { id: s.id, status: s.status, transaction_id: s.transaction_id, transaction_status: s.transaction_status }, code: 200 }); }
  m = u.pathname.match(/^\/payments\/([\w-]+)\/verify\/$/);
  if (m && payments.has(m[1])) return send(200, { success: true, data: payments.get(m[1]), code: 200 });
  send(404, { success: false, error: { code: "not_found", message: "not found" }, code: 404 });
});

async function profile(email) {
  const h = { apikey: SRK, Authorization: `Bearer ${SRK}` };
  const users = await fetch(`${SB}/auth/v1/admin/users?per_page=1000`, { headers: h }).then((r) => r.json());
  const id = users.users.find((x) => x.email === email).id;
  const [p] = await fetch(`${SB}/rest/v1/profiles?id=eq.${id}&select=plan,plan_expires_at`, { headers: h }).then((r) => r.json());
  return p;
}
async function subStatus(txRef) {
  const h = { apikey: SRK, Authorization: `Bearer ${SRK}` };
  const [s] = await fetch(`${SB}/rest/v1/subscriptions?tx_ref=eq.${txRef}&select=status,provider,amount,currency`, { headers: h }).then((r) => r.json());
  return s;
}
const daysLeft = (p) => (new Date(p.plan_expires_at).getTime() - Date.now()) / DAY;
const cal = (m) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() + m); return (d.getTime() - Date.now()) / DAY; };
const lastSession = () => [...sessions.values()].pop();
function webhook(body, { secret = SECRET, ts = Math.floor(Date.now() / 1000) } = {}) {
  const raw = JSON.stringify(body);
  const sig = crypto.createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex");
  return fetch(BASE + "/api/billing/saspay", {
    method: "POST", body: raw,
    headers: { "Content-Type": "application/json", "X-Webhook-Signature": sig, "X-Webhook-Timestamp": String(ts), "X-Webhook-Event": body.event },
  });
}

(async () => {
  await new Promise((r) => mock.listen(3201, "127.0.0.1", r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const email = `saspay-${Date.now()}@test.local`;
  await page.goto(BASE + "/signup");
  await page.fill("#fullName", "Eric Mugisha");
  await page.fill("#email", email);
  await page.fill("#password", "motdepasse-123");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");

  console.log("Page Premium (SasPay)");
  await page.goto(BASE + "/premium");
  const monthly = page.getByTestId("offer-premium").getByRole("button");
  const annual = page.getByTestId("offer-premium_annual").getByRole("button");
  const mText = await page.getByTestId("offer-premium").innerText();
  assert(/3,30\s?€/.test(mText), "prix affiché en euros (3,30 €)");
  assert(/5\D?300\s?RWF/.test(await page.getByTestId("charged-monthly").innerText()), "montant réellement payé indiqué : 5 300 RWF");
  assert(/53\D?000\s?RWF/.test(await page.getByTestId("charged-annual").innerText()), "annuel : 53 000 RWF");
  assert(/5\D?300\s?RWF/.test(await monthly.innerText()), "le bouton annonce le montant payé");
  await page.screenshot({ path: `${SHOTS}/50-saspay-premium.png`, fullPage: true });

  console.log("Prix imposé par le serveur");
  const r = await page.request.post(BASE + "/api/billing/checkout", { data: { period: "monthly", amount: "1.00", currency: "XOF" } });
  const s0 = lastSession();
  assert(r.ok() && s0.amount === "5300.00" && s0.currency === "RWF" && s0.country === "RW", "session SasPay : 5300.00 RWF, Rwanda (montant du navigateur ignoré)");
  assert(/^sm_/.test(s0.metadata.tx_ref) && s0.return_url === `${BASE}/billing/return?ref=${s0.metadata.tx_ref}`, "référence interne et adresse de retour transmises");
  const tamperRef = s0.metadata.tx_ref;

  console.log("Montant insuffisant / expiration / en attente");
  outcome = "underpaid"; await monthly.click(); await page.waitForURL("**/premium?payment=failed");
  assert((await profile(email)).plan === "free", "100 RWF payés au lieu de 5 300 → reste Gratuit");
  outcome = "expire"; await page.goto(BASE + "/premium"); await monthly.click(); await page.waitForURL("**/pay/**");
  const expiredRef = lastSession().metadata.tx_ref;
  await page.goto(BASE + "/premium");
  assert((await subStatus(expiredRef)).status === "failed", "session expirée → marquée échouée");
  outcome = "pending"; await page.goto(BASE + "/premium"); await monthly.click(); await page.waitForURL("**/pay/**");
  const pendingSession = lastSession();
  await page.goto(BASE + "/premium");
  assert(!(await page.getByText(/en cours de confirmation|en attente/i).count()), "paiement non abouti → aucun message « en attente » affiché");
  assert((await profile(email)).plan === "free", "rien activé tant que SasPay ne confirme pas");

  console.log("Faux retour navigateur / webhooks falsifiés");
  await page.goto(`${BASE}/billing/return?ref=sm_00000000-0000-0000-0000-000000000000`);
  assert(page.url().includes("payment=failed"), "référence inconnue → refusé");
  await page.goto(`${BASE}/billing/return?ref=${pendingSession.metadata.tx_ref}`);
  assert((await profile(email)).plan === "free", "retour sur un paiement non confirmé → rien activé");
  const forged = { event: "transaction.success", data: { id: "pay_x", status: "SUCCESS", metadata: { tx_ref: pendingSession.metadata.tx_ref } } };
  assert((await webhook(forged, { secret: "mauvais-secret" })).status === 401, "webhook mal signé → 401");
  assert((await webhook(forged, { ts: Math.floor(Date.now() / 1000) - 600 })).status === 401, "webhook trop ancien (rejeu) → 401");
  const lie = await webhook(forged);
  assert(lie.status === 500 && (await profile(email)).plan === "free", "webhook signé mais SasPay dit « en attente » → rien activé (SasPay renverra)");

  console.log("Paiement réussi, client resté sur le reçu SasPay (sans retour)");
  outcome = "noredirect"; await page.goto(BASE + "/premium"); await monthly.click(); await page.waitForURL("**/pay/**");
  const goodRef = lastSession().metadata.tx_ref;
  await page.goto(BASE + "/premium");
  assert(await seen(page.getByText("Paiement confirmé, merci !")), "en revenant sur Premium, le paiement est retrouvé et confirmé");
  let p = await profile(email);
  assert(p.plan === "premium" && Math.abs(daysLeft(p) - cal(1)) < 0.1, "Premium actif 1 mois (même jour le mois suivant)");
  const sub = await subStatus(goodRef);
  assert(sub.provider === "saspay" && sub.amount === 5300 && sub.currency === "RWF", "abonnement enregistré : SasPay, 5 300 RWF");

  console.log("Rejeu et détournement");
  await page.goto(`${BASE}/billing/return?ref=${goodRef}`);
  assert(Math.abs(daysLeft(await profile(email)) - cal(1)) < 0.1, "même paiement rejoué → pas de jours en plus");
  // paiement réussi d'une autre session présenté pour la session de tamperRef
  const tamperSession = [...sessions.values()].find((s) => s.metadata.tx_ref === tamperRef);
  const good = [...payments.values()].find((x) => x.metadata?.tx_ref === goodRef);
  tamperSession.status = "PAID"; tamperSession.transaction_id = good.id; tamperSession.transaction_status = "SUCCESS";
  await page.goto(`${BASE}/billing/return?ref=${tamperRef}`);
  assert(page.url().includes("payment=failed") && Math.abs(daysLeft(await profile(email)) - cal(1)) < 0.1, "paiement d'une autre session réutilisé → refusé");

  console.log("Webhook authentique (annuel)");
  outcome = "noredirect"; await page.goto(BASE + "/premium"); await annual.click(); await page.waitForURL("**/pay/**");
  const annualSession = lastSession();
  const evt = { event: "transaction.success", data: { id: annualSession.transaction_id, status: "SUCCESS", metadata: annualSession.metadata } };
  const w = await webhook(evt);
  assert(w.status === 200 && (await w.json()).result === "active", "webhook signé + vérification SasPay → activé");
  p = await profile(email);
  assert(p.plan === "premium_annual" && Math.abs(daysLeft(p) - cal(13)) < 0.1, "1 mois + 1 an (calendaires), niveau Annuel");
  await webhook(evt);
  assert(Math.abs(daysLeft(await profile(email)) - cal(13)) < 0.1, "webhook reçu deux fois → compté une fois");
  assert((await webhook({ event: "webhook.test", data: {} })).status === 200, "événement de test SasPay accepté (200)");

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  mock.close();
  console.log("SASPAY OK");
})().catch((e) => { console.error(e); process.exit(1); });
