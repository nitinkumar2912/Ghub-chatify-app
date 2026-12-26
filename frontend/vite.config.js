import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

/* global process */
// Link previews and search engines need full addresses. index.html reads this as well.
process.env.VITE_SITE_URL ||= "https://ghub-chatify-app.onrender.com";
const siteUrl = process.env.VITE_SITE_URL;

const crawlerFiles = {
  name: "crawler-files",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "robots.txt",
      source: `User-agent: *\nDisallow: /api/\nDisallow: /chat\nDisallow: /profile\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
    });
    const urls = ["/", "/login", "/signup"].map(
      (path) => `<url><loc>${siteUrl}${path}</loc></url>`,
    );
    this.emitFile({
      type: "asset",
      fileName: "sitemap.xml",
      source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`,
    });
  },
};

/** Writes sw.js with the names of the files that this build needs to open without the server. */
const serviceWorker = {
  name: "service-worker",
  apply: "build",
  enforce: "post",
  generateBundle(_options, bundle) {
    // The 3D scene and the fonts for other alphabets are saved when they are first used.
    const files = Object.keys(bundle).filter((name) =>
      /\.(js|css)$/.test(name)
        ? !name.includes("bubbleScene")
        : /(inter-latin-wght-normal|instrument-serif-latin-400).*\.woff2$/.test(name),
    );
    const source = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
    const page = readFileSync(new URL("./index.html", import.meta.url), "utf8");
    const theme = readFileSync(new URL("./public/theme.js", import.meta.url), "utf8");
    const version = createHash("sha256")
      .update(source + page + theme + siteUrl + files.sort().join())
      .digest("hex")
      .slice(0, 12);
    this.emitFile({
      type: "asset",
      fileName: "sw.js",
      source: source
        .replace("__VERSION__", version)
        .replace('["__FILES__"]', JSON.stringify(files.map((name) => `/${name}`))),
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), crawlerFiles, serviceWorker],
});
