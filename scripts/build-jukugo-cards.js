#!/usr/bin/env node
// Hair Identity — 髪熟語75通りのリンクの絵（1200×630）を書き出す（2026-12-09 新設・本人GO）
//
// 使い方（Mac・Google Chrome が入っていること）:
//   node scripts/build-jukugo-cards.js            # 中身が変わった絵だけ書き出す
//   node scripts/build-jukugo-cards.js --all      # 75枚すべて書き出し直す（絵の見た目を変えたとき）
//
// 書き出す物: shampoo/k/<ローマ字>/card.png と shampoo/k/cards.json（どの中身で書いたかの控え）
// cards.json と今の表が食い違うと、build-seo-pages.js --check（pre-commit）が止める。
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { CARD_FILE, DIR, loadJukugoShare, cardKey, cardHtml } = require("./jukugo-share");

const ROOT = path.resolve(__dirname, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ALL = process.argv.includes("--all");
const MANIFEST = path.join(ROOT, DIR, "cards.json");

function shot(htmlPath, outPath) {
  return new Promise((resolve, reject) => {
    execFile(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
      "--window-size=1200,630", `--screenshot=${outPath}`, "file://" + htmlPath], { timeout: 60000 }, (err) => {
      if (err && !fs.existsSync(outPath)) return reject(err);
      resolve();
    });
  });
}

async function main() {
  if (!fs.existsSync(CHROME)) { console.error("✗ Google Chrome が見つかりません: " + CHROME); process.exit(1); }
  const entries = loadJukugoShare(fs.readFileSync(path.join(ROOT, "shampoo/index.html"), "utf8"));
  const old = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
  const todo = entries.filter((e) => ALL || old[e.slug] !== cardKey(e) || !fs.existsSync(path.join(ROOT, DIR, e.slug, CARD_FILE)));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jukugo-cards-"));
  let done = 0;
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const e = queue.shift();
      const html = path.join(tmp, e.slug + ".html");
      fs.writeFileSync(html, cardHtml(e));
      const out = path.join(ROOT, DIR, e.slug, CARD_FILE);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (fs.existsSync(out)) fs.unlinkSync(out);
      await shot(html, out);
      done++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const manifest = {};
  for (const e of entries) manifest[e.slug] = cardKey(e);
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + "\n");
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`✓ 絵を ${done} 枚書き出しました（全 ${entries.length} 通り）。${path.relative(ROOT, MANIFEST)} も更新`);
}
main().catch((e) => { console.error("✗ " + e.message); process.exit(1); });
