// Hair Identity — 髪熟語（かみじゅくご）のシェア用ページ・絵の共通部品（2026-12-09 新設・本人GO）
//
// なぜあるか:
//   結果をX・Threads・LINEに載せたとき、リンクの絵が全員同じ（og-image.jpg）だと、タイムラインで髪熟語が目に入らない。
//   そこで髪熟語75通りそれぞれに、ページ /shampoo/k/<ローマ字>/ と絵（1200×630）を用意する。
//   字・読み・意味・ローマ字・送る文の言葉は、すべてアプリ本体（shampoo/index.html）の表から取る（手で写すと食い違うため）。
//
// 使う所:
//   scripts/build-seo-pages.js   … 75ページを書き出す・絵が古くないか（cards.json）を調べる
//   scripts/build-jukugo-cards.js … 75枚の絵を Chrome で書き出す（字・意味・絵の見た目を直したときだけ実行）
"use strict";

// 絵の見た目（cardHtml）を変えたら1つ上げる → build-seo-pages.js --check が「絵が古い」と止めてくれる
const CARD_VERSION = 1;
const CARD_FILE = "card.png";
const DIR = "shampoo/k";

// アプリ本体から髪熟語の表と getHairJukugo を取り出す（JUKUGO_SCALP 〜 getHairJukugo の終わりまで）
function loadJukugoShare(src) {
  const start = src.indexOf("const JUKUGO_SCALP=");
  const fn = src.indexOf("function getHairJukugo(");
  const end = fn < 0 ? -1 : src.indexOf("\n}\n", fn);
  if (start < 0 || fn < 0 || end < 0) throw new Error("shampoo/index.html から髪熟語の表を取り出せません（JUKUGO_SCALP・getHairJukugo の目印が変わった？）");
  const J = new Function(src.slice(start, end + 2) + "\nreturn {JUKUGO_SCALP, JUKUGO_THICK, JUKUGO_HAIR, getHairJukugo};")();
  const entries = [];
  for (const q1 of Object.keys(J.JUKUGO_SCALP))
    for (const q3 of Object.keys(J.JUKUGO_THICK))
      for (const q10 of Object.keys(J.JUKUGO_HAIR)) {
        const e = J.getHairJukugo({ q1, q3, q10: [q10] });
        if (!e || !e.slug || !e.line) throw new Error(`髪熟語が作れない組み合わせがあります（${q1}/${q3}/${q10}）`);
        entries.push(e);
      }
  const slugs = new Set(entries.map((e) => e.slug));
  if (slugs.size !== entries.length) throw new Error("髪熟語のローマ字（JUKUGO_ROMAJI）が重なっています。ページのアドレスが重なるので直してください");
  return entries;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// 絵に載る中身（これが変わったら絵を書き出し直す）
const cardKey = (e) => JSON.stringify([CARD_VERSION, e.code, e.yomi, e.scalp, e.hair]);

// 1200×630 の絵（X・Threads・LINE のリンクの絵の大きさ）
function cardHtml(e) {
  const row = (lbl, a, b) => `<div class="r"><b>${esc(lbl)}</b><span>${esc(a[0])} ${esc(a[2])}<i>→</i>${esc(b[0])} ${esc(b[2])}</span></div>`;
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1200px;height:630px;background:#F8F5F0}
body{font-family:"Hiragino Sans","Noto Sans JP",sans-serif;color:#28221C;position:relative;overflow:hidden}
.frame{position:absolute;inset:28px;border:1.5px solid rgba(184,149,106,.55)}
.lbl{position:absolute;top:56px;left:0;right:0;text-align:center;font-size:24px;letter-spacing:.18em;color:#8A6843}
.code{position:absolute;top:92px;left:0;right:0;text-align:center;font-family:"Hiragino Mincho ProN","Yu Mincho",serif;font-size:172px;font-weight:500;letter-spacing:.16em;text-indent:.16em;line-height:1.1}
.yomi{position:absolute;top:292px;left:0;right:0;text-align:center;font-size:26px;letter-spacing:.32em;text-indent:.32em;color:#8A7A6A}
.rows{position:absolute;top:350px;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:8px}
.r{display:grid;grid-template-columns:64px auto;width:600px;font-size:26px;line-height:1.45;color:#4A3E34}
.r b{color:#8A6843;font-weight:600}
.r i{font-style:normal;color:#B8956A;margin:0 12px}
.band{position:absolute;left:28px;right:28px;bottom:28px;height:112px;background:#28221C;color:#F8F5F0;display:flex;align-items:center;justify-content:space-between;padding:0 48px}
.q{font-family:"Hiragino Mincho ProN",serif;font-size:36px;letter-spacing:.06em}
.q small{display:block;font-family:"Hiragino Sans",sans-serif;font-size:21px;color:#D4B896;letter-spacing:.04em;margin-top:6px}
.by{text-align:right;font-size:21px;color:#D4B896;line-height:1.55}
.by strong{display:block;color:#F8F5F0;font-size:25px;font-weight:600}
</style></head><body>
<div class="frame"></div>
<p class="lbl">私の髪熟語（かみじゅくご）</p>
<p class="code">${esc(e.code)}</p>
<p class="yomi">${esc(e.yomi)}</p>
<div class="rows">${row("頭皮", e.scalp[0], e.scalp[1])}${row("髪", e.hair[0], e.hair[1])}</div>
<div class="band"><p class="q">あなたの髪熟語は？<small>11問・無料｜成分で選ぶシャンプー診断</small></p><p class="by">美容師<strong>橋元リョウイチ</strong></p></div>
</body></html>
`;
}

module.exports = { CARD_VERSION, CARD_FILE, DIR, loadJukugoShare, cardKey, cardHtml };
