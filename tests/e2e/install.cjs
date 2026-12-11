// Bouton « Télécharger » : application Android (APK), masqué sur iPhone et dans l'appli ; navigateur intégré (WhatsApp…).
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
  assert(await seen(page.getByTestId("install-android").first()), "bouton de téléchargement sur l'accueil");
  assert((await page.getByTestId("install-android").first().innerText()).trim() === "Télécharger", "libellé : juste « Télécharger »");
  assert(!(await page.getByTestId("install-ios").count()) && !(await page.getByText("iPhone").count()), "plus de bouton iPhone");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("install-android").first().click()]);
  assert(dl.suggestedFilename() === "ScolarIA.apk", "« Télécharger » télécharge ScolarIA.apk");
  const apk = await page.request.get(BASE + "/download/ScolarIA.apk");
  const head = (await apk.body()).subarray(0, 2).toString();
  assert(apk.status() === 200 && head === "PK" && apk.headers()["content-type"] === "application/vnd.android.package-archive", "fichier APK valide servi avec le bon type");
  assert(await seen(page.getByRole("dialog").getByText("Installer ScolarIA sur Android")), "étapes affichées : ouvrir le fichier puis « Installer »");
  await page.screenshot({ path: `${SHOTS}/70-install-android.png` });
  const links = await (await page.request.get(BASE + "/.well-known/assetlinks.json")).json();
  assert(links[0].target.package_name === "rw.scolaria.app", "assetlinks.json publié (appli en plein écran, sans barre d'adresse)");
  await page.getByRole("dialog").getByText("Installer sans télécharger").click();
  assert(await seen(page.getByRole("dialog").getByText("Installer sur Android")), "autre méthode : installation par le menu de Chrome");
  assert(!(await page.getByText(/quelques minutes|trentaine de secondes/).count()), "aucun message d'attente affiché");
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

  console.log("Application Android ScolarIA");
  ({ ctx, page } = await open("Pixel 7", "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 ScolarIAApp/2"));
  await page.waitForTimeout(800);
  assert(!(await page.getByTestId("install-android").count()), "dans l'application, les boutons de téléchargement sont masqués");
  await ctx.close();

  console.log("iPhone (Safari)");
  ({ ctx, page } = await open("iPhone 13"));
  await page.waitForTimeout(800);
  assert(!(await page.getByTestId("install-app").count()) && !(await page.getByText("Installe l'application").count()), "sur iPhone : aucun bouton ni titre de téléchargement (un APK ne s'y installe pas)");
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
