import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputPath = resolve(fileURLToPath(new URL('../public/merch/catalogue-jp.json', import.meta.url)));
const categoryUrl = 'https://shop.yostar.co.jp/products/list?category_id=120';

// The Japanese shop currently returns a Cloudflare block to automated requests.
// These entries are the product names and prices exposed in the shop's public search index.
const products = [
  ['26年5月 JR秋葉原駅店 アクリルスタンド アーミヤ', 2200, 1],
  ['26年5月 JR秋葉原駅店 アクリルスタンド レイ', 2200, 1],
  ['26年5月 JR秋葉原駅店 アクリルスタンド ハルカ', 2200, 1],
  ['26年5月 JR秋葉原駅店 缶バッジセット（アーミヤ/レイ/ハルカ）', 1650, 1],
  ['26年5月 JR秋葉原駅店 ランダムブロマイド（全6種・単品販売のみ）', 330, 1],
  ['26年5月 JR秋葉原駅店 B2タペストリー アーミヤ', 3300, 1],
  ['26年5月 JR秋葉原駅店 B2タペストリー レイ', 3300, 1],
  ['26年5月 JR秋葉原駅店 B2タペストリー ハルカ', 3300, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド トラゴーディア', 2200, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド シャレム', 2200, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド ステインレス', 2200, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド キャサリン', 2200, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド バグパイプ', 2200, 1],
  ['25年11月 JR秋葉原駅店 アクリルスタンド ホルン', 2200, 1],
  ['25年11月 JR秋葉原駅店 トレーディング缶バッジ', 2640, 1],
  ['25年11月 JR秋葉原駅店 ポストカードセット トラゴーディア&シャレム', 1100, 1],
  ['25年11月 JR秋葉原駅店 ポストカードセット ステインレス＆キャサリン', 1100, 1],
  ['25年11月 JR秋葉原駅店 ポストカードセット バグパイプ＆ホルン', 1100, 1],
  ['25年11月 JR秋葉原駅店 アイマスク ファントム', 1980, 1],
  ['25年11月 JR秋葉原駅店 アイマスク ミス・クリスティーン', 1980, 1],
  ['アークナイツ「焔燼曙明/RISE FROM EMBER」Tシャツ L', 2750, 3],
  ['アークナイツ「焔燼曙明/RISE FROM EMBER」Tシャツ XL', 2750, 3],
  ['アークナイツ「焔燼曙明/RISE FROM EMBER」モバイルアクセサリーケース', 1980, 3],
  ['25年4月 JR秋葉原駅店 アクリルスタンド ヴィーナ・ヴィクトリア', 1650, 3],
  ['25年4月 JR秋葉原駅店 アクリルスタンド インドラ', 1650, 3],
  ['25年4月 JR秋葉原駅店 アクリルスタンド モーガン', 1650, 3],
  ['25年4月 JR秋葉原駅店 アクリルスタンド ダグザ', 1650, 3],
  ['25年4月 JR秋葉原駅店 折りたたみモバイルスタンド ロドス', 3500, 3],
  ['25年4月 JR秋葉原駅店 折りたたみモバイルスタンド ヴィクトリア', 3500, 3],
  ['25年4月 JR秋葉原駅店 フェイクレザーマウスパッド ロドス', 3000, 3],
  ['25年4月 JR秋葉原駅店 フェイクレザーマウスパッド ヴィクトリア', 3000, 3],
  ['JR秋葉原駅店 アクリルスタンド シルバーアッシュ', 1650, 3],
  ['JR秋葉原駅店 アクリルスタンド クリフハート', 1650, 3],
  ['JR秋葉原駅店 アクリルスタンド プラマニクス', 1650, 3],
  ['JR秋葉原駅店 アクリルスタンド ノーシス', 1650, 3],
  ['JR秋葉原駅店 アクリルスタンド デーゲンブレヒャー', 1650, 3],
  ['JR秋葉原駅店 アクリルスタンド ハロルド', 1650, 3],
  ['アークナイツ マスキングテープ', 880, 3],
  ['アークナイツ OPPテープ カランド貿易', 1000, 3],
  ['アークナイツ ユカタン&スキウース ミニキャラ クリアカード', 440, 3],
  ['アークナイツ ユカタン&スキウース ミニキャラ アクリルスタンド', 1100, 4],
  ['アークナイツ 銀心湖鉄道 パスケース', 1650, 4],
  ['アークナイツ 銀心湖鉄道 トラベルポーチ', 1800, 4],
  ['アークナイツ 銀心湖鉄道 ウイスキーグラス', 2000, 4],
  ['アークナイツ 銀心湖鉄道 ステンレスボトル', 3080, 4],
  ['アークナイツ プラマニクスのしっぽ柄ネックピロー（描き起こしミニキャラアクキーセット）', 3850, 4],
  ['JR秋葉原駅店 アクリルスタンド アーミヤ 第2弾', 1650, 4],
  ['JR秋葉原駅店 アクリルスタンド ケルシー', 1650, 4],
  ['JR秋葉原駅店 アクリルスタンド アスカロン', 1650, 4],
  ['JR秋葉原駅店 アクリルスタンド オッダ', 1650, 4],
  ['JR秋葉原駅店 アクリルスタンド アロマ', 1650, 4],
  ['JR秋葉原駅店 ホログラム缶バッジセット', 2200, 4],
  ['JR秋葉原駅店 PRTS強化ガラス保護フィルム iPhone SE用', 1980, 4],
  ['JR秋葉原駅店 PRTS強化ガラス保護フィルム iPhone14用', 1980, 4],
  ['JR秋葉原駅店 PRTS強化ガラス保護フィルム iPhone15用', 1980, 4],
  ['JR秋葉原駅店 PRTS強化ガラス保護フィルム iPhone15pro用', 1980, 4],
  ['JR秋葉原駅店 源石花コースター', 1100, 4],
  ['JR秋葉原駅店 純正源石ワイヤレスモバイルチャージャー', 4620, 4],
  ['JR秋葉原駅店 アクリルスタンド アーミヤ', 1650, 4],
  ['JR秋葉原駅店 アクリルスタンド サベージ', 1650, 4],
];

function category(title) {
  if (/book|art|ブック|画集|イラスト/.test(title.toLowerCase())) return 'book';
  if (/tシャツ|apparel|帽子|衣/.test(title.toLowerCase())) return 'apparel';
  if (/glass|ボトル|ポーチ|パスケース|マウス|チャージャー|ケース|コースター|テープ|フィルム|ネックピロー/.test(title.toLowerCase())) return 'lifestyle';
  if (/collab|コラボ|聯名/.test(title.toLowerCase())) return 'collaboration';
  return 'collectible';
}

function slug(value) {
  return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 90);
}

const entries = products.map(([title, amount, page]) => ({
  id: `jp-${slug(title)}`,
  market: 'JP',
  lang: 'ja',
  category: category(title),
  title,
  brand: 'Yostar OFFICIAL SHOP',
  description: `日本官方商品目錄 · ${title}`,
  keywords: `アークナイツ Arknights ${title}`,
  price: { amount, currency: 'JPY' },
  sources: [{ name: 'Yostar OFFICIAL SHOP', url: `${categoryUrl}&pageno=${page}` }],
}));

await writeFile(outputPath, `${JSON.stringify({
  sourceUrls: [categoryUrl],
  sourceNote: '日本官方站目前對自動請求回傳 Cloudflare。此檔為公開搜尋索引可確認的商品快照。',
  entries,
})}\n`, 'utf8');
console.log(`JP: ${entries.length} entries`);
