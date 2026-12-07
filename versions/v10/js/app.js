'use strict';

// ===== 定数 =====
const POS_SHORT = { 1: '投', 2: '捕', 3: '一', 4: '二', 5: '三', 6: '遊', 7: '左', 8: '中', 9: '右' };
const POS_LONG = { 1: 'ピッチャー', 2: 'キャッチャー', 3: 'ファースト', 4: 'セカンド', 5: 'サード', 6: 'ショート', 7: 'レフト', 8: 'センター', 9: 'ライト' };
const POS_NAME = { 1: '投手', 2: '捕手', 3: '一塁手', 4: '二塁手', 5: '三塁手', 6: '遊撃手', 7: '左翼手', 8: '中堅手', 9: '右翼手', 10: '指名打者' };
const BASE_NAME = ['一塁', '二塁', '三塁', 'ホーム'];

const HIT_TYPES = ['single', 'bunthit', 'double', 'triple', 'homerun'];
const RUNNER_ONLY = ['steal', 'wildpitch', 'pickoff'];
const ASK_FIELDER = ['single', 'bunthit', 'double', 'triple', 'homerun', 'groundout', 'flyout', 'lineout', 'sacrifice', 'sacfly', 'error', 'fc'];
const NOT_AT_BAT = ['walk', 'hbp', 'sacrifice', 'sacfly'];
const BATTER_DEFAULT = {
  single: 0, bunthit: 0, double: 1, triple: 2, homerun: 3, walk: 0, hbp: 0, error: 0, fc: 0,
  strikeout: 'out', groundout: 'out', flyout: 'out', lineout: 'out', sacrifice: 'out', sacfly: 'out'
};
const CATEGORY = {
  single: 'hit', bunthit: 'hit', double: 'hit', triple: 'hit', homerun: 'hit',
  strikeout: 'out', groundout: 'out', flyout: 'out', lineout: 'out', sacrifice: 'out', sacfly: 'out',
  walk: 'other', hbp: 'other', error: 'other', fc: 'other',
  steal: 'run', wildpitch: 'run', pickoff: 'run'
};
const HISTORY_LIMIT = 150;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const $ = (id) => document.getElementById(id);
const playerLabel = (p, order) => (p.name && p.name.trim()) || `${order}番打者`;

// 新聞・スコアブックで使われる短い表記（例：左安、遊ゴ、中飛）
function shortNotation(type, f, dp) {
  const p = f ? POS_SHORT[f] : '';
  if (dp && ['groundout', 'flyout', 'lineout'].includes(type)) return (p || '') + '併殺';
  switch (type) {
    case 'single': return p ? p + '安' : '安打';
    case 'bunthit': return p ? p + 'バ安' : 'バント安';
    case 'double': return p ? p + '2' : '二塁打';
    case 'triple': return p ? p + '3' : '三塁打';
    case 'homerun': return p ? p + '本' : '本塁打';
    case 'strikeout': return '三振';
    case 'groundout': return p ? p + 'ゴ' : 'ゴロ';
    case 'flyout': return p ? p + '飛' : '飛球';
    case 'lineout': return p ? p + '直' : '直';
    case 'sacrifice': return p ? p + '犠' : '犠打';
    case 'sacfly': return p ? p + '犠飛' : '犠飛';
    case 'walk': return '四球';
    case 'hbp': return '死球';
    case 'error': return p ? p + '失' : '失策';
    case 'fc': return p ? p + '野選' : '野選';
    case 'steal': return '盗塁';
    case 'wildpitch': return '進塁';
    case 'pickoff': return 'けん制';
  }
  return type;
}

function longLabel(type, f, dp) {
  const p = f ? POS_LONG[f] : '';
  const t = {
    single: p ? `${p}ヒット` : 'ヒット',
    bunthit: p ? `バントヒット（${p}）` : 'バントヒット',
    double: p ? `${p}へ二塁打` : '二塁打',
    triple: p ? `${p}へ三塁打` : '三塁打',
    homerun: p ? `${p}へホームラン` : 'ホームラン',
    strikeout: '三振',
    groundout: `${p}ゴロ`,
    flyout: `${p}フライ`,
    lineout: `${p}ライナー`,
    sacrifice: p ? `送りバント（${p}）` : '送りバント',
    sacfly: p ? `${p}へ犠牲フライ` : '犠牲フライ',
    walk: 'フォアボール',
    hbp: 'デッドボール',
    error: p ? `${p}のエラーで出塁` : 'エラーで出塁',
    fc: p ? `野選（${p}）で出塁` : '野選で出塁'
  }[type] || type;
  return dp ? `${t}・併殺` : t;
}

function destText(origin, d) {
  if (d === 'out') return 'アウト';
  if (d === 3) return 'ホームイン';
  if (d === origin) return 'そのまま';
  return `${BASE_NAME[d]}へ`;
}

// ===== ストレージ（端末のブラウザ内に保存・無料） =====
class Storage {
  constructor() { this.KEY = 'baseball_scorebook_archive_v10_v1'; }
  getAll() {
    try { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch { return []; }
  }
  get(id) { return this.getAll().find(g => g.id === id); }
  save(game) {
    const games = this.getAll();
    const i = games.findIndex(g => g.id === game.id);
    if (i >= 0) games[i] = game; else games.unshift(game);
    try {
      localStorage.setItem(this.KEY, JSON.stringify(games));
    } catch {
      alert('保存容量がいっぱいです。古い試合を削除してください。');
    }
  }
  delete(id) {
    localStorage.setItem(this.KEY, JSON.stringify(this.getAll().filter(g => g.id !== id)));
  }
}

// ===== 試合の進行・記録ロジック =====
class GameEngine {
  constructor(game, onChange) {
    this.game = game;
    this.onChange = onChange || (() => {});
    const saved = game.engine;
    if (saved && saved.state) {
      this.s = saved.state;
      this.plays = saved.plays || [];
      this.history = saved.history || [];
    } else {
      this.s = GameEngine.initialState(game.innings);
      this.plays = [];
      this.history = [];
    }
  }

  static initialState(n) {
    return {
      inning: 1, isTop: true, outs: 0,
      bases: [null, null, null],
      batterIndex: { away: 0, home: 0 },
      count: { balls: 0, strikes: 0, seq: [] },
      scores: { away: Array(n).fill(0), home: Array(n).fill(0) },
      hits: { away: 0, home: 0 },
      errors: { away: 0, home: 0 },
      pitchCounts: {},
      gameOver: false,
      endReason: ''
    };
  }

  get side() { return this.s.isTop ? 'away' : 'home'; }
  get defSide() { return this.s.isTop ? 'home' : 'away'; }
  team(side) { return this.game[side + 'Team']; }
  lineup(side) { return this.team(side).players; }
  total(side) { return sum(this.s.scores[side]); }

  currentBatter() {
    const L = this.lineup(this.side);
    const i = this.s.batterIndex[this.side] % L.length;
    return { ...L[i], order: i + 1, label: playerLabel(L[i], i + 1) };
  }

  currentPitcher() {
    const side = this.defSide;
    const p = this.lineup(side).find(x => +x.position === 1) || (this.team(side).pitcher?.name ? this.team(side).pitcher : null);
    const name = p && p.name ? p.name : `${this.team(side).name}の投手`;
    const number = p ? p.number : '';
    return { key: `${side}|${number}|${name}`, name, number, side };
  }

  pitchCountOf(pitcher) {
    return this.s.pitchCounts[pitcher.key]?.n || 0;
  }

  // ---- 履歴（1つ戻す用） ----
  pushHistory() {
    this.history.push(JSON.stringify({
      s: this.s, n: this.plays.length, innings: this.game.innings,
      lineups: { away: this.lineup('away'), home: this.lineup('home') },
      pitchers: { away: this.team('away').pitcher || null, home: this.team('home').pitcher || null },
      benches: { away: this.team('away').bench || [], home: this.team('home').bench || [] }
    }));
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  undo() {
    if (!this.history.length) return null;
    const removed = this.plays.length;
    const h = JSON.parse(this.history.pop());
    this.s = h.s;
    const undonePlay = h.n < removed ? this.plays[h.n] : null;
    this.plays.length = h.n;
    if (h.innings) this.game.innings = h.innings;
    this.game.awayTeam.players = h.lineups.away;
    this.game.homeTeam.players = h.lineups.home;
    if (h.pitchers) { this.game.awayTeam.pitcher = h.pitchers.away; this.game.homeTeam.pitcher = h.pitchers.home; }
    if (h.benches) { this.game.awayTeam.bench = h.benches.away; this.game.homeTeam.bench = h.benches.home; }
    this.save();
    return { play: undonePlay };
  }

  save() {
    this.game.engine = { state: this.s, plays: this.plays, history: this.history };
    this.game.status = this.s.gameOver ? 'finished' : 'playing';
    this.game.updatedAt = Date.now();
    this.onChange(this.game);
  }

  addPitch() {
    const p = this.currentPitcher();
    const c = this.s.pitchCounts[p.key] || (this.s.pitchCounts[p.key] = { name: p.name, number: p.number, side: p.side, n: 0 });
    c.n++;
    return p;
  }

  // ---- 1球ごとの記録 ----
  pitch(kind) {
    if (this.s.gameOver) return null;
    this.pushHistory();
    const c = this.s.count;
    let play = null;
    if (!c.seq) c.seq = [];
    if (kind === 'ball' && c.balls >= 3) {
      play = this._batterPlay('walk', null, null);
    } else if (kind === 'strike' && c.strikes >= 2) {
      play = this._batterPlay('strikeout', null, null);
    } else {
      this.addPitch();
      c.seq.push({ ball: 'B', strike: 'S', foul: 'F' }[kind]);
      if (kind === 'ball') c.balls++;
      else if (kind === 'strike') c.strikes++;
      else if (kind === 'foul' && c.strikes < 2) c.strikes++;
    }
    this.save();
    return { play };
  }

  hasRunners() { return this.s.bases.some(Boolean); }

  needsRunnerModal(type) {
    if (RUNNER_ONLY.includes(type)) return true;
    return this.hasRunners() && !['homerun', 'triple', 'walk', 'hbp', 'strikeout'].includes(type);
  }

  // 何も選ばなかったときの初期値（よくある進み方）
  defaultDest(type) {
    const b = this.s.bases;
    const d = {};
    const forced = [!!b[0], !!(b[0] && b[1]), !!(b[0] && b[1] && b[2])];
    for (let i = 0; i < 3; i++) {
      if (!b[i]) continue;
      switch (type) {
        case 'homerun': case 'triple': d[i] = 3; break;
        case 'double': d[i] = i === 0 ? 2 : 3; break;
        case 'single': case 'bunthit': case 'error': case 'fc': case 'sacrifice': case 'steal': case 'wildpitch':
          d[i] = i + 1; break;
        case 'walk': case 'hbp': d[i] = forced[i] ? i + 1 : i; break;
        case 'sacfly': d[i] = i === 2 ? 3 : i; break;
        default: d[i] = i;
      }
    }
    if (!RUNNER_ONLY.includes(type)) d.batter = BATTER_DEFAULT[type];
    return d;
  }

  // 追い越し・同じ塁に2人 などをチェック
  validate(dest, withBatter) {
    const entries = [];
    if (withBatter) entries.push({ origin: -1, d: dest.batter });
    for (let i = 0; i < 3; i++) if (this.s.bases[i]) entries.push({ origin: i, d: dest[i] });
    const alive = entries.filter(e => e.d !== 'out');
    for (const a of alive) {
      for (const b of alive) {
        if (a.origin < b.origin && a.d >= b.d && !(a.d === 3 && b.d === 3)) {
          return a.d === b.d
            ? `${BASE_NAME[a.d]}に2人いることになっています。進塁先を確認してください。`
            : '後ろのランナーが前のランナーを追い越しています。進塁先を確認してください。';
        }
      }
    }
    return null;
  }

  // 前の走者から順に動かす。アウトには何個目のアウトか（outNo）を付ける
  _applyMoves(dest, batterRef) {
    const nb = [null, null, null];
    const scorers = [];
    const moves = [];
    let outs = 0;
    const move = (r, origin, d) => {
      const m = { runner: r, origin, d };
      if (d === 'out') m.outNo = Math.min(3, this.s.outs + ++outs);
      else if (d === 3) scorers.push(r);
      else nb[d] = r;
      moves.push(m);
    };
    for (let i = 2; i >= 0; i--) if (this.s.bases[i]) move(this.s.bases[i], i, dest[i] ?? i);
    if (batterRef) move(batterRef, -1, dest.batter);
    return { nb, scorers, moves, outs };
  }

  // スコアブックの各マスを描くための、走者ごとの動きの記録
  static moveRecords(moves, nullified) {
    return moves.map(m => ({
      pa: m.runner.pa, order: m.runner.order, from: m.origin, to: m.d,
      ...(m.outNo ? { outNo: m.outNo } : {}),
      ...(nullified && m.d === 3 ? { nullified: true } : {})
    }));
  }

  batterPlay(type, fielder, dest) {
    if (this.s.gameOver) return null;
    this.pushHistory();
    const play = this._batterPlay(type, fielder, dest);
    this.save();
    return play;
  }

  _batterPlay(type, fielder, dest) {
    const s = this.s;
    const side = this.side;
    const batter = this.currentBatter();
    const bref = { order: batter.order, name: batter.label, number: batter.number, pa: this.plays.length };
    const pitcher = this.addPitch();
    const pitchSeq = [...(s.count.seq || [])];
    if (type === 'walk') pitchSeq.push('B');
    if (type === 'strikeout') pitchSeq.push('S');
    dest = dest || this.defaultDest(type);

    const { nb, scorers, moves, outs } = this._applyMoves(dest, bref);
    const totalOuts = s.outs + outs;
    // 3アウト目が打者アウト・フォースアウトのときは得点にならない
    const nullified = totalOuts >= 3 && scorers.length > 0 && (dest.batter === 'out' || !HIT_TYPES.includes(type));
    const runScorers = nullified ? [] : scorers;
    const runs = runScorers.length;
    const dp = outs >= 2;

    const runnerText = moves.filter(m => m.origin >= 0 && m.d !== m.origin).map(m => `${m.runner.name} ${destText(m.origin, m.d)}`);
    if (dest.batter === 'out' && !['strikeout', 'groundout', 'flyout', 'lineout', 'sacrifice', 'sacfly'].includes(type)) {
      runnerText.push(`${bref.name} アウト`);
    }

    const play = {
      kind: 'batter', type, fielder: fielder || null,
      inning: s.inning, isTop: s.isTop, side,
      order: batter.order, batter: bref.name, number: batter.number,
      outs, runs, rbi: (type === 'error' || dp) ? 0 : runs,
      scorers: runScorers.map(r => ({ order: r.order, name: r.name })),
      short: shortNotation(type, fielder, dp),
      label: longLabel(type, fielder, dp),
      detail: runnerText.join('、') + (nullified ? '（3アウトのため得点なし）' : ''),
      pitcher: pitcher.key,
      position: batter.position || 0,
      pitchSeq,
      moves: GameEngine.moveRecords(moves, nullified)
    };
    this.plays.push(play);

    s.scores[side][s.inning - 1] += runs;
    if (HIT_TYPES.includes(type)) s.hits[side]++;
    if (type === 'error') s.errors[this.defSide]++;
    s.bases = nb;
    s.outs = Math.min(3, totalOuts);
    s.batterIndex[side] = (s.batterIndex[side] + 1) % this.lineup(side).length;
    s.count = { balls: 0, strikes: 0, seq: [] };
    this._afterPlay(play);
    return play;
  }

  runnerPlay(type, dest) {
    if (this.s.gameOver) return null;
    this.pushHistory();
    const s = this.s;
    const side = this.side;
    const pitcher = this.currentPitcher();
    const { nb, scorers, moves, outs } = this._applyMoves(dest, null);
    const runs = scorers.length;
    const changed = moves.filter(m => m.d !== m.origin);
    const stealers = type === 'steal'
      ? changed.filter(m => m.d !== 'out').map(m => ({ order: m.runner.order, name: m.runner.name }))
      : [];
    let short = shortNotation(type);
    if (type === 'steal' && stealers.length === 0 && outs > 0) short = '盗塁死';
    if (type === 'pickoff' && outs > 0) short = 'けん制死';

    const play = {
      kind: 'runner', type,
      inning: s.inning, isTop: s.isTop, side,
      outs, runs, rbi: 0,
      scorers: scorers.map(r => ({ order: r.order, name: r.name })),
      stealers,
      short,
      label: { steal: '盗塁', wildpitch: '暴投・捕逸など', pickoff: 'けん制' }[type],
      detail: changed.map(m => `${m.runner.name} ${destText(m.origin, m.d)}`).join('、'),
      pitcher: pitcher.key,
      moves: GameEngine.moveRecords(changed, false)
    };
    this.plays.push(play);
    s.scores[side][s.inning - 1] += runs;
    s.bases = nb;
    s.outs = Math.min(3, s.outs + outs);
    this._afterPlay(play);
    this.save();
    return play;
  }

  _afterPlay(play) {
    if (this.s.outs >= 3) {
      play.endsHalf = true;
      this._endHalf();
    } else {
      this._checkWalkoff();
    }
  }

  _endHalf() {
    const s = this.s;
    const n = this.game.innings;
    s.outs = 0;
    s.bases = [null, null, null];
    s.count = { balls: 0, strikes: 0, seq: [] };
    const a = this.total('away');
    const h = this.total('home');
    if (s.isTop) {
      if (s.inning >= n && h > a) { s.gameOver = true; s.endReason = '試合終了'; return; }
      s.isTop = false;
    } else {
      if (s.inning >= n && h !== a) { s.gameOver = true; s.endReason = '試合終了'; return; }
      s.inning++;
      s.isTop = true;
      for (const side of ['away', 'home']) {
        while (s.scores[side].length < s.inning) s.scores[side].push(0);
      }
    }
  }

  _checkWalkoff() {
    const s = this.s;
    if (!s.isTop && s.inning >= this.game.innings && this.total('home') > this.total('away')) {
      s.gameOver = true;
      s.endReason = 'サヨナラ';
    }
  }

  endGame(reason) {
    this.pushHistory();
    this.s.gameOver = true;
    this.s.endReason = reason;
    this.save();
  }

  halfHasPlays(inning, isTop) {
    return this.plays.some(p => p.inning === inning && p.isTop === isTop);
  }

  // 時間切れなどで「今の回で最後」にする。後は通常の最終回と同じく自動で試合終了になる
  setLastInning() {
    this.pushHistory();
    const s = this.s;
    this.game.innings = s.inning;
    if (!s.isTop && this.total('home') > this.total('away')) {
      s.gameOver = true;
      s.endReason = '試合終了';
    }
    this.save();
  }

  updateLineup(side, players, pitcher, bench) {
    this.pushHistory();
    this.game[side + 'Team'].players = players;
    this.game[side + 'Team'].pitcher = pitcher || null;
    if (bench) this.game[side + 'Team'].bench = bench;
    this.save();
  }

  // ---- 集計 ----
  battingStats(side) {
    const rows = new Map();
    const get = (order, name, number) => {
      const k = `${order}|${name}`;
      if (!rows.has(k)) rows.set(k, { order, name, number: number ?? '', pa: 0, ab: 0, h: 0, rbi: 0, r: 0, k: 0, bb: 0, sb: 0 });
      return rows.get(k);
    };
    for (const p of this.plays.filter(p => p.side === side)) {
      if (p.kind === 'batter') {
        const r = get(p.order, p.batter, p.number);
        r.pa++;
        if (!NOT_AT_BAT.includes(p.type)) r.ab++;
        if (HIT_TYPES.includes(p.type)) r.h++;
        if (p.type === 'strikeout') r.k++;
        if (p.type === 'walk' || p.type === 'hbp') r.bb++;
        r.rbi += p.rbi;
      }
      for (const sc of p.scorers || []) get(sc.order, sc.name).r++;
      for (const st of p.stealers || []) get(st.order, st.name).sb++;
    }
    this.lineup(side).forEach((pl, i) => get(i + 1, playerLabel(pl, i + 1), pl.number));
    return [...rows.values()].sort((a, b) => a.order - b.order);
  }

  pitchingStats(side) {
    const rows = new Map();
    const get = (key) => {
      if (!rows.has(key)) {
        const pc = this.s.pitchCounts[key] || {};
        const [, number, name] = key.split('|');
        rows.set(key, { name: pc.name || name, number: pc.number ?? number, pitches: pc.n || 0, bf: 0, h: 0, k: 0, bb: 0, r: 0, outs: 0 });
      }
      return rows.get(key);
    };
    for (const p of this.plays) {
      if (p.side === side || !p.pitcher) continue;
      const r = get(p.pitcher);
      if (p.kind === 'batter') {
        r.bf++;
        if (HIT_TYPES.includes(p.type)) r.h++;
        if (p.type === 'strikeout') r.k++;
        if (p.type === 'walk' || p.type === 'hbp') r.bb++;
      }
      r.r += p.runs;
      r.outs += p.outs;
    }
    for (const [key, pc] of Object.entries(this.s.pitchCounts)) if (pc.side === side) get(key);
    return [...rows.values()];
  }
}

// ===== 表示用の共通計算 =====
// 試合が終わったとき、実際に行われた最後の回（5回で時間切れなら5）
function lastPlayedInning(e) {
  const s = e.s;
  if (s.isTop && !e.halfHasPlays(s.inning, true)) return Math.max(1, s.inning - 1);
  return s.inning;
}

// 試合中は予定の回数まで、終わったら実際に行われた回まで表示する
const inningCount = (e) => e.s.gameOver
  ? lastPlayedInning(e)
  : Math.max(e.game.innings, e.s.inning, e.s.scores.away.length);

// その回（表 or 裏）が行われたか
function halfPlayed(e, i, top) {
  const s = e.s;
  if (i < s.inning) return true;
  if (i > s.inning) return false;
  if (top && !s.isTop) return true;
  if (top !== s.isTop) return false;
  // 今の攻撃中の回：試合中なら表示、終了していたら1プレー以上あったときだけ
  return !s.gameOver || e.halfHasPlays(i, top);
}

// その回の得点。まだの回は空欄、最終回裏が不要（後攻がリード）なら X
function inningValue(e, side, i) {
  const s = e.s;
  const top = side === 'away';
  if (s.gameOver) {
    if (i > lastPlayedInning(e)) return '';
    if (!top && !halfPlayed(e, i, false) && halfPlayed(e, i, true) && e.total('home') > e.total('away')) return 'X';
  }
  return halfPlayed(e, i, top) ? (s.scores[side][i - 1] || 0) : '';
}

function statusLabel(e) {
  if (!e.s.gameOver) return `途中経過（${e.s.inning}回${e.s.isTop ? '表' : '裏'}）`;
  const r = e.s.endReason;
  return r && r !== '試合終了' ? `試合終了（${r}）` : '試合終了';
}

// その打順に入った選手（代打などで交代した人も含む）
function slotNames(e, side, order) {
  const names = [];
  for (const p of e.plays) if (p.side === side && p.kind === 'batter' && p.order === order && !names.includes(p.batter)) names.push(p.batter);
  const cur = playerLabel(e.lineup(side)[order - 1], order);
  if (!names.includes(cur)) names.push(cur);
  return names;
}

// ===== HTML部品 =====
function scoreboardHTML(e) {
  const s = e.s;
  const n = inningCount(e);
  let head = '<tr><th></th>';
  for (let i = 1; i <= n; i++) head += `<th class="${!s.gameOver && i === s.inning ? 'now' : ''}">${i}</th>`;
  head += '<th>計</th><th>安</th><th>失</th></tr>';

  const row = (side) => {
    const batting = !s.gameOver && e.side === side;
    let h = `<tr><td class="team-cell ${batting ? 'batting' : ''}">${batting ? '▶' : ''}${esc(e.team(side).name)}</td>`;
    for (let i = 1; i <= n; i++) {
      h += `<td class="${!s.gameOver && i === s.inning ? 'now' : ''}">${inningValue(e, side, i)}</td>`;
    }
    return h + `<td class="total">${e.total(side)}</td><td>${s.hits[side]}</td><td>${s.errors[side]}</td></tr>`;
  };
  return `<table class="scoreboard"><thead>${head}</thead><tbody>${row('away')}${row('home')}</tbody></table>`;
}

// ===== 送信用テキスト =====
function resultText(e) {
  const g = e.game;
  const n = inningCount(e);
  const line = (side) => {
    const cells = [];
    for (let i = 1; i <= n; i++) { const v = inningValue(e, side, i); cells.push(v === '' ? '-' : v); }
    return `${e.team(side).name}：${cells.join(' ')}｜計${e.total(side)}`;
  };
  const hitters = (side) => e.battingStats(side).filter(r => r.h || r.rbi)
    .map(r => `${r.name} ${r.h}安打${r.rbi ? r.rbi + '打点' : ''}`).join('、') || 'なし';
  return [
    `【${statusLabel(e)}】${g.date || ''} ${g.tournament || ''}`.trim(),
    `${g.awayTeam.name} ${e.total('away')} - ${e.total('home')} ${g.homeTeam.name}`,
    '',
    line('away'),
    line('home'),
    '',
    `◆${g.awayTeam.name}：${hitters('away')}`,
    `◆${g.homeTeam.name}：${hitters('home')}`
  ].join('\n');
}

// ===== スコアブックの画像化（端末内で描画・無料） =====
const IMG_FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
const imgFont = (size, bold) => `${bold ? 'bold ' : ''}${size}px ${IMG_FONT}`;
const IMG = { headH: 26, lineH: 18, minRowH: 30, pad: 7 };

// セルの中身を「行（区切られた文字のかたまり）の配列」にそろえる
function toLines(c) {
  if (Array.isArray(c)) return c.length ? c : [[]];
  return [[{ t: String(c ?? '') }]];
}
function measureLine(ctx, line, bold) {
  let w = 0;
  for (const seg of line) { ctx.font = imgFont(seg.s ? 11 : 14, bold || seg.b); w += ctx.measureText(seg.t).width; }
  return w;
}
const rowHeight = (cellLines) => Math.max(IMG.minRowH, Math.max(...cellLines.map(l => l.length)) * IMG.lineH + 12);

function autosize(ctx, t) {
  t.cols = t.header.map((h, i) => {
    ctx.font = imgFont(12, true);
    let w = ctx.measureText(h).width;
    for (const row of t.rows) for (const line of toLines(row.cells[i])) w = Math.max(w, measureLine(ctx, line, row.bold));
    return { w: Math.ceil(w) + IMG.pad * 2 + 4, align: (t.leftCols || []).includes(i) ? 'left' : 'center' };
  });
  return t;
}
const tableWidth = (t) => sum(t.cols.map(c => c.w));
const tableHeight = (t) => IMG.headH + sum(t.rows.map(r => rowHeight(r.cells.map(toLines))));

function drawTable(ctx, x, y, t) {
  const W = tableWidth(t);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a5c2e';
  ctx.fillRect(x, y, W, IMG.headH);
  let cx = x;
  t.header.forEach((h, i) => {
    ctx.font = imgFont(12, true);
    ctx.fillStyle = '#fff';
    ctx.fillText(h, cx + (t.cols[i].w - ctx.measureText(h).width) / 2, y + IMG.headH / 2);
    cx += t.cols[i].w;
  });
  let cy = y + IMG.headH;
  for (const row of t.rows) {
    const cellLines = row.cells.map(toLines);
    const rh = rowHeight(cellLines);
    if (row.bg) { ctx.fillStyle = row.bg; ctx.fillRect(x, cy, W, rh); }
    cx = x;
    cellLines.forEach((lines, i) => {
      const col = t.cols[i];
      ctx.strokeStyle = '#b9b9aa';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, col.w, rh);
      const top = cy + (rh - lines.length * IMG.lineH) / 2 + IMG.lineH / 2;
      lines.forEach((line, li) => {
        const lw = measureLine(ctx, line, row.bold);
        let sx = col.align === 'left' ? cx + IMG.pad : cx + (col.w - lw) / 2;
        for (const seg of line) {
          ctx.font = imgFont(seg.s ? 11 : 14, row.bold || seg.b);
          ctx.fillStyle = seg.c || '#1a1a1a';
          ctx.fillText(seg.t, sx, top + li * IMG.lineH);
          sx += ctx.measureText(seg.t).width;
        }
      });
      cx += col.w;
    });
    cy += rh;
  }
  return cy - y;
}

function lineScoreModel(e) {
  const n = inningCount(e);
  const header = ['', ...Array.from({ length: n }, (_, i) => String(i + 1)), '計', '安', '失'];
  const rows = ['away', 'home'].map(side => ({
    cells: [e.team(side).name, ...Array.from({ length: n }, (_, i) => inningValue(e, side, i + 1)),
      [[{ t: String(e.total(side)), b: true, c: '#1a5c2e' }]], e.s.hits[side], e.s.errors[side]]
  }));
  return { header, rows, leftCols: [0] };
}

function pitcherModel(e, side) {
  const ip = (o) => `${Math.floor(o / 3)}${o % 3 ? ` ${o % 3}/3` : ''}`;
  const rows = e.pitchingStats(side).map(r => ({ cells: [r.name, ip(r.outs), r.bf, r.pitches, r.h, r.bb, r.k, r.r] }));
  if (!rows.length) rows.push({ cells: ['記録なし', '', '', '', '', '', '', ''] });
  return { header: ['投手', '投球回', '打者', '球数', '安打', '四死球', '三振', '失点'], rows, leftCols: [0] };
}

// ===== 早稲田式スコアブックのページを描く =====
const SB = { cell: 80, strip: 13, orderW: 26, posW: 28, statW: 32, headH: 24, footH: 22 };
// 投球の記号：ボール「-」 ストライク「〇」 ファウル「✓」（小さくても見えるよう線で描く）
const PITCH_COLOR = { B: '#2e7d32', S: '#c62828', F: '#555' };
function drawPitchMark(ctx, k, cx, cy, size) {
  const r = size * 0.38;
  ctx.strokeStyle = PITCH_COLOR[k] || '#555';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (k === 'B') { ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); }
  else if (k === 'S') ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else if (k === 'F') { ctx.moveTo(cx - r, cy); ctx.lineTo(cx - r * 0.25, cy + r * 0.75); ctx.lineTo(cx + r, cy - r * 0.85); }
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}
const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
const SB_STATS = [['打数', 'ab'], ['得点', 'r'], ['安打', 'h'], ['打点', 'rbi'], ['三振', 'k'], ['四死', 'bb'], ['盗塁', 'sb']];

// 打席ごとに、その打者（走者）がその後どう動いたかを集める
function scorebookCells(e, side) {
  const cells = new Map();
  e.plays.forEach((p, idx) => {
    if (p.side !== side) return;
    if (p.kind === 'batter') cells.set(idx, { pa: idx, play: p, events: [] });
    for (const m of p.moves || []) {
      const c = cells.get(m.pa);
      if (c) c.events.push({ p, idx, m });
    }
  });
  return cells;
}

function halfDone(e, p) {
  const s = e.s;
  return s.gameOver || s.inning > p.inning || (s.inning === p.inning && p.isTop && !s.isTop);
}

function eventLabel(ev, isOut) {
  if (ev.p.kind === 'batter') return `(${ev.p.order})`;
  return { steal: isOut ? 'CS' : 'S', wildpitch: 'WP', pickoff: 'PO' }[ev.p.type] || '';
}

function analyzeCell(e, c) {
  const p = c.play;
  const a = { segs: [], labels: {}, scored: false, outNo: 0, lob: false, legacy: !p.moves, batterSafe: true };
  if (a.legacy) return a;
  let pos = null;
  for (const ev of c.events) {
    const { m } = ev;
    const own = ev.idx === c.pa;
    if (m.to === 'out') {
      a.outNo = m.outNo || 0;
      if (own) a.batterSafe = false;
      else if (m.from >= 0) a.labels[Math.min(3, m.from + 1)] = eventLabel(ev, true);
      pos = null;
      continue;
    }
    if (m.nullified) { pos = m.from; continue; }
    for (let b = m.from + 1; b <= m.to; b++) a.segs.push({ b, hit: own && HIT_TYPES.includes(p.type) });
    if (!own && m.to > m.from) a.labels[m.to] = eventLabel(ev, false);
    if (m.to === 3) { a.scored = true; pos = null; } else pos = m.to;
  }
  a.lob = pos !== null && halfDone(e, p);
  return a;
}

// 1塁側（右下）に書く打撃結果
function resultMark(p, batterSafe) {
  const f = p.fielder;
  const n = f ? String(f) : '';
  switch (p.type) {
    case 'single': case 'double': case 'triple': case 'homerun': return { text: n, color: '#1565c0' };
    case 'bunthit': return { text: n, color: '#1565c0', tag: 'バ' };
    case 'strikeout': return { text: 'K' };
    case 'groundout':
      if (!f) return { text: 'ゴ' };
      return { text: batterSafe || f === 3 ? n : `${f}-3`, deco: 'ground' };
    case 'flyout': return f ? { text: n, deco: 'fly' } : { text: '飛' };
    case 'lineout': return f ? { text: n, deco: 'line' } : { text: '直' };
    case 'sacrifice': return { text: f ? (f === 3 ? '3' : `${f}-3`) : '', tag: '犠' };
    case 'sacfly': return f ? { text: n, deco: 'fly', tag: '犠' } : { text: '', tag: '犠飛' };
    case 'walk': return { text: 'B' };
    case 'hbp': return { text: 'DB' };
    case 'error': return { text: `E${n}`, color: '#c25e00' };
    case 'fc': return { text: `FC${n}` };
  }
  return { text: p.short || '' };
}

function drawPACell(ctx, x, y, e, c, isLastOfHalf) {
  const S = SB.cell;
  const p = c.play;
  const a = analyzeCell(e, c);

  // 投球（左の細い列）
  ctx.strokeStyle = '#d8d8cc';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + SB.strip + 0.5, y); ctx.lineTo(x + SB.strip + 0.5, y + S); ctx.stroke();
  const seq = p.pitchSeq || [];
  const step = Math.min(10, (S - 6) / Math.max(1, seq.length));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  seq.forEach((k, i) => drawPitchMark(ctx, k, x + SB.strip / 2 + 0.5, y + 4 + step * i + step / 2, Math.min(10, step)));

  const ax = x + SB.strip;
  const aw = S - SB.strip;
  const mx = ax + aw / 2;
  const my = y + S / 2;
  const r = Math.min(aw, S) / 2 - 13;
  const P = [[mx, my + r], [mx + r, my], [mx, my - r], [mx - r, my], [mx, my + r]];

  if (a.legacy) {
    ctx.font = imgFont(12, true);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillText(p.short || '', mx, my);
    return;
  }

  // ダイヤモンド（薄い線）と進んだ塁（太い線）
  ctx.strokeStyle = '#cfcfc2';
  ctx.lineWidth = 1;
  ctx.beginPath();
  P.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  ctx.lineCap = 'round';
  for (const sg of a.segs) {
    ctx.strokeStyle = sg.hit ? '#1565c0' : '#1a1a1a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(...P[sg.b]); ctx.lineTo(...P[sg.b + 1]); ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // 中央：得点◆ / アウト番号 / 残塁ℓ
  if (a.scored) {
    const q = r * 0.5;
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.moveTo(mx, my + q); ctx.lineTo(mx + q, my); ctx.lineTo(mx, my - q); ctx.lineTo(mx - q, my); ctx.closePath(); ctx.fill();
  } else if (a.outNo) {
    ctx.font = imgFont(16, true);
    ctx.fillStyle = '#c62828';
    ctx.fillText(ROMAN[a.outNo], mx, my + (p.outs >= 2 && !a.batterSafe ? -3 : 0));
    if (p.outs >= 2 && !a.batterSafe) { ctx.font = imgFont(8, true); ctx.fillText('DP', mx, my + 10); }
  } else if (a.lob) {
    ctx.font = `italic ${imgFont(15)}`;
    ctx.fillStyle = '#777';
    ctx.fillText('ℓ', mx, my);
  }

  // 四隅：何番打者のときに進んだか（右上=2塁 左上=3塁 左下=本塁）
  ctx.font = imgFont(10, true);
  ctx.fillStyle = '#333';
  const L = a.labels;
  ctx.textBaseline = 'alphabetic';
  if (L[1]) { ctx.textAlign = 'right'; ctx.fillText(L[1], ax + aw - 3, y + 12); }
  if (L[2]) { ctx.textAlign = 'left'; ctx.fillText(L[2], ax + 3, y + 12); }
  if (L[3]) { ctx.textAlign = 'left'; ctx.fillText(L[3], ax + 3, y + S - 5); }

  // 右下：打撃結果（打球の守備位置など）
  const rm = resultMark(p, a.batterSafe);
  ctx.textAlign = 'right';
  ctx.font = imgFont(13, true);
  ctx.fillStyle = rm.color || '#1a1a1a';
  const tx = ax + aw - 4;
  const ty = y + S - 6;
  ctx.fillText(rm.text, tx, ty);
  if (rm.deco && rm.text) {
    const full = ctx.measureText(rm.text).width;
    const first = ctx.measureText(rm.text[0]).width;
    const cx = tx - full + first / 2;
    ctx.strokeStyle = rm.color || '#1a1a1a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (rm.deco === 'fly') ctx.arc(cx, ty - 6, first * 0.75, Math.PI * 1.15, Math.PI * 1.85);
    if (rm.deco === 'ground') ctx.arc(cx, ty - 4, first * 0.75, Math.PI * 0.15, Math.PI * 0.85);
    if (rm.deco === 'line') { ctx.moveTo(cx - first * 0.7, ty - 13); ctx.lineTo(cx + first * 0.7, ty - 13); }
    ctx.stroke();
  }
  if (rm.tag) {
    ctx.font = imgFont(9, true);
    ctx.fillStyle = '#555';
    ctx.fillText(rm.tag, tx, ty - 15);
  }

  // チェンジ（この打者でイニング終了）
  if (isLastOfHalf) {
    ctx.strokeStyle = '#c62828';
    ctx.lineWidth = 1.6;
    for (const d of [0, 5]) {
      ctx.beginPath(); ctx.moveTo(x + S - 16 + d, y + S + 4); ctx.lineTo(x + S - 9 + d, y + S - 5); ctx.stroke();
    }
  }
}

function slotEntries(e, side, order) {
  const list = [];
  const add = (name, number, position) => { if (!list.some(x => x.name === name)) list.push({ name, number, position }); };
  for (const p of e.plays) if (p.side === side && p.kind === 'batter' && p.order === order) add(p.batter, p.number, p.position);
  const cur = e.lineup(side)[order - 1];
  add(playerLabel(cur, order), cur.number, +cur.position || 0);
  return list;
}

// 1チーム分（紙のスコアブックの1ページ）を画像にする
function buildScorebookCanvas(e, side) {
  const g = e.game;
  const team = e.team(side);
  const cellMap = scorebookCells(e, side);
  const pas = [...cellMap.values()];
  const lastInning = Math.max(inningCount(e), ...e.plays.map(p => p.inning));

  // 打者一巡したイニングは列を増やす（紙のスコアブックと同じ）
  const cols = [];
  const colOf = new Map();
  const lastOfHalf = new Set();
  for (let inn = 1; inn <= lastInning; inn++) {
    const inPas = pas.filter(c => c.play.inning === inn);
    const occ = {};
    let maxK = 1;
    const start = cols.length;
    for (const c of inPas) {
      const k = occ[c.play.order] = (occ[c.play.order] ?? -1) + 1;
      maxK = Math.max(maxK, k + 1);
      colOf.set(c.pa, start + k);
    }
    for (let k = 0; k < maxK; k++) cols.push({ inning: inn, k, start });
    const ended = e.plays.some(p => p.side === side && p.inning === inn && p.endsHalf);
    if (ended && inPas.length) lastOfHalf.add(inPas[inPas.length - 1].pa);
  }

  const slots = team.players.length;
  const entries = Array.from({ length: slots }, (_, i) => slotEntries(e, side, i + 1));
  const stats = e.battingStats(side);
  const slotStats = Array.from({ length: slots }, (_, i) => {
    const mine = stats.filter(r => r.order === i + 1);
    return Object.fromEntries(SB_STATS.map(([, k]) => [k, sum(mine.map(r => r[k]))]));
  });

  const m = document.createElement('canvas').getContext('2d');
  m.font = imgFont(13, true);
  let nameW = 84;
  entries.flat().forEach(en => { nameW = Math.max(nameW, m.measureText(en.name).width + 14); });
  nameW = Math.min(nameW, 150);
  const leftW = SB.orderW + SB.posW + nameW;
  const gridW = leftW + cols.length * SB.cell + SB_STATS.length * SB.statW;

  const line = autosize(m, lineScoreModel(e));
  const pitch = autosize(m, pitcherModel(e, side));
  const P = 18;
  const legend = [
    '投球（各マス左の列）：－ボール　〇ストライク　✓ファウル',
    'マス：太線＝進んだ塁（青はヒット）　中央の◆＝得点　Ⅰ〜Ⅲ＝何個目のアウトか　ℓ＝残塁　//＝この打者でチェンジ',
    '右下の数字＝打球を処理した守備位置（1投 2捕 3一 4二 5三 6遊 7左 8中 9右）　6-3⌣＝ゴロ　8⌒＝フライ　1‾＝ライナー',
    '(4)＝4番打者のときに進塁　S＝盗塁　CS＝盗塁死　WP＝暴投など　PO＝けん制死　K＝三振　B＝四球　DB＝死球　E＝失策　FC＝野選　犠＝犠打・犠飛　バ＝バントヒット'
  ];
  m.font = imgFont(10.5);
  const legendW = Math.max(...legend.map(t => m.measureText(t).width));
  const W = Math.ceil(Math.max(gridW, tableWidth(line), tableWidth(pitch), legendW, 360)) + P * 2;
  const gridH = SB.headH + slots * SB.cell + 4 * SB.footH;
  const H = Math.ceil(P + 62 + tableHeight(line) + 16 + gridH + 18 + 30 + tableHeight(pitch) + 14 + legend.length * 15 + P);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  // 見出し
  let y = P;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a5c2e';
  ctx.font = imgFont(20, true);
  ctx.fillText(`${side === 'away' ? '先攻' : '後攻'}　${team.name}`, P, y + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5f6368';
  ctx.font = imgFont(12);
  ctx.fillText(`${g.date || ''}　${g.tournament || ''}`.trim(), W - P, y + 14);
  ctx.fillText(statusLabel(e), W - P, y + 30);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a1a1a';
  ctx.font = imgFont(15, true);
  ctx.fillText(`${g.awayTeam.name} ${e.total('away')} - ${e.total('home')} ${g.homeTeam.name}`, P, y + 46);
  y += 62;
  y += drawTable(ctx, P, y, line) + 16;

  // スコアブック本体
  const gx = P;
  const statX = gx + leftW + cols.length * SB.cell;
  ctx.fillStyle = '#1a5c2e';
  ctx.fillRect(gx, y, gridW, SB.headH);
  ctx.font = imgFont(12, true);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hy = y + SB.headH / 2;
  ctx.fillText('打順', gx + SB.orderW / 2, hy);
  ctx.fillText('守備', gx + SB.orderW + SB.posW / 2, hy);
  ctx.fillText('選手', gx + SB.orderW + SB.posW + nameW / 2, hy);
  cols.forEach((col, i) => ctx.fillText(`${col.inning}回`, gx + leftW + i * SB.cell + SB.cell / 2, hy));
  SB_STATS.forEach(([label], i) => ctx.fillText(label, statX + i * SB.statW + SB.statW / 2, hy));

  const gy = y + SB.headH;
  const grid = (x1, y1, w, h) => { ctx.strokeStyle = '#a9a99a'; ctx.lineWidth = 1; ctx.strokeRect(x1 + 0.5, y1 + 0.5, w, h); };
  for (let i = 0; i < slots; i++) {
    const ry = gy + i * SB.cell;
    if (i % 2 === 1) { ctx.fillStyle = '#fafaf5'; ctx.fillRect(gx, ry, gridW, SB.cell); }
    grid(gx, ry, SB.orderW, SB.cell);
    grid(gx + SB.orderW, ry, SB.posW, SB.cell);
    grid(gx + SB.orderW + SB.posW, ry, nameW, SB.cell);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1a1a1a';
    ctx.font = imgFont(15, true);
    ctx.fillText(String(i + 1), gx + SB.orderW / 2, ry + SB.cell / 2);
    const ens = entries[i];
    const lh = Math.min(30, (SB.cell - 8) / ens.length);
    ens.forEach((en, j) => {
      const ly = ry + (SB.cell - lh * ens.length) / 2 + lh * j + lh / 2;
      ctx.textAlign = 'center';
      ctx.font = imgFont(13, true);
      ctx.fillStyle = '#1a5c2e';
      ctx.fillText(en.position ? (en.position === 10 ? 'DH' : String(en.position)) : '', gx + SB.orderW + SB.posW / 2, ly);
      ctx.textAlign = 'left';
      ctx.fillStyle = j < ens.length - 1 ? '#777' : '#1a1a1a';
      ctx.font = imgFont(13, true);
      ctx.fillText(en.name, gx + SB.orderW + SB.posW + 6, ly - (en.number && lh >= 26 ? 5 : 0), nameW - 10);
      if (en.number && lh >= 26) {
        ctx.font = imgFont(10);
        ctx.fillStyle = '#777';
        ctx.fillText(`#${en.number}`, gx + SB.orderW + SB.posW + 6, ly + 9);
      }
    });
    cols.forEach((_, ci) => grid(gx + leftW + ci * SB.cell, ry, SB.cell, SB.cell));
    SB_STATS.forEach(([, k], si) => {
      grid(statX + si * SB.statW, ry, SB.statW, SB.cell);
      ctx.textAlign = 'center';
      ctx.font = imgFont(14);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillText(String(slotStats[i][k]), statX + si * SB.statW + SB.statW / 2, ry + SB.cell / 2);
    });
  }
  for (const c of pas) {
    const ci = colOf.get(c.pa);
    if (ci === undefined) continue;
    drawPACell(ctx, gx + leftW + ci * SB.cell, gy + (c.play.order - 1) * SB.cell, e, c, lastOfHalf.has(c.pa));
  }

  // 下の集計（イニングごと）
  const fy = gy + slots * SB.cell;
  const innPas = (inn) => pas.filter(c => c.play.inning === inn);
  const footer = [
    ['安打', inn => innPas(inn).filter(c => HIT_TYPES.includes(c.play.type)).length],
    ['四死球', inn => innPas(inn).filter(c => ['walk', 'hbp'].includes(c.play.type)).length],
    ['残塁', inn => innPas(inn).filter(c => analyzeCell(e, c).lob).length],
    ['得点', inn => inningValue(e, side, inn)]
  ];
  footer.forEach(([label, fn], ri) => {
    const ry = fy + ri * SB.footH;
    ctx.fillStyle = '#f4f4ee';
    ctx.fillRect(gx, ry, leftW + cols.length * SB.cell, SB.footH);
    grid(gx, ry, leftW, SB.footH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = imgFont(12, true);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillText(label, gx + leftW / 2, ry + SB.footH / 2);
    for (let inn = 1; inn <= lastInning; inn++) {
      const group = cols.filter(cl => cl.inning === inn);
      const x1 = gx + leftW + group[0].start * SB.cell;
      const w = group.length * SB.cell;
      grid(x1, ry, w, SB.footH);
      const played = inn < e.s.inning || inn === e.s.inning || e.s.gameOver;
      const v = ri === 3 ? fn(inn) : (played && innPas(inn).length ? fn(inn) : '');
      ctx.font = imgFont(13, ri === 3);
      ctx.fillText(String(v), x1 + w / 2, ry + SB.footH / 2);
    }
  });
  // 右下：チームの合計
  SB_STATS.forEach(([, k], si) => {
    const x1 = statX + si * SB.statW;
    ctx.fillStyle = '#f4f4ee';
    ctx.fillRect(x1, fy, SB.statW, 4 * SB.footH);
    grid(x1, fy, SB.statW, 4 * SB.footH);
    ctx.fillStyle = '#5f6368';
    ctx.font = imgFont(10);
    ctx.textAlign = 'center';
    ctx.fillText('計', x1 + SB.statW / 2, fy + 12);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = imgFont(15, true);
    ctx.fillText(String(sum(slotStats.map(st => st[k]))), x1 + SB.statW / 2, fy + 2 * SB.footH + 6);
  });
  y = fy + 4 * SB.footH + 18;

  // 投手
  ctx.fillStyle = '#1a5c2e';
  ctx.fillRect(P, y + 5, 5, 18);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = imgFont(15, true);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillText(`${team.name}の投手`, P + 12, y + 14);
  y += 30;
  y += drawTable(ctx, P, y, pitch) + 14;

  // 記号の説明
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = imgFont(10.5);
  ctx.fillStyle = '#5f6368';
  legend.forEach((t, i) => ctx.fillText(t, P, y + 11 + i * 15));
  return canvas;
}

function scorebookImagesHTML(e) {
  return ['away', 'home'].map(side => {
    const c = buildScorebookCanvas(e, side);
    return `<div class="book-wrap"><img class="book-img" src="${c.toDataURL('image/png')}" style="width:${c.width / 2}px" alt="${side === 'away' ? '先攻' : '後攻'}のスコアブック"></div>`;
  }).join('');
}

async function buildShareFiles(e) {
  const g = e.game;
  const files = [];
  for (const side of ['away', 'home']) {
    const canvas = buildScorebookCanvas(e, side);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const name = `スコアブック_${safeName(g.date)}_${side === 'away' ? '先攻' : '後攻'}_${safeName(e.team(side).name)}.png`;
    files.push(new File([blob], name, { type: 'image/png' }));
  }
  return files;
}

// ===== 試合データの書き出し・読み込み（別のスマホへの引き継ぎ・バックアップ） =====
const EXPORT_APP = 'baseball-scorebook';
const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_');

// LINEやAndroidの共有で弾かれにくいよう、中身はJSONでも .txt（text/plain）にする
function makeExportFile(games, label) {
  const data = { app: EXPORT_APP, version: 1, exportedAt: new Date().toISOString(), games };
  return new File([JSON.stringify(data)], `スコアブック_データ_${safeName(label)}.txt`, { type: 'text/plain' });
}

function isValidGame(g) {
  try {
    if (!g || typeof g.id !== 'string' || !g.id || g.id.length > 64) return false;
    if (!Number.isInteger(g.innings) || g.innings < 1 || g.innings > 15) return false;
    for (const side of ['away', 'home']) {
      const t = g[side + 'Team'];
      if (!t || typeof t.name !== 'string' || !Array.isArray(t.players) || t.players.length < 1 || t.players.length > 20) return false;
    }
    const e = new GameEngine(g);
    if (!Number.isInteger(e.s.inning) || e.s.inning < 1 || e.s.inning > 30) return false;
    scoreboardHTML(e);
    e.battingStats('away');
    e.pitchingStats('home');
    return true;
  } catch {
    return false;
  }
}

// ---- LINEの文字で送れる「データの文字列」（圧縮して英数字にする） ----
// 例：BSB1.xxxxx（1=圧縮あり、0=圧縮なし）。URLの # の後ろに入れても壊れない文字だけを使う
const CODE_RE = /BSB([01])[.:]([A-Za-z0-9_-]{8,})/;
const CODE_LIMIT = 7500; // LINEの1メッセージ（約1万文字）に余裕をもって入る長さ

function toB64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
async function pipeBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
function canCompress() {
  try { new CompressionStream('deflate-raw'); return true; } catch { return false; }
}

async function encodeData(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (canCompress()) return 'BSB1.' + toB64url(await pipeBytes(bytes, new CompressionStream('deflate-raw')));
  return 'BSB0.' + toB64url(bytes);
}

async function decodeData(text) {
  const m = String(text).match(CODE_RE);
  if (!m) return null;
  try {
    let bytes = fromB64url(m[2]);
    if (m[1] === '1') {
      if (typeof DecompressionStream !== 'function') throw new Error('old');
      bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
    }
    return new TextDecoder().decode(bytes);
  } catch (err) {
    if (err.message === 'old') throw new Error('このブラウザでは読み込めません。iPhoneはiOS、AndroidはChromeを最新にしてください。');
    throw new Error('データが途中で切れているようです。メッセージ全体をコピーし直してください。');
  }
}

// 「1つ戻す」の履歴を減らして、LINEの1メッセージに入る長さにする
async function makeTransferCode(games) {
  let code = '';
  for (const keep of [30, 15, 5, 0]) {
    const slim = games.map(g => ({
      ...g,
      engine: g.engine ? { ...g.engine, history: keep ? (g.engine.history || []).slice(-keep) : [] } : g.engine
    }));
    code = await encodeData({ app: EXPORT_APP, version: 1, exportedAt: new Date().toISOString(), games: slim });
    if (code.length <= CODE_LIMIT) return { code, ok: true };
  }
  return { code, ok: false };
}

const appUrl = () => location.origin + location.pathname;

async function parseImport(text) {
  text = String(text || '');
  const decoded = await decodeData(text);
  if (decoded !== null) text = decoded;
  let data;
  try { data = JSON.parse(text.trim()); } catch { data = null; }
  if (!data || data.app !== EXPORT_APP || !Array.isArray(data.games)) {
    throw new Error('このアプリのデータが見つかりませんでした。LINEで届いた「⚾ スコアブックの試合データ」のメッセージを、全部コピーしてください。');
  }
  const games = data.games.filter(isValidGame);
  if (!games.length) throw new Error('読み込める試合がありませんでした。ファイルが壊れている可能性があります。');
  return games;
}

const gameLabel = (g) => `${g.date || ''}_${g.awayTeam.name}対${g.homeTeam.name}`;

// ===== アプリ本体 =====
class App {
  constructor() {
    this.storage = new Storage();
    this.teams = new TeamStore();
    this.engine = null;
    this.pending = null;
    this.dest = null;
    this.ocrSide = null;
    this.subSide = 'away';
    this.toastTimer = null;
    this.bind();
    // 版番号（index.html の app.js?v=N）をホームに表示
    const ver = (document.querySelector('script[src*="app.js"]')?.getAttribute('src') || '').match(/v=(\d+)/);
    if ($('app-version')) $('app-version').textContent = ver ? `V${ver[1]}` : '';
    this.renderHome();
    this.importFromLink();
    // ブラウザが空き容量のために記録を勝手に消さないよう依頼する（対応ブラウザのみ）
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  show(screen) {
    document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === `screen-${screen}`));
    window.scrollTo(0, 0);
  }
  openModal(id) { $(id).classList.remove('hidden'); }
  closeModal(id) { $(id).classList.add('hidden'); }

  toast(html, ms = 1500) {
    const t = $('toast');
    t.innerHTML = html;
    t.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }

  bind() {
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => this.closeModal(b.dataset.close)));
    document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', (ev) => { if (ev.target === m) m.classList.add('hidden'); }));

    $('btn-new-game').addEventListener('click', () => { this.initSetup(); this.show('setup'); });
    $('btn-setup-back').addEventListener('click', () => this.goHome());
    $('btn-game-back').addEventListener('click', () => this.goHome());
    $('btn-summary-back').addEventListener('click', () => this.goHome());
    $('btn-start-game').addEventListener('click', () => this.startGame());

    document.querySelectorAll('.pitch-btn').forEach(b => b.addEventListener('click', () => this.onPitch(b.dataset.pitch)));
    document.querySelectorAll('.play-tab').forEach(tab => tab.addEventListener('click', () => {
      document.querySelectorAll('.play-tab').forEach(t => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.play-buttons').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== tab.dataset.tab));
    }));
    document.querySelectorAll('.play-btn').forEach(b => b.addEventListener('click', () => this.onPlay(b.dataset.play)));
    document.querySelectorAll('.field-btn').forEach(b => b.addEventListener('click', () => this.onFielder(+b.dataset.pos)));
    $('btn-fielder-skip').addEventListener('click', () => this.onFielder(null));
    $('btn-runners-confirm').addEventListener('click', () => this.confirmRunners());
    $('btn-undo').addEventListener('click', () => this.onUndo());

    $('btn-game-menu').addEventListener('click', () => this.openModal('modal-menu'));
    $('btn-open-sub').addEventListener('click', () => { this.closeModal('modal-menu'); this.openSub(this.engine.s.isTop ? 'home' : 'away'); });
    $('btn-open-book').addEventListener('click', () => {
      this.closeModal('modal-menu');
      $('book-view').innerHTML = '<p class="book-legend">横にスクロールできます。指で広げると拡大できます。</p>' + scorebookImagesHTML(this.engine);
      this.openModal('modal-book');
    });
    $('btn-end-game').addEventListener('click', () => { this.closeModal('modal-menu'); this.openEnd(); });
    $('btn-early-end').addEventListener('click', () => this.openEnd());
    $('btn-last-inning').addEventListener('click', () => this.lastInning());
    document.querySelectorAll('[data-end]').forEach(b => b.addEventListener('click', () => this.endNow(b.dataset.end)));
    $('btn-show-result').addEventListener('click', () => this.showSummary(this.engine.game.id));
    $('btn-gameover-share').addEventListener('click', () => this.openShare(this.engine));
    $('btn-open-share').addEventListener('click', () => { this.closeModal('modal-menu'); this.openShare(this.engine); });
    $('btn-share-images').addEventListener('click', () => this.shareImages());
    $('btn-save-images').addEventListener('click', () => this.saveImages());
    $('btn-copy-text').addEventListener('click', () => this.copyText());

    $('btn-open-export').addEventListener('click', () => { this.closeModal('modal-menu'); this.exportGame(this.engine.game.id); });
    $('btn-backup-all').addEventListener('click', () => this.exportAll());
    $('btn-export-share').addEventListener('click', () => this.shareExport());
    $('btn-export-save').addEventListener('click', () => this.saveExport());
    $('btn-export-copy').addEventListener('click', () => this.copyExport());
    $('btn-export-sharetext').addEventListener('click', () => this.shareExportText());
    $('btn-import-clipboard').addEventListener('click', () => this.importFromClipboard());
    window.addEventListener('hashchange', () => this.importFromLink());
    $('btn-open-import').addEventListener('click', () => this.openImport());
    $('input-import-file').addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) this.importFromFile(f); });
    $('btn-import-text').addEventListener('click', () => this.importText($('import-text').value));

    document.querySelectorAll('#sub-team-seg .seg-btn').forEach(b => b.addEventListener('click', () => this.openSub(b.dataset.side)));
    $('btn-sub-save').addEventListener('click', () => this.saveSub());
    $('btn-sub-swap').addEventListener('click', () => this.subSwap());
    $('btn-sub-pitcher').addEventListener('click', () => this.subPitcher());
    document.querySelectorAll('.btn-bench-add').forEach(b => b.addEventListener('click', () => this.addBenchRow(b.dataset.bench)));
    for (const id of ['bench-away', 'bench-home', 'bench-sub']) {
      $(id).addEventListener('input', () => { this.updateBenchCount(id); if (id === 'bench-sub') this.renderSubQuick(); });
    }
    $('sub-table').addEventListener('change', () => this.renderSubQuick());

    document.querySelectorAll('.btn-ocr').forEach(b => b.addEventListener('click', () => this.openOCR(b.dataset.team)));
    for (const id of ['input-ocr-file', 'input-ocr-file2']) {
      $(id).addEventListener('change', (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) this.loadOcrPhoto(f); });
    }
    $('btn-ocr-rotate').addEventListener('click', () => this.rotateOcr());
    $('btn-ocr-whole').addEventListener('click', () => { this.ocr.rect = null; this.drawCrop(); });
    $('btn-ocr-start').addEventListener('click', () => this.runOCR());
    $('btn-ocr-recrop').addEventListener('click', () => {
      if (this.ocrMode === 'hand') { this.ocrStep('hand'); return; }
      this.ocrStep('crop');
      requestAnimationFrame(() => this.drawCrop());
    });
    $('btn-ocr-hand').addEventListener('click', () => { $('hand-text').value = ''; $('hand-error').classList.add('hidden'); this.ocrStep('hand'); });
    $('btn-hand-clipboard').addEventListener('click', () => this.handFromClipboard());
    $('btn-hand-parse').addEventListener('click', () => this.handParse($('hand-text').value));
    $('btn-ocr-apply').addEventListener('click', () => this.applyOCR());
    this.bindCrop();
    document.querySelectorAll('.team-pick').forEach(sel => sel.addEventListener('change', () => this.pickTeam(sel)));
  }

  goHome() { this.renderHome(); this.show('home'); }

  // ===== ホーム =====
  renderHome() {
    const list = $('game-list');
    const games = this.storage.getAll().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!games.length) { list.innerHTML = '<p class="empty">まだ試合がありません</p>'; return; }
    list.innerHTML = games.map(g => {
      const sc = g.engine?.state?.scores;
      const a = sc ? sum(sc.away) : 0;
      const h = sc ? sum(sc.home) : 0;
      const done = g.status === 'finished';
      return `<div class="game-card" data-id="${esc(g.id)}">
        <div class="game-card-info">
          <h3>${esc(g.awayTeam.name)} vs ${esc(g.homeTeam.name)}</h3>
          <p>${esc(g.date || '')} ${esc(g.tournament || '')}<span class="badge ${done ? 'done' : ''}">${done ? '終了' : '記録中'}</span></p>
        </div>
        <span class="game-card-score">${a} - ${h}</span>
        <button class="game-card-delete" data-delete="${esc(g.id)}" aria-label="削除">×</button>
      </div>`;
    }).join('');
    list.querySelectorAll('.game-card').forEach(card => card.addEventListener('click', (ev) => {
      const del = ev.target.closest('[data-delete]');
      if (del) {
        if (confirm('この試合の記録を削除しますか？（元に戻せません）')) { this.storage.delete(del.dataset.delete); this.renderHome(); }
        return;
      }
      const g = this.storage.get(card.dataset.id);
      if (g.status === 'finished') this.showSummary(g.id); else this.openGame(g.id);
    }));
  }

  // ===== 試合設定 =====
  initSetup() {
    $('input-tournament').value = '';
    $('input-away-team').value = '';
    $('input-home-team').value = '';
    $('input-date').value = new Date().toLocaleDateString('sv-SE');
    $('input-innings').value = '6';
    $('input-pitch-limit').value = '70';
    this.fillPlayerTable($('table-away'), []);
    this.fillPlayerTable($('table-home'), []);
    this.fillExtraPitcher('ep-away', null);
    this.fillExtraPitcher('ep-home', null);
    this.fillBench('bench-away', []);
    this.fillBench('bench-home', []);
    this.renderTeamPicks();
  }

  fillPlayerTable(table, players, rows = 10) {
    const opts = (sel) => '<option value="">--</option>' +
      Object.entries(POS_NAME).map(([k, v]) => `<option value="${k}" ${+k === +sel ? 'selected' : ''}>${+k === 10 ? 'DH' : `${k} ${v.replace('手', '')}`}</option>`).join('');
    let html = '';
    for (let i = 0; i < Math.max(rows, players.length); i++) {
      const p = players[i] || {};
      html += `<tr class="${i >= 9 ? 'extra-row' : ''}">
        <td>${i + 1}</td>
        <td><select data-field="position">${opts(p.position)}</select></td>
        <td><input type="text" data-field="name" value="${esc(p.name)}" placeholder="${i >= 9 ? '10人目（DH・10人打ちのとき）' : '選手名'}"></td>
        <td><input type="text" inputmode="numeric" data-field="number" value="${esc(p.number)}" placeholder="#"></td>
      </tr>`;
    }
    table.querySelector('tbody').innerHTML = html;
  }

  readPlayerTable(table) {
    const list = [...table.querySelectorAll('tbody tr')].map(tr => ({
      position: +tr.querySelector('[data-field="position"]').value || 0,
      name: tr.querySelector('[data-field="name"]').value.trim(),
      number: tr.querySelector('[data-field="number"]').value.trim()
    }));
    // 10番目が空なら9人で試合をする
    while (list.length > 9 && !list[list.length - 1].name && !list[list.length - 1].number && !list[list.length - 1].position) list.pop();
    return list;
  }

  // 打順に入らない投手（DH制のとき）
  readExtraPitcher(id) {
    const box = $(id);
    const name = box.querySelector('[data-ep="name"]').value.trim();
    const number = box.querySelector('[data-ep="number"]').value.trim();
    return name || number ? { name: name || '投手', number, position: 1 } : null;
  }

  fillExtraPitcher(id, p) {
    const box = $(id);
    box.querySelector('[data-ep="name"]').value = p?.name || '';
    box.querySelector('[data-ep="number"]').value = p?.number || '';
  }

  startGame() {
    const away = this.readPlayerTable($('table-away'));
    const home = this.readPlayerTable($('table-home'));
    const epAway = this.readExtraPitcher('ep-away');
    const epHome = this.readExtraPitcher('ep-home');
    const warnings = [];
    for (const [label, list, ep] of [['先攻', away, epAway], ['後攻', home, epHome]]) {
      const pos = list.map(p => p.position).filter(Boolean);
      const dup = [...new Set(pos.filter((p, i) => pos.indexOf(p) !== i))];
      if (dup.length) warnings.push(`${label}：守備位置「${dup.map(d => POS_NAME[d]).join('・')}」が重複しています`);
      if (!pos.includes(1) && !ep) warnings.push(`${label}：投手（1）がいません（投球数が数えられません）`);
    }
    if (warnings.length && !confirm(warnings.join('\n') + '\n\nこのまま試合を始めますか？')) return;

    const game = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: $('input-date').value,
      tournament: $('input-tournament').value.trim(),
      innings: +$('input-innings').value || 6,
      pitchLimit: +$('input-pitch-limit').value,
      awayTeam: { name: $('input-away-team').value.trim() || '先攻チーム', players: away, pitcher: epAway, bench: this.readBench('bench-away') },
      homeTeam: { name: $('input-home-team').value.trim() || '後攻チーム', players: home, pitcher: epHome, bench: this.readBench('bench-home') },
      status: 'playing',
      createdAt: Date.now()
    };
    // 次の試合で呼び出せるよう、両チームのメンバーを保存しておく
    if ($('input-away-team').value.trim()) this.teams.save(game.awayTeam.name, away, game.awayTeam.bench);
    if ($('input-home-team').value.trim()) this.teams.save(game.homeTeam.name, home, game.homeTeam.bench);
    this.engine = new GameEngine(game, (g) => this.storage.save(g));
    this.engine.save();
    this.show('game');
    this.renderGame();
    this.toast(`プレイボール！<small>1回表 ${esc(game.awayTeam.name)}の攻撃</small>`, 1800);
  }

  // ===== 記録画面 =====
  openGame(id) {
    const g = this.storage.get(id);
    this.engine = new GameEngine(g, (game) => this.storage.save(game));
    this.show('game');
    this.renderGame();
  }

  onPitch(kind) {
    const r = this.engine.pitch(kind);
    if (!r) return;
    if (r.play) this.afterPlay(r.play, r.play.type === 'walk' ? 'フォアボール！<small>バッターは一塁へ</small>' : '三振！');
    else this.renderGame();
  }

  onPlay(type) {
    const e = this.engine;
    if (e.s.gameOver) return;
    if (RUNNER_ONLY.includes(type)) {
      if (!e.hasRunners()) { this.toast('ランナーがいません'); return; }
      this.pending = { type, fielder: null };
      this.openRunners(type, false);
      return;
    }
    this.pending = { type, fielder: null };
    if (ASK_FIELDER.includes(type)) { this.openFielder(type); return; }
    this.proceed();
  }

  openFielder(type) {
    const texts = {
      hit: ['打球はどこへ？', '打球が飛んだ方向（守備位置）をタップ'],
      out: ['どこでアウトになった？', '最初にボールを捕った選手の守備位置をタップ'],
      error: ['エラーしたのは？', 'エラーした選手の守備位置をタップ'],
      fc: ['打球を捕ったのは？', '打球を捕った選手の守備位置をタップ'],
      sacrifice: ['バントを捕ったのは？', 'バントを処理した選手の守備位置をタップ'],
      bunthit: ['バントが転がったのは？', 'バントを処理した選手の守備位置をタップ（わからなければ「とばす」）'],
      sacfly: ['フライを捕ったのは？', 'フライを捕った選手の守備位置をタップ']
    };
    const key = texts[type] ? type : (HIT_TYPES.includes(type) ? 'hit' : 'out');
    $('fielder-title').textContent = texts[key][0];
    $('fielder-desc').textContent = texts[key][1];
    this.openModal('modal-fielder');
  }

  onFielder(pos) {
    this.closeModal('modal-fielder');
    if (!this.pending) return;
    this.pending.fielder = pos;
    this.proceed();
  }

  proceed() {
    const { type, fielder } = this.pending;
    if (this.engine.needsRunnerModal(type)) { this.openRunners(type, true); return; }
    const play = this.engine.batterPlay(type, fielder, null);
    this.pending = null;
    this.afterPlay(play);
  }

  openRunners(type, withBatter) {
    const e = this.engine;
    this.dest = e.defaultDest(type);
    this.pending.withBatter = withBatter;
    $('runners-title').textContent = withBatter ? 'ランナーはどこまで進んだ？' :
      { steal: '盗塁の結果は？', wildpitch: '進んだランナーは？', pickoff: 'アウトになったランナーは？' }[type];
    $('runner-error').classList.add('hidden');
    const rows = [];
    for (let i = 2; i >= 0; i--) {
      const r = e.s.bases[i];
      if (!r) continue;
      const choices = [['out', 'アウト']];
      for (let j = i; j < 3; j++) choices.push([j, j === i ? `${BASE_NAME[j]}（そのまま）` : BASE_NAME[j]]);
      choices.push([3, 'ホームイン']);
      rows.push({ key: i, title: `${BASE_NAME[i]}ランナー：${r.name}`, choices, batter: false });
    }
    if (withBatter) {
      const b = e.currentBatter();
      rows.push({ key: 'batter', title: `バッター：${b.label}`, batter: true,
        choices: [['out', 'アウト'], [0, '一塁'], [1, '二塁'], [2, '三塁'], [3, 'ホームイン']] });
    }
    $('runner-options').innerHTML = rows.map(row => `
      <div class="runner-row ${row.batter ? 'batter' : ''}">
        <div class="runner-row-title">${esc(row.title)}</div>
        <div class="runner-choices">
          ${row.choices.map(([v, label]) => `<button class="dest-btn ${v === 'out' ? 'out' : ''} ${v === 3 ? 'home' : ''}" data-key="${row.key}" data-dest="${v}">${label}</button>`).join('')}
        </div>
      </div>`).join('');
    $('runner-options').querySelectorAll('.dest-btn').forEach(btn => btn.addEventListener('click', () => {
      const v = btn.dataset.dest;
      this.dest[btn.dataset.key] = v === 'out' ? 'out' : +v;
      this.markDest();
    }));
    this.markDest();
    this.openModal('modal-runners');
  }

  markDest() {
    $('runner-options').querySelectorAll('.dest-btn').forEach(btn => {
      const cur = this.dest[btn.dataset.key];
      btn.classList.toggle('selected', String(cur) === btn.dataset.dest);
    });
  }

  confirmRunners() {
    const e = this.engine;
    const { type, fielder, withBatter } = this.pending;
    const err = e.validate(this.dest, withBatter);
    const showErr = (msg) => { $('runner-error').textContent = msg; $('runner-error').classList.remove('hidden'); };
    if (err) { showErr(err); return; }
    if (!withBatter && [0, 1, 2].every(i => !e.s.bases[i] || this.dest[i] === i)) {
      showErr('動いたランナー（またはアウトになったランナー）を選んでください。');
      return;
    }
    this.closeModal('modal-runners');
    const play = withBatter ? e.batterPlay(type, fielder, this.dest) : e.runnerPlay(type, this.dest);
    this.pending = null;
    this.afterPlay(play);
  }

  afterPlay(play, message) {
    this.renderGame();
    if (!play) return;
    const e = this.engine;
    if (e.s.gameOver) {
      this.toast(`${e.s.endReason === 'サヨナラ' ? 'サヨナラ！' : 'ゲームセット'}<small>${e.total('away')} - ${e.total('home')}</small>`, 2200);
    } else if (play.endsHalf) {
      this.toast(`チェンジ<small>${e.s.inning}回${e.s.isTop ? '表' : '裏'} ${esc(e.team(e.side).name)}の攻撃</small>`, 1800);
    } else if (play.runs > 0) {
      this.toast(`${play.runs}点！${message ? `<small>${message.replace(/<[^>]+>/g, '')}</small>` : ''}`);
    } else if (message) {
      this.toast(message);
    }
  }

  onUndo() {
    const r = this.engine.undo();
    if (!r) { this.toast('戻せる記録がありません'); return; }
    this.renderGame();
    this.toast(r.play ? `取り消しました<small>${esc(r.play.short)}（${esc(r.play.batter || r.play.label)}）</small>` : '1球取り消しました');
  }

  renderGame() {
    const e = this.engine;
    const s = e.s;
    $('game-inning-label').textContent = s.gameOver ? '試合終了'
      : `${s.inning}回${s.isTop ? '表' : '裏'}${s.inning === e.game.innings ? '（最終回）' : ''}`;
    $('scoreboard').innerHTML = scoreboardHTML(e);

    for (let i = 0; i < 3; i++) {
      const r = s.bases[i];
      $(`base-${i}`).classList.toggle('on', !!r);
      $(`runner-${i}`).textContent = r ? r.name.slice(0, 3) : '';
    }
    const dots = (n, max) => Array.from({ length: max }, (_, i) => `<span class="dot ${i < n ? 'on' : ''}"></span>`).join('');
    $('dots-b').innerHTML = dots(s.count.balls, 3);
    $('dots-s').innerHTML = dots(s.count.strikes, 2);
    $('dots-o').innerHTML = dots(s.outs, 2);

    const pi = $('pitcher-info');
    if (!s.gameOver) {
      const p = e.currentPitcher();
      const n = e.pitchCountOf(p);
      const limit = e.game.pitchLimit || 0;
      pi.className = 'pitcher-info' + (limit && n >= limit ? ' over' : (limit && n >= limit - 10 ? ' warn' : ''));
      pi.innerHTML = `投手 ${esc(p.name)}<br><b>${n}球</b>${limit ? ` / 目安${limit}球` : ''}`;
    } else {
      pi.innerHTML = '';
    }

    if (!s.gameOver) {
      const b = e.currentBatter();
      $('batter-order').textContent = b.order;
      $('batter-name').textContent = b.label;
      $('batter-sub').textContent = [b.number ? `#${b.number}` : '', POS_NAME[b.position] || '', e.team(e.side).name].filter(Boolean).join('・');
      const today = this.engine.plays.filter(p => p.kind === 'batter' && p.side === e.side && p.order === b.order && p.batter === b.label).map(p => p.short);
      $('batter-today').textContent = today.length ? `今日：${today.join('、')}` : '';
    }
    $('live-controls').classList.toggle('hidden', s.gameOver);
    document.querySelector('.current-batter').classList.toggle('hidden', s.gameOver);
    $('gameover-panel').classList.toggle('hidden', !s.gameOver);
    if (s.gameOver) {
      $('gameover-title').textContent = statusLabel(e);
      $('gameover-score').textContent = `${e.team('away').name} ${e.total('away')} - ${e.total('home')} ${e.team('home').name}`;
    }
    this.renderLog();
  }

  renderLog() {
    const plays = this.engine.plays.slice(-40).reverse();
    if (!plays.length) { $('play-log').innerHTML = '<p class="empty">まだ記録がありません</p>'; return; }
    $('play-log').innerHTML = plays.map(p => {
      const change = p.endsHalf ? `<div class="log-change">── ${p.inning}回${p.isTop ? '表' : '裏'} 終了 ──</div>` : '';
      const who = p.kind === 'batter' ? `<b>${esc(p.batter)}</b>：` : '';
      const runs = p.runs > 0 ? ` <b style="color:#d32f2f">${p.runs}点</b>` : '';
      return `${change}<div class="log-entry">
        <span class="log-inning">${p.inning}${p.isTop ? '表' : '裏'}</span>
        <span class="log-mark ${CATEGORY[p.type]}">${esc(p.short)}</span>
        <span class="log-text">${who}${esc(p.label)}${p.detail ? `<br><small>${esc(p.detail)}</small>` : ''}${runs}</span>
      </div>`;
    }).join('');
  }

  // ===== 時間切れ・コールドなどで早く終える =====
  openEnd() {
    const e = this.engine;
    if (!e || e.s.gameOver) return;
    const s = e.s;
    const half = `${s.inning}回${s.isTop ? '表' : '裏'}`;
    const atStart = s.outs === 0 && !s.count.seq?.length && !e.halfHasPlays(s.inning, s.isTop);
    $('end-planned').textContent = e.game.innings;
    $('end-now-when').textContent = atStart ? `${half}は行わない` : `${half}の途中で終了`;
    const already = e.game.innings === s.inning;
    $('end-last-box').classList.toggle('hidden', already);
    $('end-last-title').textContent = `${s.inning}回で最後にする`;
    $('end-last-desc').textContent = s.isTop
      ? `${s.inning}回の裏が終わったら自動で試合終了。後攻がリードしていれば${s.inning}回表の終わりで終了（裏は X）`
      : `${s.inning}回裏が終わったら自動で試合終了。後攻が勝ち越したらその時点でサヨナラ`;
    this.openModal('modal-end');
  }

  lastInning() {
    const e = this.engine;
    e.setLastInning();
    this.closeModal('modal-end');
    this.renderGame();
    if (e.s.gameOver) this.toast(`ゲームセット<small>${e.total('away')} - ${e.total('home')}</small>`, 2200);
    else this.toast(`${e.s.inning}回で終了します<small>この回が終わると自動で試合終了</small>`, 2200);
  }

  endNow(reason) {
    const e = this.engine;
    e.endGame(reason);
    this.closeModal('modal-end');
    this.renderGame();
    this.toast(`ゲームセット<small>${e.total('away')} - ${e.total('home')}（${esc(reason === '試合終了' ? '終了' : reason)}）</small>`, 2200);
  }

  // ===== 控え選手の表 =====
  fillBench(id, bench, minRows = 4) {
    const list = bench || [];
    let html = '';
    for (let i = 0; i < Math.max(minRows, list.length + 1); i++) html += this.benchRowHTML(list[i]);
    $(id).querySelector('tbody').innerHTML = html;
    this.updateBenchCount(id);
  }

  benchRowHTML(p = {}) {
    return `<tr>
      <td><input type="text" data-field="name" value="${esc(p.name)}" placeholder="控え選手の名前"></td>
      <td><input type="text" inputmode="numeric" data-field="number" value="${esc(p.number)}" placeholder="#"></td>
    </tr>`;
  }

  addBenchRow(id) {
    $(id).querySelector('tbody').insertAdjacentHTML('beforeend', this.benchRowHTML());
    const inputs = $(id).querySelectorAll('[data-field="name"]');
    inputs[inputs.length - 1].focus();
  }

  readBench(id) {
    return [...$(id).querySelectorAll('tbody tr')].map(tr => ({
      name: tr.querySelector('[data-field="name"]').value.trim(),
      number: tr.querySelector('[data-field="number"]').value.trim()
    })).filter(p => p.name);
  }

  updateBenchCount(id) {
    const box = $(id + '-box');
    if (box) box.querySelector('.bench-count').textContent = this.readBench(id).length;
  }

  // ===== 選手交代 =====
  openSub(side) {
    this.subSide = side;
    const e = this.engine;
    document.querySelectorAll('#sub-team-seg .seg-btn').forEach(b => {
      b.textContent = `${b.dataset.side === 'away' ? '先攻' : '後攻'}：${e.team(b.dataset.side).name}`;
      b.classList.toggle('active', b.dataset.side === side);
    });
    this.fillPlayerTable($('sub-table'), e.lineup(side), e.lineup(side).length);
    this.fillExtraPitcher('ep-sub', e.team(side).pitcher);
    $('ep-sub').open = !!e.team(side).pitcher;
    this.fillBench('bench-sub', e.team(side).bench, 2);
    $('bench-sub-box').open = false;
    this.renderSubQuick();
    this.openModal('modal-sub');
  }

  // 交代画面の表（まだ保存していない状態）を読む
  subRows() {
    return [...$('sub-table').querySelectorAll('tbody tr')].map(tr => ({
      tr,
      pos: tr.querySelector('[data-field="position"]'),
      name: tr.querySelector('[data-field="name"]'),
      number: tr.querySelector('[data-field="number"]')
    }));
  }

  renderSubQuick() {
    const rows = this.subRows();
    const bench = this.readBench('bench-sub');
    const posLabel = (v) => (+v === 10 ? 'DH' : POS_SHORT[+v] || '');
    const who = (r, i) => `${i + 1}番 ${r.name.value || `${i + 1}番打者`}${r.pos.value ? `（${posLabel(r.pos.value)}）` : ''}`;
    $('sub-out').innerHTML = rows.map((r, i) => `<option value="${i}">${esc(who(r, i))}</option>`).join('');
    const benchOpts = bench.map((p, j) => `<option value="${j}">${esc(p.name)}${p.number ? ` #${esc(p.number)}` : ''}</option>`).join('');
    $('sub-in').innerHTML = benchOpts || '<option value="">控えなし（下で追加）</option>';
    $('btn-sub-swap').disabled = !bench.length;

    const pIdx = rows.findIndex(r => +r.pos.value === 1);
    const ep = this.readExtraPitcher('ep-sub');
    const cur = pIdx >= 0 ? rows[pIdx].name.value : ep?.name;
    const opts = [];
    rows.forEach((r, i) => { if (i !== pIdx && r.name.value) opts.push(`<option value="row:${i}">${esc(who(r, i))}${pIdx >= 0 ? ' ↔ 守備を入れ替え' : ''}</option>`); });
    bench.forEach((p, j) => opts.push(`<option value="bench:${j}">控え：${esc(p.name)}${p.number ? ` #${esc(p.number)}` : ''}</option>`));
    $('sub-pitcher').innerHTML = `<option value="">今の投手：${esc(cur || '未登録')} → 次の投手を選ぶ</option>` + opts.join('');
  }

  // 控え選手を打順に入れる（下がった選手は再出場できないので控えには戻さない）
  subSwap() {
    const i = +$('sub-out').value;
    const j = $('sub-in').value;
    if (j === '') return;
    const bench = this.readBench('bench-sub');
    const p = bench[+j];
    const r = this.subRows()[i];
    const outName = r.name.value || `${i + 1}番打者`;
    r.name.value = p.name;
    r.number.value = p.number;
    bench.splice(+j, 1);
    this.fillBench('bench-sub', bench, 2);
    this.renderSubQuick();
    r.tr.classList.add('changed');
    this.toast(`${i + 1}番：${esc(outName)} → ${esc(p.name)}<small>守備が変わるときは表の「守備」も直して「保存」</small>`, 2600);
  }

  subPitcher() {
    const v = $('sub-pitcher').value;
    if (!v) return;
    const rows = this.subRows();
    const pIdx = rows.findIndex(r => +r.pos.value === 1);
    const ep = this.readExtraPitcher('ep-sub');
    const [kind, idx] = v.split(':');
    let msg = '';
    if (kind === 'row') {
      const r = rows[+idx];
      const oldPos = r.pos.value;
      r.pos.value = '1';
      r.tr.classList.add('changed');
      if (pIdx >= 0) {
        rows[pIdx].pos.value = oldPos;
        rows[pIdx].tr.classList.add('changed');
        msg = `${r.name.value}が投手に、${rows[pIdx].name.value}は${oldPos ? POS_NAME[+oldPos] : '守備なし'}へ`;
      } else {
        // 打順外の投手（DH制）がいた場合：その投手は下がり、DHは解除
        this.fillExtraPitcher('ep-sub', null);
        msg = `${r.name.value}が投手に（打順外の投手は交代）`;
      }
    } else {
      const bench = this.readBench('bench-sub');
      const p = bench[+idx];
      if (pIdx >= 0) {
        const r = rows[pIdx];
        msg = `${r.name.value || '投手'} → ${p.name}（${pIdx + 1}番に入ります）`;
        r.name.value = p.name;
        r.number.value = p.number;
        r.tr.classList.add('changed');
      } else {
        msg = `${ep?.name || '投手'} → ${p.name}（打順外の投手）`;
        this.fillExtraPitcher('ep-sub', { name: p.name, number: p.number });
        $('ep-sub').open = true;
      }
      bench.splice(+idx, 1);
      this.fillBench('bench-sub', bench, 2);
    }
    this.renderSubQuick();
    this.toast(`投手交代：${esc(msg)}<small>よければ「保存」を押してください</small>`, 2800);
  }

  saveSub() {
    // 打順の人数は試合の途中で変えない（空欄の行も残す）
    const n = this.engine.lineup(this.subSide).length;
    const rows = [...$('sub-table').querySelectorAll('tbody tr')].slice(0, n).map(tr => ({
      position: +tr.querySelector('[data-field="position"]').value || 0,
      name: tr.querySelector('[data-field="name"]').value.trim(),
      number: tr.querySelector('[data-field="number"]').value.trim()
    }));
    this.engine.updateLineup(this.subSide, rows, this.readExtraPitcher('ep-sub'), this.readBench('bench-sub'));
    this.closeModal('modal-sub');
    this.renderGame();
    this.toast('選手を変更しました');
  }

  // ===== 試合結果 =====
  showSummary(id) {
    const game = this.storage.get(id);
    const e = new GameEngine(game);
    const a = e.total('away');
    const h = e.total('home');
    const statsTable = (side) => {
      const rows = e.battingStats(side);
      return `<div class="book-wrap"><table class="stats-table">
        <thead><tr><th>打順</th><th>選手</th><th>打席</th><th>打数</th><th>安打</th><th>打点</th><th>得点</th><th>三振</th><th>四死球</th><th>盗塁</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td>${r.order}</td><td class="name">${esc(r.name)}</td><td>${r.pa}</td><td>${r.ab}</td><td>${r.h}</td><td>${r.rbi}</td><td>${r.r}</td><td>${r.k}</td><td>${r.bb}</td><td>${r.sb}</td></tr>`).join('')}</tbody>
      </table></div>`;
    };
    const pitchTable = (side) => {
      const rows = e.pitchingStats(side);
      if (!rows.length) return '<p class="hint">記録なし</p>';
      return `<table class="stats-table">
        <thead><tr><th>投手</th><th>球数</th><th>打者</th><th>被安打</th><th>奪三振</th><th>四死球</th><th>失点</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td class="name">${esc(r.name)}</td><td>${r.pitches}</td><td>${r.bf}</td><td>${r.h}</td><td>${r.k}</td><td>${r.bb}</td><td>${r.r}</td></tr>`).join('')}</tbody>
      </table>`;
    };

    $('summary-content').innerHTML = `
      <section class="card">
        <p class="final-meta">${esc(game.date || '')} ${esc(game.tournament || '')}</p>
        <div class="final-score">
          <div class="final-team ${a > h ? 'win' : ''}"><div class="name">${esc(game.awayTeam.name)}</div><div class="runs">${a}</div></div>
          <div class="final-dash">-</div>
          <div class="final-team ${h > a ? 'win' : ''}"><div class="name">${esc(game.homeTeam.name)}</div><div class="runs">${h}</div></div>
        </div>
        <div class="scoreboard-wrap" style="border-radius:8px">${scoreboardHTML(e)}</div>
      </section>
      ${['away', 'home'].map(side => `
        <section class="card">
          <h3>${side === 'away' ? '先攻' : '後攻'}：${esc(e.team(side).name)}</h3>
          ${statsTable(side)}
          <h3 style="margin-top:14px">投手</h3>
          ${pitchTable(side)}
        </section>`).join('')}
      <section class="card">
        <h3>スコアブック</h3>
        <p class="book-legend">横にスクロールできます。指で広げると拡大できます。</p>
        ${scorebookImagesHTML(e)}
      </section>
      <div class="summary-actions">
        <button class="btn btn-primary btn-large" id="btn-summary-share">📤 LINE・メールで送る</button>
        <button class="btn btn-secondary" id="btn-summary-export">📦 試合データを別のスマホに渡す</button>
        <button class="btn btn-secondary" id="btn-reopen">記録画面に戻る（修正する）</button>
      </div>`;
    $('btn-summary-share').addEventListener('click', () => this.openShare(e));
    $('btn-summary-export').addEventListener('click', () => this.exportGame(game.id));
    $('btn-reopen').addEventListener('click', () => this.openGame(game.id));
    this.show('summary');
  }

  // ===== LINE・メールで送る =====
  // 画像は先に作っておく（送信ボタンを押した瞬間に共有画面を開かないとスマホで弾かれるため）
  async openShare(e) {
    this.shareText = resultText(e);
    this.shareTitle = `${e.game.awayTeam.name} ${e.total('away')}-${e.total('home')} ${e.game.homeTeam.name}`;
    this.shareFiles = [];
    $('link-share-line').href = `https://line.me/R/share?text=${encodeURIComponent(this.shareText)}`;
    $('link-share-mail').href = `mailto:?subject=${encodeURIComponent(`【${statusLabel(e)}】${this.shareTitle}`)}&body=${encodeURIComponent(this.shareText)}`;
    $('share-title').textContent = e.s.gameOver ? 'LINE・メールで送る' : '途中経過を送る';
    $('share-previews').innerHTML = '<div class="spinner"></div>';
    this.openModal('modal-share');
    this.shareFiles = await buildShareFiles(e);
    (this.previewUrls || []).forEach(u => URL.revokeObjectURL(u));
    this.previewUrls = this.shareFiles.map(f => URL.createObjectURL(f));
    $('share-previews').innerHTML = this.previewUrls.map((u, i) =>
      `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="スコアブック画像${i + 1}"></a>`).join('');
    const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: this.shareFiles }));
    $('btn-share-images').classList.toggle('hidden', !canShareFiles);
    $('share-no-direct').classList.toggle('hidden', canShareFiles);
  }

  async shareImages() {
    try {
      await navigator.share({ files: this.shareFiles, title: this.shareTitle });
    } catch (err) {
      if (err.name !== 'AbortError') this.toast('送れませんでした<small>「画像を保存」してからLINEで送ってください</small>', 2600);
    }
  }

  saveImages() {
    this.shareFiles.forEach((f, i) => setTimeout(() => {
      const a = document.createElement('a');
      a.href = this.previewUrls[i];
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 600));
    this.toast('画像を保存しました<small>写真アプリやダウンロードから送れます</small>', 2400);
  }

  async copyText() {
    try {
      await navigator.clipboard.writeText(this.shareText);
      this.toast('コピーしました<small>LINEやメールに貼り付けてください</small>');
    } catch {
      prompt('下の文字をコピーしてください', this.shareText);
    }
  }

  // ===== データを渡す・バックアップ =====
  exportGame(id) {
    const g = this.storage.get(id);
    this.openExport([g], gameLabel(g), {
      title: '試合データを別のスマホに渡す',
      desc: '送った試合を、受け取った人のスマホで続きから記録したり、結果を見たりできます。',
      warn: g.status !== 'finished',
      heading: `${g.awayTeam.name} vs ${g.homeTeam.name}（${g.date || ''}）`
    });
  }

  exportAll() {
    const games = this.storage.getAll();
    if (!games.length) { this.toast('保存された試合がありません'); return; }
    this.openExport(games, `全${games.length}試合_${new Date().toLocaleDateString('sv-SE')}`, {
      title: '全試合をバックアップ',
      desc: `${games.length}試合をまとめて送ります。LINEのKeepメモや自分あてのメールに送っておけば、スマホを替えたときも読み込めます。`,
      warn: false,
      heading: `全${games.length}試合のバックアップ（${new Date().toLocaleDateString('ja-JP')}）`
    });
  }

  async openExport(games, label, opt) {
    const token = (this.exportToken = (this.exportToken || 0) + 1);
    this.exportFile = makeExportFile(games, label);
    this.exportMessage = '';
    $('export-title').textContent = opt.title;
    $('export-desc').textContent = opt.desc;
    $('export-file-name').textContent = `${this.exportFile.name}（${Math.max(1, Math.round(this.exportFile.size / 1024))}KB）`;
    $('export-warn').classList.toggle('hidden', !opt.warn);
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [this.exportFile] }));
    $('btn-export-share').classList.toggle('hidden', !canShare);
    $('export-code-loading').classList.remove('hidden');
    $('export-code-ready').classList.add('hidden');
    $('export-too-long').classList.add('hidden');
    this.openModal('modal-export');

    let result;
    try { result = await makeTransferCode(games); } catch { result = { ok: false }; }
    if (token !== this.exportToken) return;
    $('export-code-loading').classList.add('hidden');
    if (!result.ok) { $('export-too-long').classList.remove('hidden'); return; }
    this.exportMessage = [
      '⚾ スコアブックの試合データ',
      opt.heading,
      '',
      '【受け取った人へ】このメッセージを長押し→「コピー」して、スコアブックアプリの「📥 データを読み込む」→「📋 コピーしたデータを読み込む」を押してください。',
      '（下のリンクをタップしても読み込めます）',
      `${appUrl()}?openExternalBrowser=1#d=${result.code}`
    ].join('\n');
    $('link-export-line').href = `https://line.me/R/share?text=${encodeURIComponent(this.exportMessage)}`;
    $('btn-export-sharetext').classList.toggle('hidden', !navigator.share);
    $('export-code-info').textContent = `メッセージの長さ：約${this.exportMessage.length.toLocaleString()}文字（LINEで送れる長さです）`;
    $('export-code-ready').classList.remove('hidden');
  }

  async copyExport() {
    try {
      await navigator.clipboard.writeText(this.exportMessage);
      this.toast('コピーしました<small>LINEのトークに貼り付けて送ってください</small>', 2200);
    } catch {
      prompt('下の文字を全部コピーしてください', this.exportMessage);
    }
  }

  async shareExportText() {
    try {
      await navigator.share({ text: this.exportMessage });
    } catch (err) {
      if (err.name !== 'AbortError') this.toast('送れませんでした<small>「コピー」してLINEに貼り付けてください</small>', 2600);
    }
  }

  async shareExport() {
    try {
      await navigator.share({ files: [this.exportFile], title: this.exportFile.name });
    } catch (err) {
      if (err.name !== 'AbortError') this.toast('送れませんでした<small>「ファイルを保存」してから送ってください</small>', 2600);
    }
  }

  saveExport() {
    const url = URL.createObjectURL(this.exportFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.exportFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    this.toast('保存しました<small>ファイルアプリやダウンロードから送れます</small>', 2400);
  }

  openImport() {
    $('input-import-file').value = '';
    $('import-text').value = '';
    $('import-error').classList.add('hidden');
    this.openModal('modal-import');
  }

  async importFromClipboard() {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.showImportError('コピーした文字を読み取れませんでした。下の欄を長押しして「ペースト」し、「貼り付けたデータを読み込む」を押してください。');
      $('import-text').focus();
      return;
    }
    if (!text.trim()) { this.showImportError('コピーされた文字がありません。LINEのメッセージを長押しして「コピー」してください。'); return; }
    this.importText(text);
  }

  async importFromFile(file) {
    if (file.size > 5 * 1024 * 1024) { this.showImportError('ファイルが大きすぎます。'); return; }
    this.importText(await file.text());
  }

  // リンク（…#d=BSB1.…）から開かれたとき
  importFromLink() {
    const m = location.hash.match(CODE_RE);
    if (!m) return;
    const code = m[0];
    history.replaceState(null, '', location.pathname);
    this.openImport();
    this.importText(code);
  }

  showImportError(msg) {
    $('import-error').textContent = msg;
    $('import-error').classList.remove('hidden');
  }

  async importText(text) {
    $('import-error').classList.add('hidden');
    let games;
    try { games = await parseImport(text); } catch (err) { this.showImportError(err.message); return; }

    const existing = new Map(this.storage.getAll().map(g => [g.id, g]));
    const dup = games.filter(g => existing.has(g.id));
    let skip = new Set();
    if (dup.length) {
      const list = dup.slice(0, 3).map(g => {
        const sc = g.engine?.state?.scores;
        return `・${g.awayTeam.name} vs ${g.homeTeam.name}（${g.date || ''}）${sc ? ` ${sum(sc.away)}-${sum(sc.home)}` : ''}`;
      }).join('\n') + (dup.length > 3 ? `\nほか${dup.length - 3}試合` : '');
      const ok = confirm(`このスマホにも同じ試合があります。\n${list}\n\n受け取ったデータで上書きしますか？\n（「キャンセル」なら、新しい試合だけ読み込みます）`);
      if (!ok) skip = new Set(dup.map(g => g.id));
    }
    const toSave = games.filter(g => !skip.has(g.id));
    if (!toSave.length) { this.closeModal('modal-import'); this.toast('読み込みませんでした'); return; }
    // 古い順に保存して、一覧が新しい順に並ぶようにする
    [...toSave].reverse().forEach(g => this.storage.save(g));
    this.closeModal('modal-import');

    if (toSave.length === 1) {
      const g = toSave[0];
      this.toast(`読み込みました<small>${esc(g.awayTeam.name)} vs ${esc(g.homeTeam.name)}</small>`, 2000);
      if (g.status === 'finished') this.showSummary(g.id); else this.openGame(g.id);
    } else {
      this.renderHome();
      this.toast(`${toSave.length}試合を読み込みました`, 2000);
    }
  }

  // ===== 保存したチーム（毎回同じ自チームを入力しなくてよいように） =====
  renderTeamPicks() {
    const teams = this.teams.all();
    document.querySelectorAll('.team-pick').forEach(sel => {
      sel.innerHTML = `<option value="">📋 保存したチームから選ぶ${teams.length ? `（${teams.length}）` : '（試合を始めると保存されます）'}</option>` +
        teams.map((t, i) => `<option value="${i}">${esc(t.name)}（${t.players.filter(p => p.name).length}人）</option>`).join('');
      sel.disabled = !teams.length;
    });
  }

  pickTeam(sel) {
    const t = this.teams.all()[+sel.value];
    sel.value = '';
    if (!t) return;
    const side = sel.dataset.team;
    $(side === 'away' ? 'input-away-team' : 'input-home-team').value = t.name;
    this.fillPlayerTable($(side === 'away' ? 'table-away' : 'table-home'), t.players);
    this.fillBench(side === 'away' ? 'bench-away' : 'bench-home', t.bench || []);
    this.toast(`「${esc(t.name)}」を入れました<small>今日のオーダーに合わせて直してください</small>`, 2200);
  }

  // ===== オーダー表の読み取り（Tesseract.js：無料・端末内で処理） =====
  ocrStep(name) {
    ['upload', 'hand', 'crop', 'processing', 'result'].forEach(s => $(`ocr-step-${s}`).classList.toggle('hidden', s !== name));
  }

  openOCR(side) {
    this.ocrSide = side;
    this.ocrStep('upload');
    $('input-ocr-file').value = '';
    this.openModal('modal-ocr');
  }

  async loadOcrPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      this.ocr = { img, rot: 0, rect: null };
      this.buildOcrSource();
      this.ocrStep('crop');
      requestAnimationFrame(() => this.drawCrop());
    } catch {
      this.toast('写真を開けませんでした', 2000);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // 回転を反映した元画像（長い辺は最大3000px）
  buildOcrSource() {
    const { img, rot } = this.ocr;
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k);
    const h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas');
    const swap = rot % 2 === 1;
    c.width = swap ? h : w;
    c.height = swap ? w : h;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rot * Math.PI / 2);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    this.ocr.src = c;
    this.ocr.rect = null;
    this.ocr.preview = null;
  }

  rotateOcr() {
    this.ocr.rot = (this.ocr.rot + 1) % 4;
    this.buildOcrSource();
    this.drawCrop();
  }

  drawCrop() {
    const o = this.ocr;
    if (!o) return;
    const { src, rect } = o;
    const cv = $('ocr-crop-canvas');
    const maxW = cv.parentElement.clientWidth || 320;
    const maxH = Math.round(window.innerHeight * 0.55);
    const k = Math.min(maxW / src.width, maxH / src.height);
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(src.width * k);
    const h = Math.round(src.height * k);
    if (!o.preview || o.view !== k) {
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      o.preview = document.createElement('canvas');
      o.preview.width = cv.width;
      o.preview.height = cv.height;
      const pctx = o.preview.getContext('2d');
      pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(src, 0, 0, cv.width, cv.height);
      o.view = k;
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(o.preview, 0, 0);
    if (rect) {
      ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, src.width, rect.y);
      ctx.fillRect(0, rect.y + rect.h, src.width, src.height - rect.y - rect.h);
      ctx.fillRect(0, rect.y, rect.x, rect.h);
      ctx.fillRect(rect.x + rect.w, rect.y, src.width - rect.x - rect.w, rect.h);
      ctx.strokeStyle = '#ffd600';
      ctx.lineWidth = 3 / k;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
    $('btn-ocr-start').textContent = rect ? 'この範囲を読み取る' : '写真全体を読み取る';
  }

  cropPoint(ev) {
    const r = $('ocr-crop-canvas').getBoundingClientRect();
    const { src, view } = this.ocr;
    return {
      x: Math.max(0, Math.min(src.width, (ev.clientX - r.left) / view)),
      y: Math.max(0, Math.min(src.height, (ev.clientY - r.top) / view))
    };
  }

  bindCrop() {
    const cv = $('ocr-crop-canvas');
    cv.addEventListener('pointerdown', (ev) => {
      if (!this.ocr) return;
      ev.preventDefault();
      cv.setPointerCapture(ev.pointerId);
      this.ocr.drag = this.cropPoint(ev);
    });
    cv.addEventListener('pointermove', (ev) => {
      const o = this.ocr;
      if (!o || !o.drag) return;
      const p = this.cropPoint(ev);
      o.rect = { x: Math.min(p.x, o.drag.x), y: Math.min(p.y, o.drag.y), w: Math.abs(p.x - o.drag.x), h: Math.abs(p.y - o.drag.y) };
      if (!o.raf) o.raf = requestAnimationFrame(() => { o.raf = 0; this.drawCrop(); });
    });
    const end = () => {
      const o = this.ocr;
      if (!o || !o.drag) return;
      o.drag = null;
      // 小さすぎる囲み（タップしただけ）は取り消し
      if (o.rect && (o.rect.w < o.src.width * 0.05 || o.rect.h < o.src.height * 0.03)) o.rect = null;
      this.drawCrop();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('文字読み取り機能を読み込めませんでした（通信環境を確認してください）'));
      document.head.appendChild(s);
    });
  }

  async runOCR() {
    const o = this.ocr;
    this.ocrStep('processing');
    $('ocr-progress').style.width = '0%';
    const status = $('ocr-status');
    let worker;
    let pass = 1;
    try {
      status.textContent = '読み取り機能を準備中...';
      await this.loadTesseract();
      worker = await Tesseract.createWorker('jpn', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            const pct = Math.round(m.progress * 100);
            $('ocr-progress').style.width = pct + '%';
            status.textContent = `文字を読み取り中${pass > 1 ? `（別の方法で再挑戦 ${pass}/3）` : ''}... ${pct}%`;
          } else if (m.status && m.status.includes('loading')) {
            status.textContent = '読み取り用データを準備中...';
          }
        }
      });
      // うまく読めなければ、画像の作り方と読み方を変えて最大3回試し、いちばん良い結果を使う
      const attempts = [['bin', '6'], ['bin', '4'], ['gray', '6']];
      let best = null;
      for (const [mode, psm] of attempts) {
        const canvas = prepareOcrImage(o.src, o.rect, mode);
        await worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: psm });
        const { data } = await worker.recognize(canvas);
        const parsed = parseOrderText(data.text);
        const score = parsed.players.filter(p => p.name).length * 10 + parsed.players.filter(p => p.number || p.position).length;
        if (!best || score > best.score) best = { parsed, text: data.text, score };
        if (parsed.players.filter(p => p.name).length >= 8) break;
        pass++;
      }
      this.showOcrResult(best.parsed, best.text);
    } catch (err) {
      console.error(err);
      status.textContent = err.message || '読み取りに失敗しました。手で入力してください。';
    } finally {
      if (worker) worker.terminate();
    }
  }

  // 手書き：Googleレンズなどでコピーした文字から選手を取り出す
  async handFromClipboard() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {
      this.handError('コピーした文字を読み取れませんでした。下の欄を長押しして「ペースト」し、「貼り付けた文字を読み込む」を押してください。');
      $('hand-text').focus();
      return;
    }
    $('hand-text').value = text;
    this.handParse(text);
  }

  handError(msg) {
    $('hand-error').textContent = msg;
    $('hand-error').classList.remove('hidden');
    $('hand-error').scrollIntoView({ block: 'center', behavior: 'smooth' });
    this.toast(esc(msg).replace('。', '。<small>') + '</small>', 3200);
  }

  handParse(text) {
    $('hand-error').classList.add('hidden');
    if (!String(text || '').trim()) { this.handError('文字がありません。Googleレンズで「コピー」してから、上の欄に貼り付けてください。'); return; }
    let parsed;
    try {
      parsed = parseOrderText(text);
    } catch (err) {
      console.error(err);
      parsed = null;
    }
    // 表の形がわからなくても、名前らしい行を上から順に入れる（あとで直せる）
    if (!parsed || !parsed.players.some(p => p.name)) parsed = { teamName: '', players: simpleNameList(text), bench: [] };
    if (!parsed.players.some(p => p.name)) {
      this.handError('選手の名前が見つかりませんでした。オーダー表の部分の文字をコピーしてください。');
      return;
    }
    this.showOcrResult(parsed, text, 'hand');
    const mc = document.querySelector('#modal-ocr .modal-content');
    if (mc) mc.scrollTop = 0;
  }

  showOcrResult(parsed, text, mode = 'photo') {
    this.ocrMode = mode;
    this.ocrBench = parsed.bench || [];
    const o = this.ocr;
    $('ocr-image').parentElement.classList.toggle('hidden', mode === 'hand');
    $('btn-ocr-recrop').textContent = mode === 'hand' ? '↺ 文字を貼り付け直す' : '↺ 範囲を選び直して読み直す';
    if (mode !== 'hand') {
      const r = o.rect || { x: 0, y: 0, w: o.src.width, h: o.src.height };
      const c = document.createElement('canvas');
      const k = Math.min(1, 1400 / r.w);
      c.width = Math.round(r.w * k);
      c.height = Math.round(r.h * k);
      c.getContext('2d').drawImage(o.src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
      $('ocr-image').src = c.toDataURL('image/jpeg', 0.85);
    }
    $('ocr-team-name').value = parsed.teamName || $(this.ocrSide === 'away' ? 'input-away-team' : 'input-home-team').value;
    this.fillPlayerTable($('ocr-table'), parsed.players);
    $('ocr-raw-text').textContent = text;
    this.ocrStep('result');
    const found = parsed.players.filter(p => p.name).length;
    this.toast(found >= 5 ? `${found}人分を読み取りました<small>${mode === 'hand' ? 'オーダー表と見比べて確認してください' : '写真と見比べて確認してください'}</small>`
      : found ? `${found}人分だけ読み取れました<small>範囲を選び直すか、手で直してください</small>`
        : 'うまく読み取れませんでした<small>範囲を選び直すか、手で入力してください</small>', 2600);
  }

  applyOCR() {
    const side = this.ocrSide;
    const name = $('ocr-team-name').value.trim();
    if (name) $(side === 'away' ? 'input-away-team' : 'input-home-team').value = name;
    this.fillPlayerTable($(side === 'away' ? 'table-away' : 'table-home'), this.readPlayerTable($('ocr-table')));
    const bench = this.ocrBench || [];
    if (bench.length) this.fillBench(side === 'away' ? 'bench-away' : 'bench-home', bench);
    this.closeModal('modal-ocr');
    this.toast(bench.length ? `登録しました<small>控え選手${bench.length}人も入れました</small>` : '登録しました');
  }
}

// ===== 保存したチーム =====
class TeamStore {
  constructor() { this.KEY = 'baseball_scorebook_archive_v10_teams_v1'; }
  all() {
    try { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch { return []; }
  }
  save(name, players, bench) {
    if (!name || !players.some(p => p.name)) return;
    const list = this.all().filter(t => t.name !== name);
    list.unshift({ name, players: players.map(p => ({ position: p.position, name: p.name, number: p.number })), bench: (bench || []).map(p => ({ name: p.name, number: p.number })), savedAt: Date.now() });
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, 30))); } catch { /* 容量不足なら保存しない */ }
  }
}

// ===== 読み取り用の画像づくり =====
// 選んだ範囲を切り取り → 文字が大きくなるよう拡大 → 白黒にする（場所ごとの明るさに合わせる）→ 表の罫線を消す
function prepareOcrImage(src, rect, mode) {
  const r = rect || { x: 0, y: 0, w: src.width, h: src.height };
  let k = Math.max(0.3, Math.min(4, 1800 / r.w));
  if (r.w * k * r.h * k > 7e6) k = Math.sqrt(7e6 / (r.w * r.h));
  const W = Math.max(1, Math.round(r.w * k));
  const H = Math.max(1, Math.round(r.h * k));
  const PAD = 24;
  const out = document.createElement('canvas');
  out.width = W + PAD * 2;
  out.height = H + PAD * 2;
  const octx = out.getContext('2d', { willReadFrequently: true });
  octx.fillStyle = '#fff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(src, r.x, r.y, r.w, r.h, PAD, PAD, W, H);
  const id = octx.getImageData(PAD, PAD, W, H);
  const px = id.data;
  const N = W * H;
  const gray = new Float32Array(N);
  let lo = 255, hi = 0;
  for (let i = 0, j = 0; j < N; i += 4, j++) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    gray[j] = g;
    if (g < lo) lo = g;
    if (g > hi) hi = g;
  }

  if (mode === 'gray') {
    const range = Math.max(1, hi - lo);
    for (let j = 0, i = 0; j < N; j++, i += 4) px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, ((gray[j] - lo) / range) * 255));
    octx.putImageData(id, PAD, PAD);
    return out;
  }

  // 白黒化（Bradley法：周りの平均より十分に暗い所を文字とみなす。影やムラに強い）
  const S = Math.max(15, Math.round(Math.min(W, H) / 10));
  const half = S >> 1;
  const IW = W + 1;
  const integ = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += gray[y * W + x];
      integ[(y + 1) * IW + x + 1] = integ[y * IW + x + 1] + row;
    }
  }
  const ink = new Uint8Array(N);
  for (let y = 0; y < H; y++) {
    const y1 = Math.max(0, y - half), y2 = Math.min(H - 1, y + half);
    for (let x = 0; x < W; x++) {
      const x1 = Math.max(0, x - half), x2 = Math.min(W - 1, x + half);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const total = integ[(y2 + 1) * IW + x2 + 1] - integ[y1 * IW + x2 + 1] - integ[(y2 + 1) * IW + x1] + integ[y1 * IW + x1];
      const mean = total / count;
      const g = gray[y * W + x];
      if (g < mean * 0.85 && mean - g > 18) ink[y * W + x] = 1;
    }
  }

  // 罫線（長い横線・縦線）を消す。少し斜めでも拾えるよう、上下（左右）1pxずつまとめて見る
  const erase = new Uint8Array(N);
  const hMin = Math.max(80, Math.round(W / 9));
  for (let y = 0; y < H; y++) {
    let start = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && (ink[y * W + x] || (y > 0 && ink[(y - 1) * W + x]) || (y < H - 1 && ink[(y + 1) * W + x]));
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start >= hMin) for (let i = start; i < x; i++) erase[y * W + i] = 1;
        start = -1;
      }
    }
  }
  const vMin = Math.max(80, Math.round(H / 5));
  for (let x = 0; x < W; x++) {
    let start = -1;
    for (let y = 0; y <= H; y++) {
      const on = y < H && (ink[y * W + x] || (x > 0 && ink[y * W + x - 1]) || (x < W - 1 && ink[y * W + x + 1]));
      if (on && start < 0) start = y;
      if (!on && start >= 0) {
        if (y - start >= vMin) for (let i = start; i < y; i++) erase[i * W + x] = 1;
        start = -1;
      }
    }
  }
  for (let j = 0, i = 0; j < N; j++, i += 4) {
    const v = ink[j] && !erase[j] ? 0 : 255;
    px[i] = px[i + 1] = px[i + 2] = v;
    px[i + 3] = 255;
  }
  octx.putImageData(id, PAD, PAD);
  return out;
}

// ===== オーダー表の文字列 → 選手リスト =====
// 一般的なメンバー表の並び（打順・守備・氏名・背番号）を想定。崩れていても拾えるものは拾う
function parseOrderText(text) {
  const KANJI_POS = { '投': 1, '捕': 2, '一': 3, '二': 4, '三': 5, '遊': 6, '左': 7, '中': 8, '右': 9, '指': 10 };
  const JP = '぀-ヿ㐀-鿿豈-﫿々〆ー';
  const norm = (s) => s
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[①-⑨]/g, c => String(c.charCodeAt(0) - 0x245F))
    .replace(/(\d)[OoＯ〇]/g, '$10')
    .replace(/[（(][぀-ゟ゠-ヿ\s・ー]+[)）]/g, ' ') // 読みがな（さいとう りょうへい）
    .replace(/背番号|背\s*No\.?|No\.|＃|#/gi, ' ')
    .replace(/[|｜¦!！\[\]［］「」『』_＿—―─━]/g, ' ');
  const POS_MARK = /(\d{1,2})\s*[（(]\s*([投捕一二三遊左中右指])\s*[)）]/; // 「6（遊）」のような守備の書き方
  const players = Array.from({ length: 10 }, () => ({ position: 0, name: '', number: '' }));
  const teamCandidates = [];
  const rowBench = [];
  let nextSlot = 0;
  let benchMode = false;
  const filled = () => players.filter(p => p.name).length;

  for (const raw of text.split('\n')) {
    let line = norm(raw).trim();
    // 先発メンバーの後の空行より下は控え選手
    if (!line) { if (filled() >= 9) benchMode = true; continue; }
    // 「控え」の見出しより下は控え選手。ただし表の上の方（見出し欄など）にある「控え」では止めない
    if (/控え|補欠|ベンチ入り/.test(line)) { if (players.filter(p => p.name).length >= 5) break; continue; }
    if (/打順|背番号|氏名|選手名|監督|コーチ|主将|代表者|スコアラー|メンバー表|マネージャー|大会|回戦|球場|試合|責任者|記入/.test(line)) continue;
    if (/\d+\s*月\s*\d+\s*日|\d{4}\s*年/.test(line)) continue;

    const tokens = line.match(new RegExp(`\\d+|[${JP}]+`, 'g')) || [];
    if (!tokens.length) continue;

    // 数字を含まない行は選手ではない（チーム名の候補）。同じ表が横に並んで写っていても1つにする
    if (!/\d/.test(line)) {
      const uniq = [...new Set(tokens)];
      const m = line.match(/チーム名?\s*[:：]?\s*(\S+)/);
      const cand = m ? m[1] : (uniq.length < tokens.length ? uniq[0] : tokens.join(''));
      if (cand.length >= 2 && !/^(先攻|後攻|ホーム|ビジター)$/.test(cand)) teamCandidates.push(cand);
      continue;
    }

    let order = null;
    let position = /D\s*H|ＤＨ/i.test(line) ? 10 : 0;
    const pm = line.match(POS_MARK);
    if (pm) {
      position = KANJI_POS[pm[2]];
      line = line.replace(POS_MARK, ' ');
      tokens.splice(0, tokens.length, ...(line.match(new RegExp(`\\d+|[${JP}]+`, 'g')) || []));
    }
    let number = '';
    const nameParts = [];
    for (let idx = 0; idx < tokens.length; idx++) {
      let t = tokens[idx];
      // 「中おおみなみ」のように守備の漢字とかなの名前がくっついて読まれたときは分ける
      if (!position && !nameParts.length && t.length >= 3 && KANJI_POS[t[0]] && /[぀-ヿ]/.test(t[1])) {
        position = KANJI_POS[t[0]];
        t = t.slice(1);
      }
      if (/^\d+$/.test(t)) {
        if (number) break; // 背番号まで読んだら、その行の残り（横に並んだ別の表など）は使わない
        const v = +t;
        if (idx === 0 && v >= 1 && v <= 10) order = v;
        else if (!nameParts.length && !position && v >= 1 && v <= 9) position = v;
        else if (nameParts.length) number = t;
      } else if (t.length === 1 && KANJI_POS[t] && !position && !nameParts.length && (tokens[idx + 1] || '').length >= 2) {
        position = KANJI_POS[t]; // 「8 中 大南康三郎」のように守備を漢字で書いた表
      } else {
        nameParts.push(t);
      }
    }
    // 1文字ずつ空白が入った読み取り（大 南 康 三 郎）は詰める
    const avg = nameParts.length ? nameParts.join('').length / nameParts.length : 0;
    const name = (avg < 1.6 ? nameParts.join('') : nameParts.join(' ')).slice(0, 20);
    if (!name || name.replace(/\s/g, '').length < 2) continue;

    // 控え：空行の後、または先発9人がそろった後の「打順も守備もない」行
    if (benchMode || (filled() >= 9 && !order && !position)) {
      rowBench.push({ name, number: number.slice(0, 3) });
      continue;
    }
    const slot = order ? order - 1 : nextSlot;
    if (slot > 9 || players[slot].name) continue;
    players[slot] = { position, name, number: number.slice(0, 3) };
    nextSlot = slot + 1;
  }
  const TEAM_RE = /少年|クラブ|ジュニア|ファイターズ|ズ$|団|野球|チーム|スポーツ|学童/;
  const teamName = teamCandidates.find(t => TEAM_RE.test(t)) || teamCandidates[0] || '';
  const rowFound = players.filter(p => p.name).length;
  const noSpace = (n) => n.replace(/\s/g, '');
  const rowNames = new Set(players.map(p => noSpace(p.name)).filter(Boolean));
  const extra = parseBench(text, norm, JP).filter(b => !rowBench.some(r => noSpace(r.name) === noSpace(b.name)));
  let bench = [...rowBench, ...extra].filter(b => !rowNames.has(noSpace(b.name))).slice(0, 15);
  if (rowFound >= 5) return { teamName, players, bench };

  // ---- 列ごとに読まれた場合（Googleレンズ等でよくある：打順の列 → 名前の列 → 背番号の列 の順に並ぶ） ----
  const colTeam = teamCandidates.find(t => TEAM_RE.test(t)) || '';
  const names = [];
  const nums = [];
  const kanjiPos = [];
  let dhSeen = false;
  for (const raw of text.split('\n')) {
    const line = norm(raw).trim();
    if (!line) continue;
    if (/控え|補欠|ベンチ入り/.test(line)) { if (names.length >= 5) break; continue; } // ここから下は控え選手
    if (/監督|コーチ|スコアラー|マネージャー|責任者|代表者/.test(line)) continue;
    if (/打順|背番号|氏名|選手名|メンバー表|大会|回戦|球場|試合|記入|守備/.test(line)) continue;
    if (/\d+\s*月\s*\d+\s*日|\d{4}\s*年/.test(line)) continue;
    if (/D\s*H|ＤＨ/i.test(line)) dhSeen = true;
    const lineNames = [];
    for (const t of line.match(new RegExp(`\\d+|[${JP}]+`, 'g')) || []) {
      if (/^\d+$/.test(t)) nums.push(+t);
      else if (t.length === 1 && KANJI_POS[t]) kanjiPos.push(KANJI_POS[t]);
      else if (!TEAM_RE.test(t) && t !== colTeam) lineNames.push(t);
    }
    // 「大南 康三郎」のように1行に姓と名があれば1人分。長い行は名前が横に並んでいるとみなす
    const joined = lineNames.join('');
    if (lineNames.length && lineNames.length <= 3 && joined.length >= 2 && joined.length <= 10) {
      const avg = joined.length / lineNames.length;
      names.push(avg < 1.6 ? joined : lineNames.join(' '));
    } else {
      lineNames.filter(t => t.length >= 2 && t.length <= 10).forEach(t => names.push(t));
    }
  }
  if (names.length <= rowFound) return { teamName, players, bench };

  // 打順の並び（1,2,3,…）を探して取り除く
  // 10人目はDHの表示があるときか、名前が11以上（チーム名を含む）のときだけ
  const teamExtra = colTeam ? 0 : 1;
  let n = Math.min(names.length, 9);
  if (names.length >= 10 + teamExtra && (dhSeen || names.length >= 11)) n = 10;
  let rest = nums;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] !== 1) continue;
    let k = 0;
    while (nums[i + k] === k + 1 && k < n) k++;
    if (k >= 5) {
      rest = [...nums.slice(0, i), ...nums.slice(i + k)];
      break;
    }
  }
  // チーム名らしい言葉がなく、名前が1つ多いときは、先頭をチーム名とみなす
  let team = colTeam;
  if (!team && names.length > n && names.length <= n + 2) team = names.shift();

  // 残りの数字：守備位置（1〜9の重ならない並び）と背番号
  let positions = kanjiPos.length >= n ? kanjiPos.slice(0, n) : [];
  let numbers = [];
  const looksLikePositions = (arr) => arr.length === n && arr.every(v => v >= 1 && v <= 10) && new Set(arr).size === arr.length;
  if (!positions.length && looksLikePositions(rest.slice(0, n))) {
    positions = rest.slice(0, n);
    numbers = rest.slice(n, n * 2);
  } else {
    numbers = rest.slice(0, n);
  }
  const out = Array.from({ length: 10 }, (_, i) => i < n
    ? { position: positions[i] || 0, name: names[i] || '', number: numbers[i] !== undefined ? String(numbers[i]).slice(0, 3) : '' }
    : { position: 0, name: '', number: '' });
  const outNames = new Set(out.map(p => noSpace(p.name)).filter(Boolean));
  bench = bench.filter(b => !outNames.has(noSpace(b.name)));
  return { teamName: team, players: out, bench };
}

// 「控え」より下の行から、控え選手（名前と背番号）を取り出す
function parseBench(text, norm, JP) {
  const lines = text.split('\n').map(l => norm(l).trim());
  let start = -1;
  lines.forEach((l, i) => { if (/控え|補欠|ベンチ入り/.test(l)) start = i; }); // いちばん下の「控え」の見出しから
  if (start < 0) return [];
  const entries = [];
  const looseNums = [];
  const join = (parts) => (parts.join('').length / parts.length < 1.6 ? parts.join('') : parts.join(' '));
  const re = new RegExp(`\\d+|[${JP}]+`, 'g');
  for (const line of lines.slice(start)) {
    if (/監督|コーチ|スコアラー|マネージャー|責任者|代表者/.test(line)) break;
    const cleaned = line.replace(/控え|補欠|ベンチ入り|選手|氏名|名前|背番号/g, ' ');
    let parts = [];
    for (const t of cleaned.match(re) || []) {
      if (/^\d+$/.test(t)) {
        if (parts.length) { entries.push({ name: join(parts), number: t.slice(0, 3) }); parts = []; }
        else looseNums.push(t.slice(0, 3));
      } else {
        parts.push(t);
      }
    }
    if (parts.length) entries.push({ name: join(parts), number: '' });
  }
  // 名前の列と背番号の列が別々に読まれたときは、順番に組み合わせる
  for (const en of entries) if (!en.number && looseNums.length) en.number = looseNums.shift();
  return entries.filter(en => { const n = en.name.replace(/\s/g, ''); return n.length >= 2 && n.length <= 10; }).slice(0, 15);
}

// どうしても表の形がわからないとき：名前らしい行を上から順に並べる
function simpleNameList(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[（(][぀-ゟ゠-ヿ\s・ー]+[)）]/g, ' ').replace(/背番号/g, ' ').trim();
    if (/打順|氏名|選手|守備|監督|コーチ|控え|補欠|大会|回戦|球場|試合|メンバー|チーム|少年|クラブ|野球/.test(line)) continue;
    const jp = (line.match(/[぀-ヿ㐀-鿿豈-﫿々〆ー]+/g) || []).join(' ');
    const num = (line.match(/\d+/g) || []).pop() || '';
    if (jp.replace(/\s/g, '').length >= 2 && jp.length <= 12) out.push({ position: 0, name: jp, number: num.slice(0, 3) });
    if (out.length >= 10) break;
  }
  while (out.length < 10) out.push({ position: 0, name: '', number: '' });
  return out;
}

const app = new App();
