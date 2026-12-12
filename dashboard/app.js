// Token Launch Radar dashboard: renders window.RADAR (data.js, written
// by main.ts from the same board as board.json). No network, no libs.
(function () {
  var data = window.RADAR || { rows: [], meta: {} };
  var rows = data.rows;
  var meta = data.meta;
  var selected = null;

  function money(x) {
    if (x >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
    if (x >= 1e6) return '$' + (x / 1e6).toFixed(1) + 'M';
    if (x >= 1e3) return '$' + (x / 1e3).toFixed(1) + 'K';
    return '$' + x;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(id) { return document.getElementById(id); }

  // Header stats: coverage first, because coverage is the point.
  el('stats').innerHTML = [
    [meta.protocols_scanned, 'protocols scanned in the snapshot'],
    [meta.board_size, 'ranked on this board'],
    [meta.early_finds, 'early finds below the $50M watchlist floor'],
    [meta.comp_count, 'tokenized comps pricing the multiples'],
  ].map(function (s) {
    return '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>';
  }).join('');

  var cats = [];
  rows.forEach(function (r) { if (cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  el('cat').innerHTML = '<option value="">All categories</option>' +
    cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');

  function filtered() {
    var q = el('q').value.trim().toLowerCase();
    var cat = el('cat').value;
    var tier = el('tier').value;
    var view = el('view').value;
    var out = rows.filter(function (r) {
      if (cat && r.category !== cat) return false;
      if (tier && r.tier !== tier) return false;
      if (view === 'watchlist' && !r.watchlist) return false;
      if (view === 'early' && !r.early) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + r.category + ' ' +
          r.chains.join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var sort = el('sort').value;
    if (sort === 'tvl') out.sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    if (sort === 'momentum') {
      out.sort(function (a, b) { return (b.change_7d || -999) - (a.change_7d || -999); });
    }
    if (sort === 'confidence') {
      out.sort(function (a, b) { return b.confidence - a.confidence; });
    }
    return out;
  }

  function render() {
    var list = filtered();
    var max = rows.length ? rows[0].implied_value_usd : 1;
    el('count').textContent = list.length + ' protocols';
    el('rows').innerHTML = list.slice(0, 120).map(function (r) {
      var ch = r.change_7d === null
        ? '<span class="slug">n/a</span>'
        : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' +
          (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%</span>';
      var flag = r.watchlist
        ? '<span class="chip watch">watchlist</span>'
        : '<span class="chip early">early find</span>';
      return '<tr data-slug="' + esc(r.slug) + '"' +
        (selected === r.slug ? ' class="selected"' : '') + '>' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' + flag +
        '<span class="slug">' + esc(r.chains.slice(0, 3).join(' · ')) +
        (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</span></td>' +
        '<td>' + esc(r.category) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + ch + '</td>' +
        '<td class="num">' + r.multiple.toFixed(2) + 'x</td>' +
        '<td class="num"><span class="value">' + money(r.implied_value_usd) +
        '</span><span class="bar"><i style="width:' +
        Math.max(2, Math.round(100 * r.implied_value_usd / max)) + '%"></i></span></td>' +
        '<td><span class="tier ' + r.tier + '">' + r.tier + '</span></td>' +
        '<td class="num">' + r.confidence + '</td></tr>';
    }).join('');
    el('foot').textContent =
      'Showing ' + Math.min(120, list.length) + ' of ' + list.length +
      ' filtered protocols. Snapshot as of ' + meta.as_of +
      '; global median multiple ' + meta.global_median_multiple +
      'x market cap per TVL dollar.';
    Array.prototype.forEach.call(
      document.querySelectorAll('#rows tr'),
      function (tr) {
        tr.addEventListener('click', function () { select(tr.dataset.slug); });
      },
    );
  }

  function select(slug) {
    selected = slug;
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    var b = r.breakdown;
    el('detail').innerHTML =
      '<p class="kicker">RANK #' + r.rank + ' · TIER ' + r.tier +
      (r.early ? ' · EARLY FIND' : ' · WATCHLIST') + '</p>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="meta">' + esc(r.category) + ' · ' +
      esc(r.chains.join(', ')) + '</p>' +
      '<div class="big">' + money(r.implied_value_usd) + '</div>' +
      '<p class="meta">implied launch value at today\'s record</p>' +
      '<dl class="kv">' +
      '<dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd>' +
      '<dt>7-day TVL change</dt><dd>' +
      (r.change_7d === null ? 'not reported' : r.change_7d.toFixed(1) + '%') + '</dd>' +
      '<dt>Category multiple</dt><dd>' + r.multiple.toFixed(3) + 'x (' +
      r.comps + ' comps)</dd>' +
      '<dt>Base (TVL x multiple)</dt><dd>' + money(b.base_usd) + '</dd>' +
      '<dt>Momentum</dt><dd>x' + b.momentum.toFixed(3) + '</dd>' +
      '<dt>Breadth</dt><dd>x' + b.breadth.toFixed(3) + '</dd>' +
      '<dt>Age</dt><dd>x' + b.age.toFixed(2) + '</dd>' +
      '<dt>Size discount</dt><dd>x' + b.size_discount.toFixed(3) + '</dd>' +
      '<dt>Listed since</dt><dd>' + (r.listed_at || 'unknown') + '</dd>' +
      '</dl>' +
      '<h3>Confidence ' + r.confidence + '/100</h3>' +
      '<div class="conf"><i style="width:' + r.confidence + '%"></i></div>' +
      '<h3>How to farm it</h3><ol>' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>' +
      '<p class="meta">Records no token in the snapshot; that is not proof ' +
      'it has none, and no launch is promised.</p>';
    render();
  }

  ['q', 'cat', 'tier', 'view', 'sort'].forEach(function (id) {
    el(id).addEventListener('input', render);
    el(id).addEventListener('change', render);
  });

  render();
  if (rows.length) select(rows[0].slug);
})();
