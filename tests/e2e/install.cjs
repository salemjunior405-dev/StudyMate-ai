// Bouton « Télécharger l'application » : Android (invitation Chrome ou guide), iPhone (guide Safari), navigateur intégré (WhatsApp…).
const { chromium, devices } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp";
const assert = (c, m) => { if (!c) throw new Error("ÉCHEC : " + m); console.log("  ✓", m); };
const seen = (loc) => loc.waitFor({ timeout: 8000 }).then(() => true, () => false);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(device, ua) {
    const ctx = await browser.newContext({ ...devices[device], locale: "fr-FR", ...(ua ? { userAgent: ua } : {}) });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/");
    return { ctx, page };
  }

  console.log("Android (Chrome)");
  let { ctx, page } = await open("Pixel 7");
  assert(await seen(page.getByTestId("install-android").first()) && await seen(page.getByTestId("install-ios").first()), "boutons Android et iPhone sur l'accueil");
  await page.getByTestId("install-android").first().click();
  assert(await seen(page.getByRole("dialog").getByText("Installer sur Android")), "guide Android si Chrome n'a pas encore proposé l'installation");
  await page.screenshot({ path: `${SHOTS}/70-install-android.png` });
  assert(await seen(page.getByTestId("install-wait")), "explique que Chrome propose l'installation après quelques secondes");
  // Chrome autorise l'installation PENDANT que le guide est ouvert → bouton direct dans la fenêtre
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = async () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  await page.getByTestId("install-now").click();
  assert(await page.evaluate(() => window.__prompted === true), "« Installer maintenant » apparaît et ouvre l'installation de Chrome");
  assert(await seen(page.getByText("Application installée").first()), "confirmation après installation");
  await ctx.close();

  console.log("iPhone (Safari)");
  ({ ctx, page } = await open("iPhone 13"));
  await page.getByTestId("install-ios").first().click();
  assert(await seen(page.getByRole("dialog").getByText("Sur l'écran d'accueil", { exact: false })), "guide Safari : Partager → Sur l'écran d'accueil");
  await page.screenshot({ path: `${SHOTS}/71-install-iphone.png` });
  await ctx.close();

  console.log("Navigateur intégré (WhatsApp)");
  const wa = devices["Pixel 7"].userAgent.replace(")", "; wv)") + " WhatsApp/2.24";
  ({ ctx, page } = await open("Pixel 7", wa));
  await page.getByTestId("install-android").first().click();
  assert(await seen(page.getByRole("dialog").getByText("Ouvrir dans Chrome", { exact: false })), "conseille d'ouvrir le lien dans Chrome");
  await page.screenshot({ path: `${SHOTS}/72-install-whatsapp.png` });
  await ctx.close();

  assert(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  await browser.close();
  console.log("INSTALLATION OK");
})().catch((e) => { console.error(e); process.exit(1); });
