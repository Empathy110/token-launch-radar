// Token Launch Radar — the dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts as data.js) and renders the ranked board, a calibration table, a TVL-vs-implied
// scatter, filters, a per-protocol detail view with the model's arithmetic and the farm
// plan, and the live-token comparables. No network: every byte it shows is in data.js.
// Views can be deep-linked for screenshots: ?segment=watchlist|early|live, ?cat=<name>,
// ?q=<text>, ?sort=tvl|growth|age|multiple, ?detail=<slug>.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '',
    category: params.get('cat') || 'all',
    chain: params.get('chain') || 'all',
    segment: params.get('segment') || 'all',
    sort: params.get('sort') || 'implied',
    selected: params.get('detail') || null,
  };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + ' yrs';
    return d + ' days';
  }
  function fmtMult(n) { return '×' + Number(n).toFixed(2); }

  var rows = DATA.rows;
  var maxImplied = rows.length ? rows[0].implied_value_usd : 1;
  var categories = [];
  var chainSet = {};
  rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
    r.chains.forEach(function (c) { chainSet[c] = true; });
  });
  categories.sort();
  var chains = Object.keys(chainSet).sort();

  function filtered() {
    var out = rows.filter(function (r) {
      if (state.segment === 'watchlist' && !r.on_watchlist) return false;
      if (state.segment === 'early' && r.on_watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      }
      return true;
    });
    var by = {
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
      multiple: function (a, b) { return b.base_multiple - a.base_multiple; },
    };
    return out.sort(by[state.sort] || by.implied);
  }

  function scatter() {
    var W = 1120, H = 300, padL = 64, padB = 30, padT = 10, padR = 12;
    var xs = rows.map(function (r) { return Math.log10(Math.max(1, r.tvl_usd)); });
    var ys = rows.map(function (r) { return Math.log10(Math.max(1, r.implied_value_usd)); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    function X(v) { return padL + ((v - x0) / (x1 - x0)) * (W - padL - padR); }
    function Y(v) { return H - padB - ((v - y0) / (y1 - y0)) * (H - padB - padT); }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Scatter: TVL against implied value">';
    [1e6, 1e7, 1e8, 1e9, 1e10].forEach(function (v) {
      if (Math.log10(v) < x0 || Math.log10(v) > x1) return;
      s += '<line class="axis" x1="' + X(Math.log10(v)) + '" y1="' + padT + '" x2="' + X(Math.log10(v)) + '" y2="' + (H - padB) + '"/>' +
        '<text x="' + X(Math.log10(v)) + '" y="' + (H - 10) + '" text-anchor="middle">' + fmtUsd(v) + ' TVL</text>';
    });
    [1e6, 1e7, 1e8, 1e9].forEach(function (v) {
      if (Math.log10(v) < y0 || Math.log10(v) > y1) return;
      s += '<line class="axis" x1="' + padL + '" y1="' + Y(Math.log10(v)) + '" x2="' + (W - padR) + '" y2="' + Y(Math.log10(v)) + '"/>' +
        '<text x="6" y="' + (Y(Math.log10(v)) + 4) + '">' + fmtUsd(v) + '</text>';
    });
    rows.forEach(function (r) {
      s += '<circle class="dot" cx="' + X(Math.log10(Math.max(1, r.tvl_usd))).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(1, r.implied_value_usd))).toFixed(1) +
        '" r="3.4" fill="' + (r.on_watchlist ? '#f5b942' : '#2dd4bf') + '"><title>' + esc(r.name) + ' — TVL ' + fmtUsd(r.tvl_usd) + ', implied ' + fmtUsd(r.implied_value_usd) + '</title></circle>';
    });
    return s + '</svg>';
  }

  function waterfall(r) {
    var base = r.tvl_usd * r.base_multiple;
    var grown = base * r.growth_multiplier;
    var implied = r.implied_value_usd;
    var top = Math.max(r.tvl_usd, implied, 1);
    function bar(v) { return Math.max(2, (Math.log10(Math.max(1, v)) / Math.log10(top)) * 100); }
    function row(lab, val, disp, total) {
      return '<div class="wf-row' + (total ? ' total' : '') + '"><span class="lab">' + lab + '</span>' +
        '<span class="wf-bar"><i style="width:' + bar(val).toFixed(1) + '%"></i></span><span class="val">' + disp + '</span></div>';
    }
    return '<div class="waterfall">' +
      row('TVL (snapshot)', r.tvl_usd, fmtUsd(r.tvl_usd), false) +
      row('× category multiple ' + fmtMult(r.base_multiple), base, fmtUsd(Math.round(base)), false) +
      row('× growth (7d ' + fmtPct(r.change_7d) + ')', grown, fmtUsd(Math.round(grown)), false) +
      row('× maturity (' + fmtAge(r.age_days) + ')', implied, fmtUsd(implied), true) +
      '</div>';
  }

  function detailHtml(r) {
    var steps = r.farm_steps.map(function (s, i) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<section class="detail" id="detail"><button class="closebtn" id="close-detail">Close ✕</button>' +
      '<h2>' + esc(r.name) + ' <span class="badge ' + (r.on_watchlist ? 'watch' : 'early') + '">' + (r.on_watchlist ? 'Watchlist' : 'Early radar') + '</span></h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorized') + ' · ' + esc(r.chains.join(', ') || 'chain n/a') +
      ' · tracked by DefiLlama since ' + esc(r.listed_at || 'unknown') + ' · pre-token: no token recorded in the snapshot</p>' +
      '<div class="big">' + fmtUsd(r.implied_value_usd) + ' <span style="font-size:14px;color:var(--dim)">implied launch value</span></div>' +
      waterfall(r) +
      '<div class="facts">' +
      '<div class="fact"><div class="k">TVL</div><div class="v">' + fmtUsd(r.tvl_usd) + '</div></div>' +
      '<div class="fact"><div class="k">7d TVL change</div><div class="v">' + fmtPct(r.change_7d) + '</div></div>' +
      '<div class="fact"><div class="k">Category multiple</div><div class="v">' + fmtMult(r.base_multiple) + '</div></div>' +
      '<div class="fact"><div class="k">Age</div><div class="v">' + fmtAge(r.age_days) + '</div></div>' +
      '<div class="fact"><div class="k">Chains</div><div class="v">' + r.chains.length + '</div></div>' +
      '<div class="fact"><div class="k">Implied / TVL</div><div class="v">' + (r.implied_value_usd / r.tvl_usd).toFixed(2) + '×</div></div>' +
      '</div>' +
      '<h3 style="margin:14px 0 4px">Farm plan — if ' + esc(r.name) + ' launches a token</h3>' +
      '<ol class="farm">' + steps + '</ol></section>';
  }

  function boardTable(list) {
    if (!list.length) return '<p class="empty">No protocols match this filter. Loosen the search, category or chain.</p>';
    var s = '<div class="scroll-x"><table class="board"><thead><tr>' +
      '<th>#</th><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">7d</th>' +
      '<th class="num">Age</th><th class="num">Multiple</th><th class="num">Implied value</th><th>Signal</th></tr></thead><tbody>';
    list.forEach(function (r) {
      var pct = Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100));
      var cls = (r.rank <= 3 ? 'top3' : '') + (state.selected === r.slug ? ' sel' : '');
      s += '<tr data-slug="' + esc(r.slug) + '"' + (cls ? ' class="' + cls + '"' : '') + '>' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span> <span class="badge ' + (r.on_watchlist ? 'watch' : 'early') + '">' + (r.on_watchlist ? 'Watchlist' : 'Early') + '</span><br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '')) + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num">' + fmtMult(r.base_multiple) + '</td>' +
        '<td class="num implied">' + fmtUsd(r.implied_value_usd) + '</td>' +
        '<td><span class="sig"><i style="width:' + pct + '%"></i></span></td></tr>';
    });
    return s + '</tbody></table></div>';
  }

  function liveTable() {
    var s = '<div class="scroll-x"><table class="board"><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="num">Market cap (actual)</th><th class="num">TVL</th><th class="num">Mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>';
    DATA.live.forEach(function (r) {
      s += '<tr><td><span class="pname">' + esc(r.name) + '</span><br><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="chains">' + esc(r.chains.slice(0, 2).join(', ')) + '</td>' +
        '<td class="num implied">' + fmtUsd(r.mcap_usd) + '</td><td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + (r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : 'n/a') + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td></tr>';
    });
    return s + '</tbody></table></div>';
  }

  function calibrationTable() {
    var list = DATA.category_multiples.slice(0, 14);
    var s = '<div class="scroll-x"><table class="mini"><thead><tr><th>Category</th><th class="num">Live comps</th><th class="num">Median mcap / TVL</th><th>Basis</th></tr></thead><tbody>';
    list.forEach(function (c) {
      s += '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.live_count + '</td><td class="num">' + fmtMult(c.multiple) + '</td>' +
        '<td>' + (c.calibrated ? 'category median' : 'global median (too few comps)') + '</td></tr>';
    });
    return s + '</tbody></table></div>';
  }

  function render() {
    var list = state.segment === 'live' ? [] : filtered();
    var html = '';
    html += '<header class="hero"><div class="kicker">Token Launch Radar · model ' + esc(DATA.model_version) + '</div>' +
      '<h1>Which tokenless protocols are worth the most at launch?</h1>' +
      '<p class="lede">Every protocol in the DefiLlama snapshot of <b>' + esc(DATA.as_of) + '</b> was checked for a token. ' +
      '<b>' + DATA.board_size + ' still have none</b> and are ranked here by implied launch value — what the market pays for a ' +
      'dollar of TVL in their category, adjusted for momentum and maturity. Each row carries a farm plan for the airdrop that ' +
      'may come with a launch. Click any row for the full detail.</p>' +
      '<div class="stats">' +
      '<div class="stat"><div class="v">' + DATA.scanned_size + '</div><div class="k">Protocols scanned</div></div>' +
      '<div class="stat"><div class="v">' + DATA.watchlist_size + '</div><div class="k">Watchlist (≥ ' + fmtUsd(DATA.floor_usd) + ' TVL)</div></div>' +
      '<div class="stat"><div class="v">' + DATA.board_size + '</div><div class="k">Pre-token ranked</div></div>' +
      '<div class="stat"><div class="v">' + DATA.early_size + '</div><div class="k">Early radar rows</div></div>' +
      '<div class="stat"><div class="v">' + fmtUsd(DATA.total_implied_usd) + '</div><div class="k">Total implied value</div></div>' +
      '<div class="stat"><div class="v">' + DATA.live_size + '</div><div class="k">Live comps shown</div></div>' +
      '</div></header>';

    // A selected protocol's detail sits directly under the hero, where a reader (and a
    // screenshot) sees it first; the board below keeps the row highlighted.
    if (state.selected && state.segment !== 'live') {
      var sel0 = rows.filter(function (r) { return r.slug === state.selected; })[0];
      if (sel0) html += detailHtml(sel0);
    }

    html += '<section class="panel"><h2>How the ranking works <span class="tag">no name is special-cased; every figure recomputes from the snapshot</span></h2>' +
      '<div class="formula">implied value = TVL × category multiple × growth multiplier × maturity multiplier</div>' +
      '<p><b>Category multiple</b> — the median market-cap/TVL of live-token protocols in the same category, read off this ' +
      'snapshot (clamped to ×' + DATA.model.multiple_floor + '–×' + DATA.model.multiple_cap + '; categories with under ' + DATA.model.min_comps +
      ' comps use the global median). <b>Growth</b> — 1 + clamp(7-day TVL change, −60%, +120%) × ' + DATA.model.growth_weight +
      '. <b>Maturity</b> — 0.60 plus up to +0.40 for three years of tracked history; unknown listing dates score a neutral year.</p>' +
      calibrationTable() + '</section>';

    html += '<section class="panel"><h2>The radar picture <span class="tag">each dot is a ranked protocol — gold: watchlist, teal: early radar</span></h2>' +
      '<div class="scatter-wrap">' + scatter() + '</div></section>';

    html += '<section class="panel"><div class="controls">' +
      '<div><label for="f-q">Search</label><input id="f-q" type="search" placeholder="Name or slug…" value="' + esc(state.q) + '"></div>' +
      '<div><label for="f-cat">Category</label><select id="f-cat"><option value="all">All categories</option>' +
      categories.map(function (c) { return '<option' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="f-chain">Chain</label><select id="f-chain"><option value="all">All chains</option>' +
      chains.map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="f-sort">Sort by</label><select id="f-sort">' +
      [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['multiple', 'Category multiple']].map(function (o) {
        return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<div><label>View</label><div class="segments">' +
      [['all', 'All ranked'], ['watchlist', 'Watchlist'], ['early', 'Early radar'], ['live', 'Live comps']].map(function (o) {
        return '<button data-seg="' + o[0] + '" aria-pressed="' + (state.segment === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div></div></div>' +
      '<p class="count-line">' + (state.segment === 'live'
        ? DATA.live.length + ' live-token protocols — the comparables the multiples are calibrated from. They already trade, so they are never ranked.'
        : 'Showing ' + list.length + ' of ' + DATA.board_size + ' ranked protocols.') + '</p>' +
      (state.segment === 'live' ? liveTable() : boardTable(list)) + '</section>';

    html += '<footer><p><b>Method and limits.</b> Data: ' + esc(DATA.source) + '. The watchlist floor is ' + fmtUsd(DATA.floor_usd) +
      ' of TVL; the early radar extends the same ranking to every other pre-token protocol in the snapshot. Implied value is an ' +
      'estimate from comparables, not a price prediction: a launch may never happen, and a real launch value depends on supply, ' +
      'float and market conditions the snapshot does not carry. Farm plans are generated from each protocol\u2019s category, chain, ' +
      'size, age and trend; they are checklists, not financial advice. This page renders entirely from data.js — no network.</p></footer>';

    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    wire();
    if (state.selected) {
      var d = document.getElementById('detail');
      if (d) d.scrollIntoView();
    }
  }

  function wire() {
    var q = document.getElementById('f-q');
    if (q) q.addEventListener('input', function () { state.q = q.value; refreshTable(); });
    var cat = document.getElementById('f-cat');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; refreshTable(); });
    var ch = document.getElementById('f-chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; refreshTable(); });
    var so = document.getElementById('f-sort');
    if (so) so.addEventListener('change', function () { state.sort = so.value; refreshTable(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-seg]'), function (b) {
      b.addEventListener('click', function () { state.segment = b.getAttribute('data-seg'); render(); });
    });
    var close = document.getElementById('close-detail');
    if (close) close.addEventListener('click', function () { state.selected = null; render(); });
  }

  // Re-render only the board panel on filter edits, keeping the detail view and scroll.
  function refreshTable() { render(); }

  app.addEventListener('click', function (ev) {
    var tr = ev.target.closest ? ev.target.closest('tr[data-slug]') : null;
    if (tr) { state.selected = tr.getAttribute('data-slug'); render(); }
  });

  render();
})();
