// 版の保存（上書きせずに versions/vN/ に残す）
//
// 使い方（baseball-scorebook フォルダで実行）:
//   node tools/make-version.js <番号> "<変更内容>"            … いまのファイルを vN として保存
//   node tools/make-version.js <番号> "<変更内容>" <commit>   … 過去のコミットから vN を作る
//   node tools/make-version.js --rebuild                       … tools/versions.json から全部作り直す
//
// 保存した版は https://…/baseball-scorebook/versions/vN/ で開ける。
// 過去の版は最新版と記録が混ざらないよう、別の保存場所（localStorage のキー）を使う。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const LIST = path.join(__dirname, 'versions.json');
const FILES = ['index.html', 'css/styles.css', 'js/app.js'];

const readList = () => (fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : []);
const today = () => new Date().toLocaleDateString('sv-SE');
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function source(file, commit) {
  if (!commit) return fs.readFileSync(path.join(ROOT, file), 'utf8');
  return execFileSync('git', ['show', `${commit}:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function writeVersion(entry, commit) {
  const dir = path.join(ROOT, 'versions', `v${entry.v}`);
  for (const file of FILES) {
    let text = source(file, commit);
    if (file === 'index.html') {
      const banner = `<div style="background:#fff3cd;color:#664d03;padding:10px 14px;font-size:14px;line-height:1.5;border-bottom:1px solid #e6d28a">` +
        `これは<b>過去の版 V${entry.v}</b>（${esc(entry.date)}）です。記録は最新版とは別に保存されます。` +
        ` <a href="../../" style="color:#1a5c2e;font-weight:700">最新版を開く</a> ／ <a href="../" style="color:#1a5c2e">版の一覧</a></div>`;
      text = text.replace(/<body>/, `<body>\n  ${banner}`);
      text = text.replace(/<title>(.*?)<\/title>/, `<title>$1（V${entry.v}）</title>`);
    }
    if (file === 'js/app.js') {
      // 最新版の記録を古い版が書きかえないよう、保存場所の名前を変える
      text = text.replace(/'baseball_scorebook_/g, `'baseball_scorebook_archive_v${entry.v}_`);
    }
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
}

function writeIndex(list) {
  const rows = [...list].sort((a, b) => b.v - a.v).map((e, i) => `
      <li>
        <div class="head"><b>V${e.v}</b>${i === 0 ? '<span class="new">最新</span>' : ''}<span class="date">${esc(e.date)}</span></div>
        <p>${esc(e.notes)}</p>
        <a href="v${e.v}/">V${e.v}を開く</a>
      </li>`).join('');
  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>野球スコアブック 版の一覧</title>
  <style>
    body { margin: 0; font-family: "Hiragino Sans", "Noto Sans JP", "Yu Gothic", Meiryo, sans-serif; background: #f3f4ee; color: #1a1a1a; }
    header { background: #1a5c2e; color: #fff; padding: 18px 16px; }
    header h1 { margin: 0; font-size: 20px; }
    header p { margin: 6px 0 0; font-size: 13px; opacity: .9; }
    main { max-width: 640px; margin: 0 auto; padding: 12px; }
    .latest { display: block; text-align: center; background: #1a5c2e; color: #fff; text-decoration: none; font-weight: 700; padding: 14px; border-radius: 12px; margin: 6px 0 14px; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { background: #fff; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .head { display: flex; align-items: center; gap: 8px; }
    .head b { font-size: 18px; color: #1a5c2e; }
    .new { background: #e3f3e6; color: #1a5c2e; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 10px; }
    .date { margin-left: auto; font-size: 12px; color: #5f6368; }
    li p { margin: 6px 0 8px; font-size: 14px; line-height: 1.6; }
    li a { color: #1a5c2e; font-weight: 700; font-size: 14px; }
    .note { font-size: 13px; color: #5f6368; line-height: 1.6; }
  </style>
</head>
<body>
  <header>
    <h1>⚾ 野球スコアブック 版の一覧</h1>
    <p>更新するたびに、前の版も上書きせずに残しています。</p>
  </header>
  <main>
    <a class="latest" href="../">最新版を開く</a>
    <p class="note">過去の版は、最新版とは別の場所に記録を保存します（最新版の記録は変わりません）。</p>
    <ul>${rows}
    </ul>
  </main>
</body>
</html>
`;
  fs.mkdirSync(path.join(ROOT, 'versions'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'versions', 'index.html'), html);
}

const args = process.argv.slice(2);
let list = readList();
if (args[0] === '--rebuild') {
  for (const e of list) writeVersion(e, e.commit);
} else {
  const v = parseInt(args[0], 10);
  const notes = args[1];
  const commit = args[2] || null;
  if (!v || !notes) {
    console.error('使い方: node tools/make-version.js <番号> "<変更内容>" [commit]');
    process.exit(1);
  }
  if (!commit) {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const m = html.match(/app\.js\?v=(\d+)/);
    if (!m || +m[1] !== v) {
      console.error(`index.html の ?v= が ${m && m[1]} です。先に ?v=${v} に上げてください。`);
      process.exit(1);
    }
  }
  if (list.some(e => e.v === v) && fs.existsSync(path.join(ROOT, 'versions', `v${v}`)) && !process.env.FORCE) {
    console.error(`V${v} はもうあります（上書きしません）。新しい番号を使ってください。`);
    process.exit(1);
  }
  const entry = { v, commit: commit || '', date: today(), notes };
  list = [...list.filter(e => e.v !== v), entry].sort((a, b) => a.v - b.v);
  writeVersion(entry, commit);
  fs.writeFileSync(LIST, JSON.stringify(list, null, 2) + '\n');
}
writeIndex(list);
console.log('保存した版:', list.map(e => `V${e.v}`).join(' '));
