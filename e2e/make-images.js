// Draws the app icons and the link preview. Run `node e2e/make-images.js` after changing the logo.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const publicDir = path.join(__dirname, "../frontend/public");
const fonts = path.join(__dirname, "../frontend/node_modules");
// The favicon has a black tile and padding around the logo. The images only need the logo.
const logo = fs
  .readFileSync(path.join(publicDir, "favicon.svg"), "utf8")
  .replace(/<rect[^>]*>/, "")
  .replace("-7 -7 46 46", "0 0 32 32");
const font = (file) => fs.readFileSync(path.join(fonts, file)).toString("base64");

const icon = (
  size,
) => `<body style="margin:0;display:grid;place-items:center;height:${size}px;background:#0b0b0c">
  <div style="width:62%">${logo}</div></body>`;
const preview = () => `<style>
  @font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${font("@fontsource-variable/inter/files/inter-latin-wght-normal.woff2")})}
  @font-face{font-family:Display;font-style:italic;src:url(data:font/woff2;base64,${font("@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2")})}
  @font-face{font-family:Display;font-style:normal;src:url(data:font/woff2;base64,${font("@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2")})}
  body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:0 76px;display:grid;grid-template-columns:1fr 380px;gap:60px;align-items:center;color:#fafafa;font-family:Inter;
    background:radial-gradient(60% 75% at 72% 112%,#c6f432b3,transparent),#0b0b0c}
  .logo{display:flex;align-items:center;gap:16px;font-size:44px;font-weight:650;letter-spacing:-.045em}.logo svg{width:60px}
  h1{margin:40px 0 0;font-family:Display;font-size:94px;font-weight:400;line-height:1;letter-spacing:-.02em}em{color:#c6f432;font-family:Display;font-style:italic}
  p{margin:0 0 14px;padding:18px 26px;border-radius:34px;font-size:27px;width:fit-content}.a{background:#2b2b30;border-bottom-left-radius:10px}.b{background:#c6f432;color:#0b0b0c;margin-left:auto;border-bottom-right-radius:10px}
</style><div><div class="logo">${logo}mingle.</div><h1>Good things happen when we <em>mingle.</em></h1></div>
<div><p class="a">Tea in ten?</p><p class="b">Already on my way</p><p class="a">Knew it 😄</p></div>`;

(async () => {
  const browser = await chromium.launch();
  const draw = async (file, html, width, height) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(publicDir, file) });
    await page.close();
  };
  await draw("icon-192.png", icon(192), 192, 192);
  await draw("icon-512.png", icon(512), 512, 512);
  await draw("apple-touch-icon.png", icon(180), 180, 180);
  await draw("og.png", preview(), 1200, 630);
  await browser.close();
})();
