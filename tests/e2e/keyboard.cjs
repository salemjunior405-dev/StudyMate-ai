// Clavier ouvert sur téléphone : le champ du tuteur reste visible et utilisable. Usage : node tests/e2e/keyboard.cjs
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ ...devices["Pixel 7"], locale: "fr-FR" })).newPage();
  const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(BASE + "/signup"); await p.fill("#email", `kb-${Date.now()}@test.local`); await p.fill("#password", "motdepasse-123");
  await p.click("button[type=submit]"); await p.waitForURL("**/dashboard");
  const { id } = await (await p.request.post(BASE + "/api/courses", { data: { title: "Cours T", text: "La photosynthèse est un processus biologique essentiel des plantes vertes. ".repeat(4) } })).json();
  await p.goto(`${BASE}/courses/${id}/tutor`);
  const inp = p.getByPlaceholder("Pose ta question sur le cours…");
  await inp.waitFor();
  assert(await p.getByTestId("bottom-nav").isVisible(), "barre du bas visible avant la saisie");
  await inp.click();
  await p.setViewportSize({ width: 412, height: 480 }); // clavier ouvert : la fenêtre rétrécit
  await p.waitForTimeout(500);
  const top = await inp.evaluate((e) => { const r = e.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === e && r.bottom <= innerHeight; });
  assert(top, "champ du tuteur visible au-dessus du clavier (pas caché par la barre du bas)");
  await p.keyboard.type("Explique la photosynthèse");
  assert((await inp.inputValue()) === "Explique la photosynthèse", "on peut écrire dans le champ");
  await p.keyboard.press("Enter");
  await p.getByTestId("msg-assistant").first().waitFor();
  assert(true, "question envoyée au tuteur");
  await p.setViewportSize({ width: 412, height: 915 });
  await p.locator("body").click({ position: { x: 5, y: 5 } });
  await p.getByTestId("bottom-nav").waitFor();
  assert(true, "barre du bas réaffichée après la saisie");
  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await b.close();
  console.log("CLAVIER OK");
})().catch((e) => { console.error(e.message); process.exit(1); });
