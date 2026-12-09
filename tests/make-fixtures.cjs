// Génère les PDF de test : un PDF texte et un PDF « scanné » (image seule, sans couche texte).
const { chromium } = require("playwright");
const fs = require("fs");
const course = fs.readFileSync(__dirname + "/fixtures/cours.txt", "utf8");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const html = `<div style="font:14px serif;padding:40px;white-space:pre-wrap">${course.replace(/</g, "&lt;")}</div>`;
  await p.setContent(html);
  await p.pdf({ path: __dirname + "/fixtures/cours-texte.pdf", format: "A4" });
  await p.setViewportSize({ width: 800, height: 1100 });
  const png = await p.screenshot({ clip: { x: 0, y: 0, width: 800, height: 1100 } });
  await p.setContent(`<img src="data:image/png;base64,${png.toString("base64")}" style="width:100%">`);
  await p.pdf({ path: __dirname + "/fixtures/cours-scanne.pdf", format: "A4" });
  await b.close();
})();
