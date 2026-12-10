#!/usr/bin/env node
// Hair Identity — 検索向けの静的ページを書き出す（2026-11-28 新設）
//
// なぜあるか:
//   診断アプリ（shampoo/index.html）はJavaScriptで画面を描くので、元のHTMLには読める文字がほとんど無かった。
//   Googleで「シャンプー診断」が35〜50位だった一番の原因。そこで、
//     ① /shampoo/ の最初の画面の下に「シャンプー診断について」（わかること・11タイプ・しくみ・よくある質問・作った人）
//     ② 11タイプごとのページ /shampoo/type/<slug>/
//     ③ sitemap.xml の11タイプ分の行
//   を、アプリ本体の TYPES（タイプ名・説明・ケアのポイント・商品）から機械で書き出す。
//   手で写すと、アプリを直したときに必ず食い違うため（Codexと一致した方針）。
//
// 使い方:
//   node scripts/build-seo-pages.js          # 書き出す（文章を直したら、このファイルを直してから実行）
//   node scripts/build-seo-pages.js --check  # コミットされる中身が最新か調べるだけ（pre-commit から自動実行）
//
// 文章のルール:
//   - 画面に見える文字として置く（検索向けに文字を隠すのはGoogleの規約違反）
//   - 「よくある質問」は画面の文と構造化データ（FAQPage）を同じ配列から作る＝食い違わない
//   - タイプページには購入リンクを置かない（並び順＝回答主導。順位は11問の答えで決まる）
//   - 他の商品・美容師を下げない。「絶対」「危険」「毒」などは使わない

"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const JK = require("./jukugo-share"); // 髪熟語ごとのシェア用ページ・絵（2026-12-09）

const ROOT = path.resolve(__dirname, "..");
const APP = "shampoo/index.html";
const SITEMAP = "sitemap.xml";
const NANOPICO_NAME = "髪質改善ナノピコトリートメント"; // /nanopico/ のメニュー名（タイプ別ページの答えからリンクする）
const SITE = "https://hashimoto-ryoichi.com";
const RESERVE_URL = "https://lin.ee/tazRvbX";
const CHECK = process.argv.includes("--check");

// ---- 読み書き（--check のときはコミットされる中身＝git の index を読む） ----
function readFile(rel) {
  if (CHECK) {
    try { return execSync(`git show :${rel}`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 }); }
    catch (e) { return null; }
  }
  const p = path.join(ROOT, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
}

// ---- アプリ本体から TYPES を取り出す（check-design.js と同じ区間を eval） ----
function loadTypes(src) {
  const start = src.indexOf("const MATCH_TAGS=");
  const end = src.indexOf("function diagnose(");
  if (start < 0 || end < 0 || end <= start) throw new Error("shampoo/index.html から TYPES の区間を取り出せません（MATCH_TAGS〜diagnose の目印が変わった？）");
  const f = new Function("R1", "R2", "rak1", src.slice(start, end) + "\nreturn {TYPES};");
  return f("stub-r1/", "stub-r2", (id) => "stub/" + id).TYPES;
}

// ---- アプリ本体から髪熟語（かみじゅくご）の字を取り出す（2026-12-03）。表を手で写すと食い違うため ----
function loadJukugo(src) {
  const start = src.indexOf("const JUKUGO_SCALP=");
  const end = src.indexOf("function getHairJukugo(");
  if (start < 0 || end < 0 || end <= start) throw new Error("shampoo/index.html から髪熟語の字を取り出せません（JUKUGO_SCALP〜getHairJukugo の目印が変わった？）");
  return new Function(src.slice(start, end) + "\nreturn {JUKUGO_SCALP, JUKUGO_THICK, JUKUGO_HAIR};")();
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---- タイプごとの見出し（検索で使われる言葉）。タイプ名・説明・ケア・商品はアプリの TYPES から取る ----
// h1 は「人が実際に検索する悩みの言葉」。振り分けの条件は diagnose() と食い違わないように書く
const TYPE_PAGES = {
  skin_alert: { slug: "skin-alert", h1: "頭皮に赤み・湿疹があるときのシャンプーの選び方",
    // 2026-12-02：検索の多い「頭皮 かゆみ シャンプー 女性 おすすめ」「頭皮 赤み シャンプー」から。かゆみはQ1の選択肢E（かゆみ・赤み・湿疹）に入っている
    // 「治る・改善する」とは書かない（シャンプーは薬ではない）。まず皮膚科、をFAQでも繰り返す
    title: (n) => `頭皮のかゆみ・赤みが気になる人におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "シャンプーを変えれば、頭皮のかゆみや赤みは治りますか？",
        a: "シャンプーは薬ではないので、かゆみや赤みそのものを治すことはできません。原因は、かぶれ・脂漏性皮膚炎（皮脂の多いところに起きる皮膚の炎症）・アトピーなどさまざまで、見た目だけでは分かりません。まず皮膚科で原因を確かめて、シャンプーは「頭皮への刺激を減らすもの」として選んでください。" },
      { q: "頭皮が荒れているときは、どんなシャンプーを選べばいいですか？",
        a: "洗う力がおだやかなものを選びます。ラウリル硫酸やラウレス硫酸のような洗う力の強い成分が、成分表の前の方に書いてあるものは避けましょう。洗うときは爪を立てずに指の腹で、お湯は38℃くらいに。すすぎは2分以上かけて、シャンプーを頭皮に残さないことも大切です。皮膚科で治療中の方は、使うシャンプーも医師に相談してください。" },
    ] },
  oil_reset_short: { slug: "oil-reset-short", h1: "頭皮がべたつくショートヘアのシャンプーの選び方",
    // 2026-12-02：「頭皮 べたつき シャンプー 女性」「脂性肌 シャンプー 女性」「ショート シャンプー おすすめ」から。ロングのページと題名がかぶらないよう「ショートヘア」を入れる
    // ニオイは質問の選択肢に無いので題名には入れず、ケアの文（半乾き→ニオイ）と同じ範囲でFAQにだけ書く
    title: (n) => `頭皮のベタつきが気になるショートヘアにおすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "頭皮がベタつくときは、シャンプーを2回したほうがいいですか？",
        a: "皮脂が多いときは、2回洗いがおすすめです。1回目で汚れと皮脂を落とし、2回目でしっかり泡立てて頭皮を洗います。どちらの場合も、すすぎを丁寧にして、シャンプーを頭皮に残さないことが大切です。" },
      { q: "シャンプーで、頭皮の皮脂やニオイは減らせますか？",
        a: "シャンプーで、皮脂の出る量そのものが減るわけではありません。できるのは、頭皮に残った皮脂をきちんと落とすことです。ショートヘアは頭皮の状態が出やすいので、洗ったあとはドライヤーで根元までしっかり乾かしましょう。半乾きのまま寝ると、雑菌が増えてニオイの原因になります。ベタつきが強い日が続くときは、皮膚科に相談してください。" },
    ] },
  oil_reset_long: { slug: "oil-reset-long", h1: "頭皮がべたつくミディアム〜ロングヘアのシャンプーの選び方",
    // 2026-12-02：ショートのページと題名がかぶらないよう、このタイプだけの悩み「頭皮はベタつくのに毛先はパサつく」（ケアの文の1つ目）を題名にする
    title: (n) => `頭皮はベタつくのに毛先はパサつく髪におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "頭皮はベタつくのに、毛先はパサつくのはなぜですか？",
        a: "皮脂は頭皮から出るので、長い髪の毛先までは届きにくいからです。髪が長いほど毛先は古く、乾燥やダメージも重なっています。そのため、頭皮と毛先では、必要なケアが逆になります。シャンプーは頭皮に、トリートメントは毛先に、と使い分けるのがポイントです。" },
      { q: "トリートメントは、頭皮につけてもいいですか？",
        a: "頭皮にはつけないのがおすすめです。根元から2〜3cm離して、毛先を中心につけます。トリートメントが頭皮につくと、皮脂と混ざってベタつきが強くなります。洗い流さないオイルやミルクも、毛先だけに使いましょう。" },
    ] },
  repair_mode: { slug: "repair-mode", h1: "ブリーチ毛のシャンプーの選び方",
    // 2026-12-02：「ブリーチ毛 シャンプー 市販」「ハイダメージ シャンプー 市販」から。サロン専売が1本（楽天のみ）あるが通販で買えるので「市販・通販」
    // 洗う力が強めの商品も載っているので、FAQで「強いものは避けて」とは書かない（洗う力と補修のバランスで選んだ、と書く）
    // 当日のシャンプー（12/3公開・本人の答え）：なるべく控える／ナノピコを一緒にしたら当日OKだが、色落ちの観点からなるべく控える
    title: (n) => `ブリーチ毛・ハイダメージにおすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "ブリーチで傷んだ髪は、シャンプーで元に戻りますか？",
        a: "元には戻りません。ブリーチは髪の色を抜くときに、髪の内側のタンパク質まで分解してしまいます。一度切れた髪の結合は戻らないので、シャンプーでできるのは、今ある髪をこれ以上傷ませないことと、手触りを整えることです。" },
      { q: "ブリーチ毛には、どんなシャンプーが合いますか？",
        a: "失ったタンパク質を補うケラチンなどの補修成分と、髪の表面（キューティクル）を整える成分の両方が入ったものです。ただ、補修成分が入っていても、洗う力が強すぎると、補った成分まで流れてしまいます。このページの商品は、洗う力と補修成分のバランスを、全成分から見て選んでいます。" },
      { q: "ブリーチをした日に、シャンプーしても大丈夫ですか？",
        a: "橋元のブリーチでは、当日のシャンプーはなるべく控えていただくようお伝えしています。「髪質改善ナノピコトリートメント」を一緒にした場合は、仕上げで髪を「等電点」（髪がいちばん安定する、弱い酸性の状態）に戻すので、当日洗っても大丈夫です。ただ、色落ちを防ぐために、その場合もなるべく控えていただいています。ほかのサロンで施術した方は、担当の美容師さんの案内に合わせてください。" },
    ] },
  curl_repair:     { slug: "curl-repair",     h1: "縮毛矯正・パーマをした、くせ毛のシャンプーの選び方",
    // 2026-12-02 本人GO：題名は「検索でよく打たれる言葉」（縮毛矯正・おすすめ・シャンプー・美容師・市販）を前に。
    // 商品5本にサロン専売は無いが楽天専売が1本あるので「市販・通販」。n は載せている商品の数（自動）
    title: (n) => `縮毛矯正・パーマ後におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    // 答えは本人の言葉（2026-12-02）：仕上げのトリートメントで髪を等電点に戻してから帰す→当日・市販のシャンプーも大丈夫。
    // 🔄同日本人訂正：等電点に戻す薬剤を使うのは「髪質改善ナノピコトリートメント」を一緒にしたときだけ。縮毛矯正だけの人には当てはめない
    // 縮毛矯正だけ＝この仕上げをしないので髪が不安定→当日は控える（12/2本人確認）。
    // パーマ＝ナノピコ無しでも等電点に戻す処理はしているが、熱で形を固めないので当日は控える（12/2本人。理由の裏取り＝つなぎ直しきれない結合＋水で組み替え→緩む。
    // 「結合そのものが繊細」とは書かない＝S-S結合は同じ。当日に洗うと緩むことを直接測った研究は無いので「緩むことがある」）。
    // 商品名（仕上げの薬剤）は出さない／等電点のpHの数字は書かない（通説と研究値がずれる）
    faq: [
      { q: "縮毛矯正をした日に、シャンプーしても大丈夫ですか？",
        a: "橋元の縮毛矯正では、「髪質改善ナノピコトリートメント」を一緒にした場合は、当日からシャンプーして大丈夫です。仕上げのトリートメントで、髪を「等電点」（髪がいちばん安定する、弱い酸性の状態）に戻してからお帰りいただくためです。縮毛矯正だけの場合は、この仕上げをしていないので、髪がまだ不安定です。そのため、当日のシャンプーは控えていただくようお伝えしています。ほかのサロンで施術した方は、薬や仕上げのやり方によって答えが変わるので、担当の美容師さんの案内に合わせてください。" },
      { q: "縮毛矯正をした髪に、市販のシャンプーで大丈夫ですか？",
        a: "「髪質改善ナノピコトリートメント」を一緒にした方は、大丈夫です。薬の影響で不安定になった髪を、仕上げのトリートメントで「等電点」に戻してからお帰りいただくので、シャンプーのような刺激のあるものを使っても大丈夫です、とお伝えしています。縮毛矯正だけの方や、ほかのサロンで縮毛矯正をした方は、どんなシャンプーを使えばいいか、担当の美容師さんに聞いてみてください。" },
      { q: "パーマをした日に、シャンプーしても大丈夫ですか？",
        a: "橋元のパーマでは、当日のシャンプーは控えていただくようお伝えしています。パーマは、アイロンの熱で形を固める縮毛矯正と違って、施術した日はカールを支える結合（シスチン結合）がまだ不安定なことがあり、濡らすとパーマが緩むことがあるためです。仕上げで髪を等電点に戻す処理をしていても、当日だけは控えていただいています。ほかのサロンでパーマをした方は、担当の美容師さんの案内に合わせてください。" },
    ] },
  silk_restore: { slug: "silk-restore", h1: "縮毛矯正・パーマをした、直毛のシャンプーの選び方",
    // 2026-12-02：くせ毛のページ（縮毛矯正・パーマ後）と題名がかぶらないよう「直毛」と「傷んだ」を入れる。「パーマ ダメージ シャンプー」「直毛 シャンプー」から
    // 当日のシャンプー（12/3公開）：パーマ・縮毛矯正だけ＝控える／縮毛矯正＋ナノピコ＝当日OK（パーマには「ナノピコならOK」を当てはめない）
    title: (n) => `パーマ・縮毛矯正で傷んだ直毛におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "見た目に傷みがなくても、ダメージケアは必要ですか？",
        a: "必要です。パーマや縮毛矯正の薬は、髪の内側まで入って形を変えます。そのときに、髪の中のタンパク質が失われます。直毛は見た目で傷みが分かりにくいぶん、ケアが後回しになりやすいので気をつけてください。" },
      { q: "パーマや縮毛矯正をした直毛には、どんなシャンプーが合いますか？",
        a: "ケラチン（髪の主成分のタンパク質）や、CMC（髪の細胞どうしをつなぐ成分）を補う処方が向いています。直毛は薬が均一に入りやすく、補修成分も届きやすいので、続けるほど手触りが変わります。根元がぺたんとしやすいので、重めのトリートメントは毛先だけにつけましょう。" },
      { q: "パーマや縮毛矯正をした日に、シャンプーしても大丈夫ですか？",
        a: "橋元のパーマ・縮毛矯正では、当日のシャンプーは控えていただくようお伝えしています。どちらも、施術した日は髪がまだ不安定だからです。特にパーマは、アイロンの熱で形を固めないので、つなぎ直した結合がまだ不安定なことがあり、濡らすと緩むことがあります。縮毛矯正は、「髪質改善ナノピコトリートメント」を一緒にした場合は、仕上げで髪を「等電点」（髪がいちばん安定する、弱い酸性の状態）に戻すので、当日からシャンプーして大丈夫です。ほかのサロンで施術した方は、担当の美容師さんの案内に合わせてください。" },
    ] },
  smooth_wave:     { slug: "smooth-wave",     h1: "くせ毛・うねり・広がりが気になる髪のシャンプーの選び方",
    title: (n) => `くせ毛・うねりにおすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "市販のシャンプーで、くせ毛はまっすぐになりますか？",
        a: "シャンプーだけで、くせ毛がまっすぐになることはありません。くせは髪の内側の形から来ているからです。シャンプーでできるのは、うねりや広がりを目立ちにくくして、まとまりやすくすることです。まっすぐにしたい場合は、縮毛矯正などの施術が必要です。" },
      { q: "くせ毛に、アミノ酸シャンプーは合いますか？",
        a: "洗う力がおだやかなので、乾燥しやすいくせ毛には合いやすいです。ただ、「アミノ酸系」と書かれていても、強い洗浄成分が一緒に入っていることがあります。成分表の前の方に何が書いてあるかを見るのが大切です。" },
    ] },
  aqua_sensitive: { slug: "aqua-sensitive", h1: "カラーやパーマをしていない髪（バージン毛）のシャンプーの選び方",
    // 2026-12-02：「バージン毛」はほぼ検索されない。「パサつき シャンプー おすすめ」「乾燥 髪 シャンプー 市販」を前に置き、対象（カラー・パーマなし）を後ろで言う
    title: (n) => `髪の乾燥・パサつきにおすすめのシャンプー｜カラー・パーマをしていない髪へ、美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "カラーやパーマをしていない髪でも、シャンプーは選んだほうがいいですか？",
        a: "選んだほうがいいです。洗う力が強すぎるシャンプーは、髪と頭皮に必要な皮脂まで落としてしまい、かえって乾燥が進みます。アミノ酸系やベタイン系など、洗う力がおだやかで、うるおいを残せるものがおすすめです。" },
      { q: "シャンプーを変えると、髪質は変わりますか？",
        a: "シャンプーで、髪質そのものが変わることはありません。髪の形や太さは、頭皮の中で髪がつくられるときに決まるからです。シャンプーの役割は、今のよい状態をできるだけ長く保つことです。" },
    ] },
  bare_skin: { slug: "bare-skin", h1: "カラーをしている髪（軽いダメージ）のシャンプーの選び方",
    // 2026-12-02：「カラー ダメージ シャンプー 市販 おすすめ」から。商品は色持ち専用ではないので、題名に「色持ち」は入れず、FAQで洗い方として書く
    // 当日のシャンプー（12/3公開・本人の答え）：なるべく控える／ナノピコを一緒にしたら当日OKだが、色落ちの観点から控える
    title: (n) => `カラーで傷んだ髪におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "カラーの色を長持ちさせるには、どう洗えばいいですか？",
        a: "一番手軽なのは、お湯の温度を38〜40℃にすることです。熱いお湯は色落ちを早め、頭皮の乾燥にもつながります。洗う力が強すぎないシャンプーを選ぶことも大切です。ただ、シャンプーで色落ちを完全に止めることはできません。色持ちを少しでも延ばす、と考えてください。" },
      { q: "カラーをしている髪は、毎日シャンプーしても大丈夫ですか？",
        a: "毎日洗っても大丈夫です。気をつけたいのは、回数よりも洗い方です。お湯を熱くしすぎず、洗う力のおだやかなシャンプーで、やさしく洗いましょう。週に1回、集中トリートメントで補修成分を補うのもおすすめです。" },
      { q: "カラーをした日に、シャンプーしても大丈夫ですか？",
        a: "橋元のカラーでは、当日のシャンプーはなるべく控えていただくようお伝えしています。「髪質改善ナノピコトリートメント」を一緒にした場合は、仕上げで髪を「等電点」（髪がいちばん安定する、弱い酸性の状態）に戻すので、当日洗っても大丈夫です。ただ、色落ちを防ぐために、その場合もなるべく控えていただいています。ほかのサロンでカラーをした方は、担当の美容師さんの案内に合わせてください。" },
    ] },
  vital_aging: { slug: "vital-aging", h1: "年齢とともにハリ・コシが減ってきた髪のシャンプーの選び方",
    // 2026-12-02：Hair Identityは実年齢でなく髪の変化で選ぶので、題名に年齢は入れない（「40代・50代」はFAQの質問の中だけ）。「ハリコシ シャンプー 市販 おすすめ」から
    title: (n) => `髪のハリ・コシが気になる人におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "40代・50代になって、髪のハリ・コシが減ってきたのはなぜですか？",
        a: "年齢とともに、髪の内側の脂質が減って、中にすき間ができやすくなるためです。髪が細くなったり、コシがなくなったりして、トップやサイドのボリュームが出にくくなります。ただ、変わり方には個人差があります。年齢よりも「今の髪の変化」に合わせてケアを選ぶのが大切です。" },
      { q: "シャンプーで、髪が増えたり、白髪が黒くなったりしますか？",
        a: "どちらもありません。シャンプーでできるのは、根元の立ち上がりを助けて、見た目のボリューム感を出すことです。抜け毛が急に増えたときは、皮膚科に相談してください。" },
    ] },
  volume_grace: { slug: "volume-grace", h1: "細い髪・少ない毛量でボリュームがほしい人のシャンプーの選び方",
    // 2026-12-02：「細毛 シャンプー」「猫っ毛 シャンプー」「ぺたんこ髪 シャンプー」から。ハリ・コシのページと題名がかぶらないよう「細い髪」側の言葉にする
    title: (n) => `細い髪・猫っ毛・ぺたんこ髪におすすめのシャンプー｜美容師が成分で選んだ市販・通販の${n}本`,
    byline: true,
    faq: [
      { q: "細い髪や猫っ毛（細くてやわらかい髪）が、ぺたんとしやすいのはなぜですか？",
        a: "細い髪は1本1本が軽くてやわらかいので、根元が立ち上がりにくいからです。頭皮に皮脂が残っていたり、コンディショナーが根元についていたりすると、さらにぺたんとしやすくなります。" },
      { q: "ボリュームを出すには、どう洗えばいいですか？",
        a: "シャンプーの前にブラッシングをして、1回目で汚れを落とし、2回目でしっかり泡立てて頭皮を洗う「2回洗い」がおすすめです。コンディショナーは毛先から中間までにして、頭皮にはつけないこと。ノンシリコンやボリュームアップ用のシャンプーとも相性がいいです。" },
    ] },
};
// byline: true のページは見出しの下に置く1文（説明文 description にも使う）。「全成分から採点」は有料noteに書いた選び方と同じ
const BYLINE_LEAD = "原宿の美容師・橋元リョウイチが、市販・通販で買えるシャンプーを全成分から採点して";
const charImg = (key) => "/char-" + key.replace(/_/g, "-") + ".webp";
const typeUrl = (key) => "/shampoo/type/" + TYPE_PAGES[key].slug + "/";

// ---- よくある質問（画面の文と構造化データの両方をここから作る） ----
// 髪熟語の例（乾細潤艶）は、アプリの字の表から作る＝字を直しても食い違わない
const jkExample = (J) => {
  const parts = [J.JUKUGO_SCALP.dry.now, J.JUKUGO_THICK.thin, J.JUKUGO_SCALP.dry.want, J.JUKUGO_HAIR.gloss];
  return { code: parts.map((p) => p[0]).join(""), yomi: parts.map((p) => p[1]).join("") };
};
const buildFaq = (J) => {
  const ex = jkExample(J);
  return [
  { q: "シャンプー診断は無料ですか？登録は必要ですか？",
    a: "無料です。会員登録やメールアドレスの入力もいりません。11問に答えると、その場で結果が出ます。所要時間は約2〜3分です。" },
  { q: "髪熟語（かみじゅくご）とは何ですか？",
    a: `診断の結果に出る、あなたの頭皮と髪を表す漢字4文字です。前の2文字が「今の頭皮」と「髪の太さ」、後ろの2文字が「なりたい頭皮」と「なりたい髪」を表します。たとえば「${ex.code}（${ex.yomi}）」は、カサつきやすい頭皮と細い髪に、うるおいとつやを与えるケアが合う、という意味です。組み合わせは全部で75通りあります。` },
  { q: "売りたい商品が上に出るのではないですか？",
    a: "並び順は、11問の答えと、商品ごとの全成分から付けた点数で決まります。Amazon・楽天のリンクから購入されると紹介料が入る仕組みはありますが、紹介料は点数に入っていません。また、どの答えでも1位にならない商品は載せない方針にしています。" },
  { q: "AIが診断しているのですか？",
    a: "診断の画面でAIは動いていません。答えからタイプと順位を出すのは、美容師の接客経験をもとに決めたルールと点数です。AIは、商品の成分を調べる下読みや、ルールに食い違いがないかの点検に使っています。" },
  { q: "ブリーチ毛・くせ毛・白髪でも使えますか？",
    a: "使えます。ブリーチ、縮毛矯正・パーマ、くせ毛、カラー、年齢によるハリ・コシの変化、細毛・ボリュームの悩みなどを、それぞれ別のタイプとして考えます。白髪やエイジングの悩みも、質問の中で答えられます。" },
  { q: "頭皮に赤みや湿疹があるときはどうすればいいですか？",
    a: "赤みや湿疹があるときは、シャンプーを選ぶ前に皮膚科の受診をおすすめします。シャンプーは薬ではないので、症状そのものを治すことはできません。診断では、頭皮への刺激を減らす方向のシャンプーをご提案します。" },
  { q: "診断のあと、美容師に相談できますか？",
    a: "できます。東京・原宿（明治神宮前）のGO TODAY SHAiRE SALON 原宿本店で、橋元リョウイチが担当しています。ご相談・ご予約はLINEで受け付けています。" },
  ];
};

// ---- ① /shampoo/ の「シャンプー診断について」 ----
function renderAbout(TYPES, J) {
  const FAQ = buildFaq(J);
  const ex = jkExample(J);
  // 髪熟語の表：何文字目ごとに、字（読み）と意味。3文字目は1文字目から決まるので、同じ字は1回だけ並べる
  const uniq = (arr) => arr.filter((p, i) => arr.findIndex((q) => q[0] === p[0]) === i);
  const cell = (arr) => uniq(arr).map((p) => `<span class="nw">${esc(p[0])}（${esc(p[1])}）${esc(p[2])}</span>`).join("<br>");
  const scalpKeys = Object.keys(J.JUKUGO_SCALP);
  const jkRows = [
    ["1文字目", "今の頭皮", scalpKeys.map((k) => J.JUKUGO_SCALP[k].now)],
    ["2文字目", "髪の太さ", Object.values(J.JUKUGO_THICK)],
    ["3文字目", "なりたい頭皮", scalpKeys.map((k) => J.JUKUGO_SCALP[k].want)],
    ["4文字目", "なりたい髪", Object.values(J.JUKUGO_HAIR)],
  ].map(([n, what, arr]) => `<tr><th scope="row">${n}<span>${what}</span></th><td>${cell(arr)}</td></tr>`).join("\n");
  const pairs = scalpKeys.map((k) => `${J.JUKUGO_SCALP[k].now[0]}→${J.JUKUGO_SCALP[k].want[0]}`).join("、");
  const types = Object.keys(TYPE_PAGES).map((k) => {
    const t = TYPES[k];
    return `<li><a href="${typeUrl(k)}"><img src="${charImg(k)}" alt="" width="896" height="1200" loading="lazy" decoding="async"><span class="t">${esc(t.title)}</span><span class="s">${esc(t.sub)}</span></a></li>`;
  }).join("\n");
  const faqHtml = FAQ.map((f) => `<h3>${esc(f.q)}</h3>\n<p>${esc(f.a)}</p>`).join("\n");
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": FAQ.map((f) => ({ "@type": "Question", "name": f.q, "acceptedAnswer": { "@type": "Answer", "text": f.a } })),
  };
  return `<section id="about" class="seo-about" aria-label="シャンプー診断について">
<h2>シャンプー診断でわかること</h2>
<p>11の質問に答えると、髪と頭皮の状態から、あなたに合うシャンプーの選び方がわかります。無料・登録不要で、所要時間は約2〜3分です。</p>
<ul class="seo-list">
<li><b>髪と頭皮のタイプ</b>：11のタイプのうち、どれにあたるか</li>
<li><b>髪熟語（かみじゅくご）</b>：今の頭皮と髪、なりたい頭皮と髪を表す漢字4文字</li>
<li><b>回答のまとめ</b>：答えから見えた、今の髪と頭皮の状態</li>
<li><b>ケアのポイント</b>：洗い方・乾かし方など、毎日のケアの考え方</li>
<li><b>合うシャンプー</b>：答えに合う順に並べた候補（Amazon・楽天で見られます）</li>
</ul>
<h2>11のタイプ</h2>
<p>タイプ名を押すと、そのタイプのケアのポイントと、候補になるシャンプーが見られます。</p>
<ul class="seo-types">
${types}
</ul>
<h2 id="kamijukugo">髪熟語（かみじゅくご）とは</h2>
<p>診断の結果に出る、あなたの頭皮と髪を表す漢字4文字です。前の2文字が「今の頭皮」と「髪の太さ」、後ろの2文字が「なりたい頭皮」と「なりたい髪」を表します。たとえば<span class="nw">「${esc(ex.code)}（${esc(ex.yomi)}）」</span>は、カサつきやすい頭皮と細い髪に、うるおいとつやを与えるケアが合う、という意味です。</p>
<p>11のタイプが「合うシャンプーの方向」を表すのに対して、髪熟語は「あなたの頭皮と髪そのもの」を表します。同じタイプでも、髪熟語は人によって変わります。組み合わせは全部で75通りです。</p>
<table class="seo-jk">
<caption>髪熟語の字と読み方</caption>
<tbody>
${jkRows}
</tbody>
</table>
<p class="seo-note">3文字目は、1文字目から決まります（${esc(pairs)}）。4文字目は、なりたい髪をいくつか選んだときは、最初に選んだものになります。後ろの2文字は、シャンプーなどの化粧品で目指せること（うるおいを与える・つやを与えるなど）から選んでいます。</p>
<h2>診断のしくみ</h2>
<p>シャンプーの中身で、水の次に多いのが洗浄成分（界面活性剤）です。同じ「アミノ酸系」と書かれていても、ほかの洗浄成分との組み合わせや補修成分で、洗い上がりは大きく変わります。</p>
<p>この診断では、載せているシャンプー1本ずつの全成分（配合の順番）を確かめ、洗浄力・低刺激性・しっとり度・補修力・特化の強さの5つの軸で点数を付けています。11問の答えから「今の髪に合う目標」を決め、その目標に近い順に並べます。同じタイプでも、しっとりさせたいか、サラサラにしたいかで1位は入れ替わります。</p>
<p>頭皮が乾燥しやすい人や赤みがある人には、洗浄力の強いシャンプーが上に来ないようにしています。</p>
<h2>よくある質問</h2>
<div class="seo-faq">
${faqHtml}
</div>
<p><a href="${RESERVE_URL}" target="_blank" rel="noopener noreferrer" onclick="window.hrTrack&amp;&amp;window.hrTrack('shampoo_line_about')">LINEで相談する</a></p>
<h2>作った人</h2>
<p>橋元リョウイチ｜東京・原宿のフリーランス美容師（GO TODAY SHAiRE SALON 原宿本店）。美容師歴20年以上。サロンで毎日のように受けてきた「シャンプー、何がおすすめですか？」という質問に、成分と髪の構造から答えるために、この診断を作りました。</p>
<p><a href="/">橋元リョウイチのプロフィール</a></p>
<p><a href="#" class="seo-back">↑ 上に戻って、診断をはじめる</a></p>
<script type="application/ld+json">
${JSON.stringify(faqLd, null, 2)}
</script>
</section>`;
}

// ---- ② タイプごとのページ ----
function renderTypePage(key, TYPES) {
  const t = TYPES[key];
  const cfg = TYPE_PAGES[key];
  const url = SITE + typeUrl(key);
  const shown = t.products.filter((p) => !p.secondaryOnly);
  // cfg.title があるページは、検索でよく打たれる言葉を前にした題名にする（タイプ名は見出しの下に出るので題名からは外す）
  const titleMain = cfg.title ? cfg.title(shown.length) : null;
  // 2026-12-03 名前を「成分で選ぶシャンプー診断」に（Hair Identityは画面の上に小さく残す）
  const title = titleMain ? `${titleMain}｜成分で選ぶシャンプー診断` : `${cfg.h1}｜${t.title}タイプ｜成分で選ぶシャンプー診断`;
  const ogTitle = titleMain || `${cfg.h1}｜${t.title}`;
  const firstAdvice = (t.advice.find((s) => !s.startsWith("※")) || "").replace(/\s+/g, " ");
  const descFull = cfg.byline
    ? `${BYLINE_LEAD}選んだ${shown.length}本と、${t.title}（${t.sub}）タイプのケアのポイント。${firstAdvice}`
    : `${t.title}（${t.sub}）タイプのケアのポイントと、候補になるシャンプー。${firstAdvice}`;
  const description = descFull.length > 118 ? descFull.slice(0, 118) + "…" : descFull;
  const advice = t.advice.filter((s) => !s.startsWith("※")).map((s) => `<li>${esc(s)}</li>`).join("\n");
  const notes = t.advice.filter((s) => s.startsWith("※")).map((s) => `<p class="note">${esc(s)}</p>`).join("\n");
  const faqItems = cfg.faq || [];
  // 1文・よくある質問があるページにだけ見た目の指定を足す（ほかのページの中身は変えない）
  const extraCss = (cfg.byline ? "\n.by{font-size:.86rem;color:var(--gold-d);margin-top:.8rem;line-height:1.7;word-break:auto-phrase}" : "")
    + (faqItems.length ? "\n.faq h3{font-size:.98rem;font-weight:500;color:var(--char);margin:1.4rem 0 .4rem;line-height:1.6}\n.faq p{font-size:.92rem;word-break:auto-phrase}" : "");
  // 答えの中の「髪質改善ナノピコトリートメント」は、ページで最初の1か所だけ /nanopico/ へのリンクにする（2026-12-03 本人GO）。
  // 構造化データ（FAQPage）の文は f.a のままなので、画面の文字と食い違わない。
  let nanopicoLinked = false;
  const faqAnswer = (a) => {
    const s = esc(a);
    if (nanopicoLinked || !s.includes(NANOPICO_NAME)) return s;
    nanopicoLinked = true;
    return s.replace(NANOPICO_NAME, `<a href="/nanopico/">${NANOPICO_NAME}</a>`);
  };
  const faqHtml = faqItems.length
    ? `<h2>よくある質問</h2>\n<div class="faq">\n${faqItems.map((f) => `<h3>Q. ${esc(f.q)}</h3>\n<p>${faqAnswer(f.a)}</p>`).join("\n")}\n</div>\n`
    : "";
  const products = shown.map((p) =>
    `<li><span class="pn">${esc(p.name)}</span>${p.forWhom ? `<span class="pw">${esc(p.forWhom)}</span>` : ""}${p.desc ? `<span class="pd">${esc(p.desc)}</span>` : ""}</li>`
  ).join("\n");
  const others = Object.keys(TYPE_PAGES).filter((k) => k !== key).map((k) =>
    `<li><a href="${typeUrl(k)}">${esc(TYPES[k].title)}<span>${esc(TYPES[k].sub)}</span></a></li>`
  ).join("\n");
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "橋元リョウイチ", "item": SITE + "/" },
        { "@type": "ListItem", "position": 2, "name": "シャンプー診断", "item": SITE + "/shampoo/" },
        { "@type": "ListItem", "position": 3, "name": `${t.title}（${t.sub}）`, "item": url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": title,
      "url": url,
      "inLanguage": "ja",
      "isPartOf": { "@id": SITE + "/#website" },
      "author": { "@id": SITE + "/#person" },
    },
  ];
  if (faqItems.length) ld.push({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqItems.map((f) => ({ "@type": "Question", "name": f.q, "acceptedAnswer": { "@type": "Answer", "text": f.a } })),
  });
  return `<!DOCTYPE html>
<!-- このページは scripts/build-seo-pages.js が shampoo/index.html の TYPES から書き出したもの。直接直さないこと -->
<html lang="ja">
<head>
<meta charset="UTF-8">
<script src="/measure.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="application-name" content="橋元リョウイチ">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta name="theme-color" content="#B8965A">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/shampoo/og-shampoo.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:site_name" content="橋元リョウイチ">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400&family=Noto+Sans+JP:wght@400;500&display=swap" rel="stylesheet">
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--cream:#F8F5F0;--ivory:#F2EBE0;--gold:#B8956A;--gold-l:#D4B896;--gold-d:#8A6843;--char:#28221C;--char2:#4A3E34;--muted:#8A7A6A;--border:rgba(184,149,106,0.22);--serif:"Cormorant Garamond",Georgia,serif;--sans:"Noto Sans JP",sans-serif;--r:3px}
html{font-size:17px}
body{background:var(--cream);color:var(--char2);font-family:var(--sans);line-height:1.9;-webkit-text-size-adjust:100%}
a{color:var(--gold-d)}
.top{text-align:center;padding:1.2rem 1rem;border-bottom:1px solid var(--border)}
.top a{text-decoration:none;color:var(--char);font-family:var(--serif);font-size:1.25rem;letter-spacing:.06em}
.top a span{display:block;font-family:var(--sans);font-size:.68rem;letter-spacing:.14em;color:var(--gold)}
main{max-width:680px;margin:0 auto;padding:1.4rem 1.5rem 3rem}
.crumb{font-size:.74rem;color:var(--muted);margin-bottom:1.6rem}
.crumb a{color:var(--muted)}
.hero{text-align:center;margin-bottom:1.8rem}
.hero img{width:46%;max-width:220px;aspect-ratio:896/1200;height:auto;object-fit:contain}
.eye{font-size:.7rem;letter-spacing:.16em;color:var(--gold);margin-top:.6rem}
h1{font-size:1.35rem;font-weight:500;color:var(--char);line-height:1.55;margin:.4rem 0 .6rem}
.type{font-family:var(--serif);font-size:1.3rem;color:var(--char)}
.type span{display:block;font-family:var(--sans);font-size:.82rem;color:var(--muted)}
.lead{margin:1.2rem 0}${extraCss}
h2{font-size:1.08rem;font-weight:500;color:var(--char);margin:2.4rem 0 .9rem;padding-left:.7rem;border-left:2px solid var(--gold)}
.alert{background:#fdf3ef;border:1px solid #e8c9bd;color:#8a4a3a;border-radius:var(--r);padding:.8rem 1rem;font-size:.88rem;margin:1rem 0}
ol.advice{padding-left:1.4em}
ol.advice li{margin:.5rem 0}
.note{font-size:.8rem;color:var(--muted);margin-top:.8rem}
ul.prods{list-style:none}
ul.prods li{border-bottom:1px dotted var(--border);padding:.8rem 0}
.pn{display:block;font-weight:500;color:var(--char)}
.pw{display:block;font-size:.82rem;color:var(--gold-d)}
.pd{display:block;font-size:.84rem}
.cta{text-align:center;margin:2.4rem 0 1rem;padding:1.6rem 1rem;background:rgba(255,255,255,.6);border:1px solid var(--border);border-radius:var(--r)}
.cta p{font-size:.88rem;margin-bottom:1rem}
.btn{display:inline-block;background:var(--gold);color:#fff;text-decoration:none;padding:.85rem 1.6rem;border-radius:999px;font-size:.95rem;letter-spacing:.04em}
@media (hover:hover) and (pointer:fine){.btn:hover{background:var(--gold-d)}}
ul.others{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:.5rem}
ul.others a{display:block;text-decoration:none;background:rgba(255,255,255,.55);border:1px solid var(--border);border-radius:var(--r);padding:.6rem .7rem;font-family:var(--serif);font-size:1rem;color:var(--char);line-height:1.3;height:100%}
ul.others a span{display:block;font-family:var(--sans);font-size:.7rem;color:var(--muted);margin-top:.2rem;line-height:1.5}
.author{font-size:.86rem;margin-top:2.4rem;padding-top:1.2rem;border-top:1px solid var(--border)}
footer{text-align:center;font-size:.74rem;color:var(--muted);padding:1.6rem 1rem 2.4rem;border-top:1px solid var(--border)}
footer a{color:var(--muted)}
</style>
</head>
<body>
<header class="top"><a href="/shampoo/"><span>Hair Identity</span>成分で選ぶシャンプー診断</a></header>
<main>
<nav class="crumb" aria-label="現在地"><a href="/">橋元リョウイチ</a> › <a href="/shampoo/">シャンプー診断</a> › ${esc(t.title)}</nav>
<div class="hero">
<img src="${charImg(key)}" alt="${esc(t.title)}タイプのキャラクター" width="896" height="1200">
<p class="eye">${esc(t.badge)}</p>
<h1>${esc(cfg.h1)}</h1>
<p class="type">${esc(t.title)}<span>${esc(t.sub)}</span></p>
${cfg.byline ? `<p class="by">${esc(BYLINE_LEAD)}選びました。</p>\n` : ""}</div>
<p class="lead">成分で選ぶシャンプー診断の11タイプのひとつ、<b>${esc(t.title)}</b>（${esc(t.sub)}）のケアの考え方と、候補になるシャンプーをまとめました。どのシャンプーが1位になるかは、なりたい仕上がり（しっとり・サラサラ・ボリュームなど）や頭皮の状態で変わります。11問の診断で、あなたの答えに合う順に並べられます。</p>
${t.alert ? `<p class="alert">${esc(t.alert)}</p>\n` : ""}<h2>${esc(t.title)}タイプのケアのポイント</h2>
<ol class="advice">
${advice}
</ol>
${notes}
<h2>${esc(t.title)}タイプで候補になるシャンプー（順不同）</h2>
<ul class="prods">
${products}
</ul>
<p class="note">並び順と1位は、11問の答えで決まります。購入ページへのリンクは、診断の結果画面にあります。</p>
${faqHtml}<div class="cta">
<p>自分がこのタイプかどうか、どれが1位になるかを確かめる</p>
<a class="btn" href="/shampoo/">11問のシャンプー診断をはじめる（無料）</a>
</div>
<h2>ほかの10タイプ</h2>
<ul class="others">
${others}
</ul>
<p class="author">監修：<a href="/">橋元リョウイチ</a>｜東京・原宿のフリーランス美容師（GO TODAY SHAiRE SALON 原宿本店）。美容師歴20年以上。</p>
</main>
<footer><a href="/shampoo/">シャンプー診断</a> ・ <a href="/">橋元リョウイチ</a> ・ <a href="/privacy/">プライバシーポリシー</a></footer>
</body>
</html>
`;
}

// ---- ④ 髪熟語ごとのシェア用ページ /shampoo/k/<ローマ字>/（2026-12-09 本人GO） ----
// 結果をX・Threads・LINEに載せたとき、リンクの絵にその人の髪熟語が大きく出るようにするためのページ。
// 中身は75通りで薄いので、検索には出さない（noindex）。sitemap にも載せない。購入リンクは置かない。
const jukugoUrl = (e) => `/${JK.DIR}/${e.slug}/`;
function renderJukugoPage(e) {
  const url = SITE + jukugoUrl(e);
  const [sNow, sWant] = e.scalp, [th, hw] = e.hair;
  const title = `髪熟語「${e.code}」（${e.yomi}）｜成分で選ぶシャンプー診断`;
  const ogTitle = `髪熟語「${e.code}」｜成分で選ぶシャンプー診断`;
  const description = `${e.line}。成分で選ぶシャンプー診断の結果を漢字4文字で表した「髪熟語（かみじゅくご）」です。11問・無料で、あなたの髪熟語もわかります。`;
  const row = (lbl, a, b) => `<dt>${esc(lbl)}</dt><dd><span class="nw">${esc(a[0])}（${esc(a[2])}）</span> <span class="nw"><span class="ar">→</span>${esc(b[0])}（${esc(b[2])}）</span></dd>`;
  return `<!DOCTYPE html>
<!-- このページは scripts/build-seo-pages.js が shampoo/index.html の髪熟語の表から書き出したもの。直接直さないこと -->
<html lang="ja">
<head>
<meta charset="UTF-8">
<script src="/measure.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex, follow">
<meta name="application-name" content="橋元リョウイチ">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta name="theme-color" content="#B8965A">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${url}${JK.CARD_FILE}?v=${JK.CARD_VERSION}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`髪熟語「${e.code}」（${e.yomi}）`)}">
<meta property="og:site_name" content="橋元リョウイチ">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400&family=Noto+Sans+JP:wght@400;500&display=swap" rel="stylesheet">
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{--cream:#F8F5F0;--ivory:#F2EBE0;--gold:#B8956A;--gold-l:#D4B896;--gold-d:#8A6843;--char:#28221C;--char2:#4A3E34;--muted:#8A7A6A;--border:rgba(184,149,106,0.22);--serif:"Cormorant Garamond",Georgia,serif;--mincho:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif;--sans:"Noto Sans JP",sans-serif;--r:3px}
html{font-size:17px}
body{background:var(--cream);color:var(--char2);font-family:var(--sans);line-height:1.9;-webkit-text-size-adjust:100%}
a{color:var(--gold-d)}
.top{text-align:center;padding:1.2rem 1rem;border-bottom:1px solid var(--border)}
.top a{text-decoration:none;color:var(--char);font-family:var(--serif);font-size:1.25rem;letter-spacing:.06em}
.top a span{display:block;font-family:var(--sans);font-size:.68rem;letter-spacing:.14em;color:var(--gold)}
main{max-width:620px;margin:0 auto;padding:1.8rem 1.5rem 3rem}
.jk{text-align:center;background:rgba(255,255,255,.6);border:1px solid var(--border);border-radius:var(--r);padding:1.4rem 1rem 1.2rem}
.lbl{font-size:.74rem;letter-spacing:.12em;color:var(--gold-d)}
h1{font-family:var(--mincho);font-size:3rem;font-weight:500;letter-spacing:.2em;text-indent:.2em;color:var(--char);line-height:1.3;margin:.2rem 0 0}
.yomi{font-size:.82rem;letter-spacing:.16em;color:var(--muted);margin-bottom:.8rem}
dl{display:inline-grid;grid-template-columns:auto auto;column-gap:.8rem;row-gap:.2rem;text-align:left;font-size:.88rem;line-height:1.6}
dt{color:var(--gold-d);white-space:nowrap}
.nw{white-space:nowrap}
.ar{color:var(--gold);margin-right:.3rem}
@media (max-width:519px){dd .nw{display:block}}
.lead{margin:1.4rem 0;font-size:.94rem;word-break:auto-phrase}
.cta{text-align:center;margin:1.8rem 0 1rem;padding:1.5rem 1rem;background:var(--char);color:var(--cream);border-radius:var(--r)}
.cta .q{font-family:var(--mincho);font-size:1.35rem;letter-spacing:.06em;margin-bottom:.3rem}
.cta p{font-size:.84rem;color:var(--gold-l);margin-bottom:1rem;word-break:auto-phrase}
.btn{display:inline-block;background:var(--gold);color:#fff;text-decoration:none;padding:.85rem 1.6rem;border-radius:999px;font-size:.95rem;letter-spacing:.04em}
@media (hover:hover) and (pointer:fine){.btn:hover{background:var(--gold-d)}}
.more{text-align:center;font-size:.84rem;margin-top:.6rem}
.author{font-size:.84rem;margin-top:2.2rem;padding-top:1.2rem;border-top:1px solid var(--border)}
footer{text-align:center;font-size:.74rem;color:var(--muted);padding:1.6rem 1rem 2.4rem;border-top:1px solid var(--border)}
footer a{color:var(--muted)}
</style>
</head>
<body>
<header class="top"><a href="/shampoo/"><span>Hair Identity</span>成分で選ぶシャンプー診断</a></header>
<main>
<div class="jk">
<p class="lbl">髪熟語（かみじゅくご）</p>
<h1>${esc(e.code)}</h1>
<p class="yomi">${esc(e.yomi)}</p>
<dl>${row("頭皮", sNow, sWant)}${row("髪", th, hw)}</dl>
</div>
<p class="lead">髪熟語は、<a href="/shampoo/">成分で選ぶシャンプー診断</a>の結果を、漢字4文字で表したものです。前の2文字が「今の頭皮」と「髪の太さ」、後ろの2文字が「なりたい頭皮」と「なりたい髪」。「${esc(e.code)}」は、${esc(e.line.split(" → ")[0])}の人が、${esc(e.line.split(" → ")[1])}を目指す、という意味です。</p>
<div class="cta">
<p class="q">あなたの髪熟語は？</p>
<p>11問・2〜3分・無料。あなたの答えに合う成分のシャンプーも、順番に並びます。</p>
<a class="btn" href="/shampoo/?from=jukugo">11問の診断をはじめる</a>
</div>
<p class="more"><a href="/shampoo/#kamijukugo">髪熟語の字の一覧を見る</a></p>
<p class="author">監修：<a href="/">橋元リョウイチ</a>｜東京・原宿のフリーランス美容師（GO TODAY SHAiRE SALON 原宿本店）。美容師歴20年以上。</p>
</main>
<footer><a href="/shampoo/">シャンプー診断</a> ・ <a href="/">橋元リョウイチ</a> ・ <a href="/privacy/">プライバシーポリシー</a></footer>
</body>
</html>
`;
}

// ---- ③ sitemap.xml の11タイプ分 ----
function renderSitemap(xml) {
  const lastmod = (xml.match(/<lastmod>([^<]*)<\/lastmod>/) || [])[1] || new Date().toISOString().slice(0, 10);
  const rows = Object.keys(TYPE_PAGES).map((k) =>
    `  <url>\n    <loc>${SITE}${typeUrl(k)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`
  ).join("\n");
  const block = `  <!-- TYPE-PAGES:START（scripts/build-seo-pages.js が書き出す） -->\n${rows}\n  <!-- TYPE-PAGES:END -->`;
  if (xml.includes("<!-- TYPE-PAGES:START")) {
    return xml.replace(/  <!-- TYPE-PAGES:START[\s\S]*?<!-- TYPE-PAGES:END -->/, block);
  }
  return xml.replace("</urlset>", block + "\n</urlset>");
}

// ---- 本体 ----
function main() {
  const app = readFile(APP);
  if (app == null) { console.error("✗ " + APP + " が読めません"); process.exit(1); }
  const TYPES = loadTypes(app);
  const J = loadJukugo(app);
  for (const k of Object.keys(TYPES)) if (!TYPE_PAGES[k]) { console.error(`✗ TYPES に新しいタイプ「${k}」があります。scripts/build-seo-pages.js の TYPE_PAGES に見出しを足してください`); process.exit(1); }
  for (const k of Object.keys(TYPE_PAGES)) if (!TYPES[k]) { console.error(`✗ TYPE_PAGES の「${k}」がアプリの TYPES にありません`); process.exit(1); }

  const S = "<!-- SEO-ABOUT:START", E = "<!-- SEO-ABOUT:END -->";
  const si = app.indexOf(S), ei = app.indexOf(E);
  if (si < 0 || ei < 0 || ei < si) { console.error("✗ " + APP + " に SEO-ABOUT の目印がありません"); process.exit(1); }
  const startTagEnd = app.indexOf("-->", si) + 3;
  const newApp = app.slice(0, startTagEnd) + "\n" + renderAbout(TYPES, J) + "\n" + app.slice(ei);

  const outputs = [[APP, newApp]];
  for (const k of Object.keys(TYPE_PAGES)) outputs.push([`shampoo/type/${TYPE_PAGES[k].slug}/index.html`, renderTypePage(k, TYPES)]);
  const sm = readFile(SITEMAP);
  if (sm != null) outputs.push([SITEMAP, renderSitemap(sm)]);
  const jkEntries = JK.loadJukugoShare(app);
  for (const e of jkEntries) outputs.push([`${JK.DIR}/${e.slug}/index.html`, renderJukugoPage(e)]);
  // 絵（shampoo/k/<ローマ字>/card.png）は build-jukugo-cards.js が書き出す。控え（cards.json）と今の表が合っているか
  const cardsRaw = readFile(`${JK.DIR}/cards.json`);
  const cards = cardsRaw ? JSON.parse(cardsRaw) : {};
  const cardExists = (rel) => {
    if (!CHECK) return fs.existsSync(path.join(ROOT, rel));
    try { execSync(`git cat-file -e :${rel}`, { cwd: ROOT, stdio: "ignore" }); return true; } catch (e) { return false; }
  };
  const staleCards = jkEntries.filter((e) => cards[e.slug] !== JK.cardKey(e) || !cardExists(`${JK.DIR}/${e.slug}/${JK.CARD_FILE}`)).map((e) => e.code);
  if (staleCards.length) {
    console.error(`✗ 髪熟語の絵が古いか、ありません（${staleCards.length}件：${staleCards.slice(0, 5).join("・")}${staleCards.length > 5 ? "…" : ""}）`);
    console.error("  → `node scripts/build-jukugo-cards.js` を実行し、shampoo/k/ の絵と cards.json もコミットに含めてください（髪熟語の字・意味・絵の見た目を変えたときに起きます）");
    process.exit(1);
  }

  if (CHECK) {
    // sitemap の lastmod は sync-sitemap.sh がコミット時に動かすので比べない
    const norm = (rel, s) => (rel === SITEMAP ? s.replace(/<lastmod>[^<]*<\/lastmod>/g, "<lastmod/>") : s);
    const stale = outputs.filter(([rel, want]) => { const have = readFile(rel); return have == null || norm(rel, have) !== norm(rel, want); }).map(([rel]) => rel);
    if (stale.length) {
      console.error("✗ 検索向けページが最新ではありません: " + stale.join(", "));
      console.error("  → `node scripts/build-seo-pages.js` を実行し、書き出されたファイルもコミットに含めてください（タイプ名・説明・商品を変えたときに起きます）");
      process.exit(1);
    }
    console.log("✓ 検索向けページ（/shampoo/ の説明・11タイプのページ・sitemap）と髪熟語のシェア用ページ・絵（75通り）は最新");
    return;
  }
  let changed = 0;
  for (const [rel, body] of outputs) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p) && fs.readFileSync(p, "utf8") === body) continue;
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
    console.log("書き出し: " + rel);
    changed++;
  }
  console.log(changed ? `✓ ${changed} ファイルを書き出しました` : "✓ 変更なし（すべて最新）");
}
main();
