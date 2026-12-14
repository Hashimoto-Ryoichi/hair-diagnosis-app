#!/bin/sh
# Hair Identity — 参照ドキュメントの腐り検査（Amazon審査却下の再発防止）
#
# 経緯（2026-07-29）:
#   shampoo-appスキルの references/latest_index.html が2026-07-16版のまま放置され、
#   廃止済みアソシエイトID hairidentity-22 を含んでいた。これを作業ベースにすれば
#   2度の審査却下の直接原因（未登録IDの混入）をそのまま再発させる状態だった。
#
# 対策の考え方: 「気をつける」では防げない。腐る情報をドキュメントから消し、
#   残っていないことを機械が毎回確かめる。
#
# 検査:
#   1. スキル配下に廃止IDのベタ書きが無い（履歴・教訓としての言及は除外）
#   2. スキル配下に index.html のコピーが無い（コピーは必ず腐る）
#
# pre-commit から呼ばれる。スキルが見つからない環境（CI等）では黙って通す。

EXPECT_FILE="$(dirname "$0")/check-affiliate.sh"
OLDS=$(sed -n 's/^OLDS="\(.*\)"$/\1/p' "$EXPECT_FILE")
err=0

# スキルはプラグイン配下にあり、更新でパスが変わりうるのでglobで探す
# パスに空白（Application Support）が含まれるため、$(...)を素で回すと単語分割で壊れる。
# 必ずNUL区切りで受け取ること（2026-07-29、この書き方を誤って検査が素通りした）。
# 2026-12-14：スキルは11/21から skills-plugin ではなく <id>/<id>/rpm/plugin_*/skills/ に置かれるようになり、
#   ここで見つからずに exit 0 ＝ スキルも docs/ も検査せずに素通りしていた。→ 全体から探し、見つからなくても docs/ の検査は続ける
#   （local_*/outputs/ にある昔の複製は、アプリが読まないので除く）
BASE="$HOME/Library/Application Support/Claude/local-agent-mode-sessions"
tmplist=$(mktemp)
[ -d "$BASE" ] && find "$BASE" -maxdepth 8 -type d -name "shampoo-app" -not -path "*/local_*" -not -path "*/outputs/*" > "$tmplist" 2>/dev/null
if [ -s "$tmplist" ]; then echo "  （スキルの検査：$(wc -l < "$tmplist" | tr -d ' ') か所）"; else echo "  （スキルが見つからないので、スキルの検査は省略して docs/ だけ見ます）"; fi

while IFS= read -r dir; do
  # 1) 廃止IDのベタ書き（「廃止」「却下」「旧」を含む行＝教訓として書いている行は除く）
  for old in $OLDS; do
    hits=$(grep -rn "$old" "$dir" 2>/dev/null | grep -v "廃止\|却下\|旧ID\|OLDS\|再発")
    if [ -n "$hits" ]; then
      echo "✗ ドキュメント検査: スキルに廃止ID($old)がベタ書きされています" >&2
      echo "$hits" >&2
      echo "  → IDは書かず「check-affiliate.sh の EXPECT= 行が正本」と書くこと" >&2
      err=1
    fi
  done

  # 2) index.html のコピー
  copies=$(find "$dir" -name "*.html" 2>/dev/null)
  if [ -n "$copies" ]; then
    echo "✗ ドキュメント検査: スキル内に index.html のコピーがあります（必ず腐ります）" >&2
    echo "$copies" >&2
    echo "  → 削除し、本番 ~/hair-diagnosis-app/shampoo/index.html を読ませること" >&2
    err=1
  fi
  # パイプ内サブシェルだとerrが親に返らないため、失敗をファイルに残す
  [ "$err" = "1" ] && touch "$tmplist.ng"
done < "$tmplist"

if [ -f "$tmplist.ng" ]; then err=1; fi
rm -f "$tmplist" "$tmplist.ng"

# 3) リポジトリ内 docs/ の腐り（2026-09-13 追加）
#    スキルだけ見ていたため、docs/affiliate-url-departments.md が廃止ID hairidentity-22 を
#    「現行ID」として書いたまま放置されていた。スキルと同じ基準でここも見張る。
ROOT=$(cd "$(dirname "$0")/.." && pwd)
if [ -d "$ROOT/docs" ]; then
  for old in $OLDS; do
    hits=$(grep -rn "$old" "$ROOT/docs" 2>/dev/null | grep -v "廃止\|却下\|旧ID\|OLDS\|再発\|永久に禁止\|混入して")
    if [ -n "$hits" ]; then
      echo "✗ ドキュメント検査: docs/ に廃止ID($old)がベタ書きされています" >&2
      echo "$hits" >&2
      echo "  → IDは書かず「check-affiliate.sh の EXPECT= 行が正本」と書くこと" >&2
      err=1
    fi
  done
  # アプリの置き場所（shampoo/index.html）の書き間違い
  stale=$(grep -rn "hair-diagnosis-app/index\.html\|(\.\./index\.html)" "$ROOT/docs" 2>/dev/null)
  if [ -n "$stale" ]; then
    echo "✗ ドキュメント検査: docs/ が旧パス（ルートの index.html）を指しています" >&2
    echo "$stale" >&2
    echo "  → アプリ本体は shampoo/index.html。ルートの index.html は本人ページ" >&2
    err=1
  fi
fi

[ "$err" = "0" ] && echo "✓ ドキュメント検査通過（スキル・docs に廃止ID・コピー・旧パスなし）"
exit "$err"
