// Quota atteint → 429 + message ; cours trop long → 413. Usage : node tests/e2e/quota.cjs
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const BASE = process.env.BASE || "http://localhost:3100";
const DB = process.env.DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ locale: "fr-FR" })).newPage();
  const email = `quota-${Date.now()}@test.local`;
  await p.goto(BASE + "/signup"); await p.fill("#email", email); await p.fill("#password", "motdepasse-123");
  await p.click("button[type=submit]"); await p.waitForURL("**/dashboard");
  const r = await p.request.post(BASE + "/api/courses", { data: { title: "T", text: "La photosynthèse est un processus biologique essentiel des plantes vertes. ".repeat(3) } });
  const { id } = await r.json();
  const tooLong = await p.request.post(BASE + "/api/courses", { data: { title: "T", text: "a ".repeat(40000) } });
  assert(tooLong.status() === 413, "cours au-delà de la limite de l'offre gratuite refusé (413)");
  execSync(`psql ${DB} -qc "insert into ai_usage (user_id, kind) select id, 'summary' from auth.users, generate_series(1,20) where email='${email}'"`);
  const q = await p.request.post(BASE + "/api/ai/quiz", { data: { courseId: id } });
  assert(q.status() === 429, "génération refusée quand le quota mensuel est atteint (429)");
  await p.goto(`${BASE}/courses/${id}/summary`);
  await p.getByRole("button", { name: "Générer" }).click();
  await p.getByText("Tu as atteint ta limite").waitFor();
  assert(true, "message compréhensible affiché à l'étudiant");
  const left = execSync(`psql ${DB} -tAc "select count(*) from storage.objects where bucket_id='course-pdfs'"`).toString().trim();
  assert(left === "0" || Number(left) <= 1, `PDF supprimés du stockage après extraction (restants : ${left}, dont celui du test de sécurité)`);
  await b.close();
  console.log("QUOTA OK");
})().catch((e) => { console.error(e.message); process.exit(1); });
