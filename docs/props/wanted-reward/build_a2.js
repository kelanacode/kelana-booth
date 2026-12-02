// Renders poster-a2.html to a 300 dpi PDF (page 1: print art, page 2: cut guide) and a preview PNG.
// Usage: node docs/props/wanted-poster/build.js   (needs Playwright + Pillow: `pip install pillow`)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const dir = __dirname;
const out = (n) => path.join(dir, n);
const MM = 96 / 25.4; // css px per mm
const DPI = 300;
const scale = DPI / 96;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: Math.round(426 * MM), height: Math.round(600 * MM) },
    deviceScaleFactor: scale,
  });
  for (const mode of ['art', 'cut', 'preview']) {
    await page.goto(`file://${out('poster-a2.html')}?mode=${mode}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const el = await page.$(mode === 'cut' ? '#cut' : '#art');
    await el.screenshot({ path: out(`.a2page-${mode}.png`) });
  }
  await browser.close();

  const py = `
from PIL import Image
d = ${JSON.stringify(dir)}
art = Image.open(d + '/.a2page-art.png').convert('RGB')
cut = Image.open(d + '/.a2page-cut.png').convert('RGB')
prev = Image.open(d + '/.a2page-preview.png').convert('RGB')
art.save(d + '/wanted-reward-A2.pdf', save_all=True, append_images=[cut], resolution=${DPI}.0, quality=95, subsampling=0)
prev.resize((prev.width // 3, prev.height // 3), Image.LANCZOS).save(d + '/wanted-reward-A2-preview.jpg', quality=90)
print(art.size)
`;
  console.log(execFileSync('python3', ['-c', py]).toString());
  for (const m of ['art', 'cut', 'preview']) fs.unlinkSync(out(`.a2page-${m}.png`));
})();
