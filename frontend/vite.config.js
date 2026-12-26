import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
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

export default defineConfig({ plugins: [react(), tailwindcss(), crawlerFiles] });
