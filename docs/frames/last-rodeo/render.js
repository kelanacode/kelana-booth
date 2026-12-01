const { chromium } = require('playwright');
const D = __dirname;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 1800 }, deviceScaleFactor: 2 });
  for (let i = 1; i <= 5; i++) for (const pass of ['base', 'fg']) {
    await p.goto(`file://${D}/frame-${i}.html?pass=${pass}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${D}/.f${i}-${pass}.png`, omitBackground: true });
  }
  await b.close();
})();
