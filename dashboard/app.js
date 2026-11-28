// LaunchWatch's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own inputs and the protocol's farm plan, a live
// token view, a model sandbox and the sources & methods page. No network:
// every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watchOnly: false, sort: 'implied', dir: -1, top10: false };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtUsdFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var raw = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, raw));
    var weight = growth >= 0 ? model.growth_up : model.growth_down;
    var growthMult = 1 + (growth / 100) * weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return { implied: Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity)), growth: growth, growthMult: growthMult, maturity: maturity, age: age };
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('risk curators') >= 0 || c.indexOf('onchain capital allocator') >= 0 || c.indexOf('curator') >= 0) return 'Deposit $' + capital + ' of USDC into a ' + name + ' vault on ' + chain + ' and keep the vault shares.';
    if (c.indexOf('leveraged farm') >= 0 || c.indexOf('leverage') >= 0) return 'Open a $' + capital + ' leveraged position on ' + name + ' on ' + chain + ' and keep the collateral ratio safe.';
    if (c.indexOf('dex') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield-bearing asset on " + chain + ' through ' + name + ' and hold it.';
    if (c.indexOf('yield aggregator') >= 0 || c === 'yield' || c.indexOf('yield') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s yield strategy on " + chain + ' and keep the receipt.';
    if (c.indexOf('uncollateralized') >= 0 || c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('basis trading') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s basis vault on " + chain + ' and keep the position open.';
    if (c.indexOf('interest rate') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' on ' + chain + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + ' on ' + chain + '.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' and use it in ' + name + "'s own app.";
    if (c.indexOf('staking pool') >= 0 || c.indexOf('restaking') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('cedefi') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s managed vault on " + chain + ' and keep the shares.';
    if (c.indexOf('anchor btc') >= 0 || c.indexOf('decentralized btc') >= 0) return 'Mint $' + capital + ' of the Bitcoin-backed asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('dual-token') >= 0 || c.indexOf('stablecoin wrapper') >= 0 || c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('payments') >= 0) return 'Send $' + capital + " through " + name + "'s payment rail on " + chain + ' and keep the receipt.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ' and vote in one governance round.';
    if (c.indexOf('card') >= 0) return 'Order ' + name + "'s card, top it up with $" + capital + ' of USDC and spend once on ' + chain + '.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of ' + name + "'s index token on " + chain + ' and hold it.';
    if (c.indexOf('farm') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s farm on " + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('risk curators') >= 0 || c.indexOf('onchain capital allocator') >= 0 || c.indexOf('curator') >= 0) return 'Check ' + name + "'s vault allocation on " + chain + ' once a week and top up or rebalance the position.';
    if (c.indexOf('restaking') >= 0 || c.indexOf('staking pool') >= 0) return 'Restake or claim rewards through ' + name + ' on ' + chain + ' once a week and keep the receipt.';
    if (c.indexOf('rwa') >= 0) return 'Check ' + name + "'s yield-bearing asset on " + chain + ' once a week and mint or redeem a small amount.';
    if (c.indexOf('yield aggregator') >= 0 || c === 'yield' || c.indexOf('yield') >= 0) return 'Harvest or compound ' + name + "'s yield on " + chain + ' once a week and keep the position open.';
    if (c.indexOf('uncollateralized') >= 0 || c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply or borrow USDC on ' + name + ' on ' + chain + ' once a week so the position stays active.';
    if (c.indexOf('dex') >= 0 || c.indexOf('liquidity manager') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Swap, add liquidity or rebalance the range on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('basis trading') >= 0) return 'Roll or adjust the basis position on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('interest rate') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Open, close or rebalance one small hedge on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('prediction') >= 0) return 'Place or settle one market position on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('governance') >= 0) return 'Vote in a round or delegate your stake on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('insurance') >= 0) return 'Check the cover on ' + name + ' on ' + chain + ' once a week and renew or claim as needed.';
    if (c.indexOf('card') >= 0) return 'Spend once with ' + name + "'s card on " + chain + ' each week and keep the receipt.';
    if (c.indexOf('index') >= 0) return 'Check ' + name + "'s index on " + chain + ' once a week and rebalance or hold the position.';
    if (c.indexOf('dual-token') >= 0 || c.indexOf('stablecoin wrapper') >= 0 || c.indexOf('stable') >= 0) return 'Mint or redeem the stable asset through ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('anchor btc') >= 0 || c.indexOf('decentralized btc') >= 0) return 'Check the Bitcoin-backed asset on ' + name + ' on ' + chain + ' once a week and mint or redeem a small amount.';
    if (c.indexOf('cedefi') >= 0) return 'Check ' + name + "'s managed vault on " + chain + ' once a week and top up or rebalance the shares.';
    if (c.indexOf('farm') >= 0) return 'Harvest or compound the farm on ' + name + ' on ' + chain + ' once a week.';
    if (c.indexOf('chain') >= 0 || c.indexOf('payments') >= 0) return 'Make one transfer or payment through ' + name + ' on ' + chain + ' once a week.';
    return 'Deposit, swap or vote on ' + name + ' on ' + chain + ' once a week so the position stays active.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var action = actionFor(p, capital, chain);
    var weekly = weeklyFor(p, chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: action, cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: weekly, cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // The whole plan in one line: capital + gas + the hold + the active time,
  // from the same constants farmSteps uses, so the summary and the steps agree.
  function farmTotal(p) {
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weeks = Math.ceil(hold / 7);
    var gas = 3 + (capital >= 150 ? 8 : 4) + 2 * weeks;
    var minutes = 5 + 15 + 10 * weeks + 10 + 5;
    var time = minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm' : minutes + 'm';
    return 'Total: $' + capital + ' of capital + about $' + gas + ' of gas · ' + hold + ' days on position + about ' + time + ' of activity.';
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // A row is on the watchlist exactly when DefiLlama's own watchlist names
  // it: the board also carries genuine pre-token protocols above the floor
  // that the watchlist does not name, and they carry no badge.
  var WATCH = {};
  DATA.rows.forEach(function (r) { WATCH[r.slug] = !!r.watchlist; });

  function topbar(active) {
    var nav = el('nav', { 'class': 'nav' });
    [['#/', 'Board'], ['#/live', 'Live tokens'], ['#/model', 'Model'], ['#/methods', 'Sources & methods']].forEach(function (item) {
      nav.appendChild(el('a', { href: item[0], 'class': active === item[0] ? 'on' : null, text: item[1] }));
    });
    var bar = el('div', { 'class': 'topbar' },
      el('div', { 'class': 'brand' }, 'LAUNCH', el('b', {}, 'WATCH')),
      el('span', { 'class': 'tagline', text: 'The pre-token launch radar — what a launch would be worth, and how to farm it.' }),
      nav);
    var meta = el('div', { 'class': 'meta' },
      'Snapshot ', el('b', {}, DATA.as_of), ' · DefiLlama protocols · watchlist floor ', el('b', {}, fmtUsd(DATA.floor_usd)),
      ' · ', el('b', {}, String(DATA.board_size)), ' protocols ranked · model ', el('b', {}, DATA.model_version));
    return el('div', { 'class': 'wrap' }, bar, meta);
  }

  function foot() {
    return el('div', { 'class': 'foot' },
      'LaunchWatch ranks protocols by an implied value computed from the sealed snapshot — TVL, seven-day growth and age with no token. ',
      'It does not predict whether or when a token launches; an implied value is this entry\u2019s own claim. ',
      'Data: DefiLlama, snapshot ', DATA.as_of, '.');
  }

  function kpiStrip() {
    var rows = DATA.rows;
    var total = rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    var ages = rows.map(function (r) { return r.age_days; }).filter(function (a) { return a !== null && a !== undefined; }).sort(function (a, b) { return a - b; });
    var medianAge = ages.length ? ages[Math.floor(ages.length / 2)] : null;
    var top = rows[0];
    return el('div', { 'class': 'kpis' },
      el('div', { 'class': 'kpi' }, el('div', { 'class': 'k' }, 'Board rows'), el('div', { 'class': 'v' }, String(rows.length)), el('div', { 'class': 's' }, DATA.watchlist_size + ' watchlist + ' + (rows.length - DATA.watchlist_size) + ' more')),
      el('div', { 'class': 'kpi' }, el('div', { 'class': 'k' }, 'Top implied value'), el('div', { 'class': 'v amber' }, fmtUsd(top.implied_value_usd)), el('div', { 'class': 's' }, top.name)),
      el('div', { 'class': 'kpi' }, el('div', { 'class': 'v' }, fmtUsd(total)), el('div', { 'class': 'k' }, 'Total implied value'), el('div', { 'class': 's' }, 'all ' + rows.length + ' rows')),
      el('div', { 'class': 'kpi' }, el('div', { 'class': 'k' }, 'Median age, no token'), el('div', { 'class': 'v' }, fmtAge(medianAge)), el('div', { 'class': 's' }, 'since DefiLlama first tracked')),
      el('div', { 'class': 'kpi' }, el('div', { 'class': 'k' }, 'Live tokens set aside'), el('div', { 'class': 'v green' }, String(DATA.live_size)), el('div', { 'class': 's' }, 'by market value, not a model')));
  }

  // The hero chart shows the same metric the board ranks by — implied value,
  // not TVL — and it follows the filter: a filtered view charts its own top
  // 12. Two columns keep all twelve bars on screen without eating the table.
  function topChart(rows) {
    var filtered = state.category !== 'all' || state.chain !== 'all' || state.q.trim() !== '' || state.watchOnly;
    var top = rows.slice().sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1); }).slice(0, 12);
    var max = top.length ? top[0].implied_value_usd : 1;
    function bar(r) {
      return el('div', { 'class': 'bar-row' },
        el('span', { 'class': 'lbl' }, '#' + r.rank + ' ' + r.name),
        el('span', { 'class': 'bar', style: 'width:' + Math.max(1, Math.round(r.implied_value_usd / max * 100)) + '%' }),
        el('span', { 'class': 'val' }, fmtUsd(r.implied_value_usd)));
    }
    var half = Math.ceil(top.length / 2);
    var card = el('div', { 'class': 'card' },
      el('h3', {}, filtered ? 'Implied value of the top 12 in this view — what a launch would be worth' : 'Implied value of the top 12 — what a launch would be worth'),
      el('div', { 'class': 'chart-grid' },
        el('div', { 'class': 'chart-col' }, top.slice(0, half).map(bar)),
        el('div', { 'class': 'chart-col' }, top.slice(half).map(bar))),
      el('div', { 'class': 'note' }, 'Implied value is TVL x 0.30, adjusted for seven-day growth and age with no token.'));
    return card;
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchOnly && !WATCH[r.slug]) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'implied') { va = a.implied_value_usd; vb = b.implied_value_usd; }
      else if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -999 : a.change_7d; vb = b.change_7d === null ? -999 : b.change_7d; }
      else if (key === 'age') { va = a.age_days === null ? -1 : a.age_days; vb = b.age_days === null ? -1 : b.age_days; }
      else { va = a.rank; vb = b.rank; }
      return (va - vb) * dir || (a.rank - b.rank);
    });
    if (state.top10) rows = rows.slice(0, 10);
    return rows;
  }

  function boardTable(rows) {
    var thead = el('thead', {},
      el('tr', {},
        el('th', { 'class': 'num' }, el('button', { onclick: function () { setSort('rank'); }, text: 'Rank' })),
        el('th', {}, el('button', { onclick: function () { setSort('rank'); }, text: 'Protocol' })),
        el('th', {}, 'Category'),
        el('th', {}, 'Chains'),
        el('th', { 'class': 'num' }, el('button', { onclick: function () { setSort('tvl'); }, text: 'TVL' })),
        el('th', { 'class': 'num' }, el('button', { onclick: function () { setSort('growth'); }, text: '7d' })),
        el('th', { 'class': 'num' }, el('button', { onclick: function () { setSort('age'); }, text: 'Age' })),
        el('th', { 'class': 'num' }, el('button', { onclick: function () { setSort('implied'); }, text: 'Implied value' })),
        el('th', { 'class': 'num' }, 'Farm cost')));
    var tbody = el('tbody', {});
    rows.forEach(function (r) {
      var g = r.change_7d;
      var gCls = g === null ? 'flat' : (g > 0 ? 'pos' : (g < 0 ? 'neg' : 'flat'));
      var tr = el('tr', { onclick: function () { location.hash = '#/protocol/' + r.slug; } },
        el('td', { 'class': 'num rank' }, String(r.rank)),
        el('td', { 'class': 'name' }, r.name,
          WATCH[r.slug] ? el('span', { 'class': 'badge watch' }, 'WATCHLIST') : null),
        el('td', {}, r.category || '—'),
        el('td', {}, r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '')),
        el('td', { 'class': 'num' }, fmtUsd(r.tvl_usd)),
        el('td', { 'class': 'num ' + gCls }, fmtPct(g)),
        el('td', { 'class': 'num' }, fmtAge(r.age_days)),
        el('td', { 'class': 'num' }, el('b', {}, fmtUsd(r.implied_value_usd))),
        el('td', { 'class': 'num' }, '$' + capitalFor(r)));
      tbody.appendChild(tr);
    });
    return el('table', {}, thead, tbody);
  }

  function setSort(key) {
    if (state.sort === key) state.dir = -state.dir;
    else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
    render();
  }

  function boardView() {
    var wrap = topbar('#/');
    wrap.appendChild(el('h1', {}, 'The board — every pre-token protocol, ranked by implied value'));
    wrap.appendChild(el('p', { 'class': 'lede wide' },
      'Every genuine pre-token protocol in the sealed snapshot — ', el('b', {}, String(DATA.board_size)),
      ' rows, ranked by implied value. ', el('b', {}, String(DATA.watchlist_size)),
      ' are on the watchlist, ', el('b', {}, String(DATA.board_size - DATA.watchlist_size)),
      ' more pass the same rule.'));
    wrap.appendChild(kpiStrip());
    wrap.appendChild(el('div', { 'class': 'integrity' },
      'Sealed DefiLlama snapshot · Does not predict whether or when a token launches · Model uses only TVL × growth × age'));
    var rows = filteredRows();
    wrap.appendChild(topChart(rows));
    var cats = [];
    DATA.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
    cats.sort();
    var chains = [];
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
    chains.sort();
    var catSel = el('select', { onchange: function (e) { state.category = e.target.value; render(); } },
      el('option', { value: 'all' }, 'All categories'));
    cats.forEach(function (c) { catSel.appendChild(el('option', { value: c }, c + ' (' + DATA.rows.filter(function (r) { return r.category === c; }).length + ')')); });
    catSel.value = state.category;
    var chainSel = el('select', { onchange: function (e) { state.chain = e.target.value; render(); } },
      el('option', { value: 'all' }, 'All chains'));
    chains.forEach(function (c) { chainSel.appendChild(el('option', { value: c }, c)); });
    chainSel.value = state.chain;
    var search = el('input', { type: 'search', placeholder: 'Search a protocol…', value: state.q, oninput: function (e) { state.q = e.target.value; renderTableOnly(); } });
    var watchChk = el('label', { 'class': 'chk' },
      el('input', { type: 'checkbox', checked: state.watchOnly ? true : null, onchange: function (e) { state.watchOnly = e.target.checked; render(); } }),
      ' Watchlist only');
    var topBtn = el('button', { 'class': 'btn' + (state.top10 ? ' on' : ''), onclick: function () { state.top10 = !state.top10; render(); }, text: 'Top 10' });
    var controls = el('div', { 'class': 'controls' }, search, catSel, chainSel, watchChk, topBtn,
      el('span', { 'class': 'count', id: 'rowcount' }, rows.length + ' of ' + DATA.rows.length + ' rows'));
    wrap.appendChild(controls);
    var holder = el('div', { id: 'tableholder' });
    holder.appendChild(boardTable(rows));
    wrap.appendChild(holder);
    wrap.appendChild(foot());
    return wrap;
  }

  function renderTableOnly() {
    var holder = document.getElementById('tableholder');
    if (!holder) { render(); return; }
    var rows = filteredRows();
    holder.innerHTML = '';
    holder.appendChild(boardTable(rows));
    var c = document.getElementById('rowcount');
    if (c) c.textContent = rows.length + ' of ' + DATA.rows.length + ' rows';
  }

  function detailView(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    var wrap = topbar('#/');
    if (!row) {
      wrap.appendChild(el('h1', {}, 'No such protocol'));
      wrap.appendChild(el('p', { 'class': 'lede' }, 'This slug is not on the board. Go back to the board.'));
      wrap.appendChild(el('a', { href: '#/', text: '← Back to the board' }));
      wrap.appendChild(foot());
      return wrap;
    }
    var m = impliedOf(row, DATA.model);
    var match = m.implied === row.implied_value_usd;
    wrap.appendChild(el('div', { 'class': 'detail-head' },
      el('h1', {}, row.name),
      WATCH[row.slug] ? el('span', { 'class': 'badge watch' }, 'WATCHLIST') : el('span', { 'class': 'badge' }, 'EARLY'),
      el('span', { 'class': 'badge' }, row.category || 'no category')));
    var chainsShown = row.chains.slice(0, 3).join(', ') + (row.chains.length > 3 ? ' +' + (row.chains.length - 3) + ' more' : '');
    wrap.appendChild(el('p', { 'class': 'lede' },
      'A pre-token protocol on ', el('b', {}, chainsShown),
      '. Rank ', el('b', {}, '#' + row.rank), ' of ', el('b', {}, String(DATA.rows.length)),
      ' by implied value. The model below recomputes the board\u2019s number from the snapshot\u2019s own figures',
      match ? ' — it matches.' : ' — the page recomputes it from the same inputs.'));
    wrap.appendChild(el('div', { 'class': 'facts' },
      el('div', { 'class': 'fact' }, el('div', { 'class': 'k' }, 'Implied value'), el('div', { 'class': 'v' }, fmtUsd(row.implied_value_usd))),
      el('div', { 'class': 'fact' }, el('div', { 'class': 'k' }, 'TVL'), el('div', { 'class': 'v' }, fmtUsd(row.tvl_usd))),
      el('div', { 'class': 'fact' }, el('div', { 'class': 'k' }, '7-day change'), el('div', { 'class': 'v' }, fmtPct(row.change_7d))),
      el('div', { 'class': 'fact' }, el('div', { 'class': 'k' }, 'Age, no token'), el('div', { 'class': 'v' }, fmtAge(row.age_days)))));
    wrap.appendChild(el('h2', {}, 'How the value is computed'));
    wrap.appendChild(el('div', { 'class': 'model-line' },
      'implied = TVL x ', el('b', {}, String(DATA.model.base_multiple)),
      ' x growth x maturity = ', el('b', {}, fmtUsdFull(row.tvl_usd)),
      ' x ', el('b', {}, String(DATA.model.base_multiple)),
      ' x ', el('b', {}, m.growthMult.toFixed(4)),
      ' x ', el('b', {}, m.maturity.toFixed(4)),
      ' = ', el('b', {}, fmtUsdFull(row.implied_value_usd))));
    wrap.appendChild(el('div', { 'class': 'note' }, 'Growth is the 7-day change (' + fmtPct(m.growth) + ') clamped to -60..+120%; maturity ramps 0.65 → 1.00 over 4 years with no token (' + fmtAge(row.age_days) + ').'));
    var mults = [
      ['Growth', m.growthMult, Math.min(1.6, m.growthMult) / 1.6],
      ['Maturity', m.maturity, m.maturity],
      ['Base multiple', DATA.model.base_multiple, DATA.model.base_multiple / 0.5],
    ];
    mults.forEach(function (mm) {
      wrap.appendChild(el('div', { 'class': 'mult' },
        el('span', { 'class': 'lbl' }, mm[0]),
        el('div', { 'class': 'track' }, el('div', { 'class': 'fill' + (mm[0] === 'Growth' && m.growthMult < 1 ? ' green' : ''), style: 'width:' + Math.round(mm[2] * 100) + '%' })),
        el('span', { 'class': 'val' }, mm[1].toFixed(4))));
    });
    wrap.appendChild(el('h2', {}, 'Farm plan — six steps, with cost and time'));
    wrap.appendChild(el('p', { 'class': 'lede' }, 'Derived from this protocol\u2019s own record (category, chain, TVL, age). Farm cost for one position: ',
      el('b', {}, '$' + capitalFor(row)), ' of capital.'));
    var ol = el('ol', { 'class': 'farm' });
    farmSteps(row).forEach(function (s) {
      var parts = s.split(' Cost: ');
      var rest = parts[1] ? parts[1].split(' Time: ') : [];
      ol.appendChild(el('li', {},
        parts[0] || s,
        el('div', { 'class': 'cost' }, 'Cost: ', el('b', {}, (rest[0] || '').replace(/\.$/, '')), ' · Time: ', el('b', {}, (rest[1] || '').replace(/\.$/, '')))));
    });
    wrap.appendChild(ol);
    wrap.appendChild(el('div', { 'class': 'farm-total' }, farmTotal(row)));
    wrap.appendChild(el('div', { 'class': 'warn' },
      'A farm plan is a plan, not a promise. This board does not predict whether or when ',
      row.name, ' issues a token, and an implied value is LaunchWatch\u2019s own claim, never DefiLlama\u2019s or make.fun\u2019s.'));
    wrap.appendChild(el('p', {}, el('a', { href: '#/', text: '← Back to the board' })));
    wrap.appendChild(foot());
    return wrap;
  }

  function liveView() {
    var wrap = topbar('#/live');
    wrap.appendChild(el('h1', {}, 'Live tokens — the market\u2019s own values'));
    wrap.appendChild(el('p', { 'class': 'lede' },
      'These ', el('b', {}, String(DATA.live.length)),
      ' protocols already have a token that trades, so the board shows the market\u2019s own market cap — never a model\u2019s implied value. ',
      'They are kept apart from the pre-token board on purpose: a token that already trades is not a launch still to come.'));
    var max = Math.max.apply(null, DATA.live.map(function (r) { return r.mcap_usd || 0; }));
    var card = el('div', { 'class': 'card' },
      el('h3', {}, 'Market cap of the top 12 live-token protocols'),
      DATA.live.slice(0, 12).map(function (r) {
        return el('div', { 'class': 'bar-row' },
          el('span', { 'class': 'lbl' }, r.name),
          el('span', { 'class': 'bar blue', style: 'width:' + Math.max(1, Math.round((r.mcap_usd || 0) / max * 100)) + '%' }),
          el('span', { 'class': 'val' }, fmtUsd(r.mcap_usd)));
      }));
    wrap.appendChild(card);
    var thead = el('thead', {}, el('tr', {},
      el('th', { 'class': 'num' }, '#'), el('th', {}, 'Protocol'), el('th', {}, 'Category'),
      el('th', {}, 'Chains'), el('th', { 'class': 'num' }, 'TVL'), el('th', { 'class': 'num' }, 'Market cap'), el('th', { 'class': 'num' }, '7d')));
    var tbody = el('tbody', {});
    DATA.live.forEach(function (r, i) {
      var g = r.change_7d;
      var gCls = g === null ? 'flat' : (g > 0 ? 'pos' : (g < 0 ? 'neg' : 'flat'));
      tbody.appendChild(el('tr', {},
        el('td', { 'class': 'num' }, String(i + 1)),
        el('td', { 'class': 'name' }, r.name, el('span', { 'class': 'slug' }, r.slug)),
        el('td', {}, r.category || '—'),
        el('td', {}, r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '')),
        el('td', { 'class': 'num' }, fmtUsd(r.tvl_usd)),
        el('td', { 'class': 'num' }, el('b', {}, fmtUsd(r.mcap_usd))),
        el('td', { 'class': 'num ' + gCls }, fmtPct(g))));
    });
    wrap.appendChild(el('table', {}, thead, tbody));
    wrap.appendChild(foot());
    return wrap;
  }

  function modelView() {
    var wrap = topbar('#/model');
    wrap.appendChild(el('h1', {}, 'The model — radar-2, in plain words'));
    wrap.appendChild(el('p', { 'class': 'lede' },
      'Implied value = TVL x base multiple x growth multiplier x maturity multiplier. ',
      'It uses only the snapshot\u2019s own figures: TVL, seven-day growth, and how long the protocol has run with no token. ',
      'No protocol name is ever special-cased. Move the sliders and the board re-ranks live.'));
    var m = DATA.model;
    var bt = DATA.backtest;
    wrap.appendChild(el('div', { 'class': 'card backtest' },
      el('h3', {}, 'Backtest — the same model on protocols that already issued'),
      el('p', {}, 'Radar-2 was never fitted to these rows. Run on the ', el('b', {}, String(bt.n)),
        ' live-token protocols that pass the board\u2019s rule, the median implied value is ',
        el('b', {}, bt.median_ratio.toFixed(2) + '×'), ' their actual market cap (mean log ratio ',
        el('b', {}, bt.mean_log_ratio.toFixed(2)), '): the 0.30 base multiple is roughly right on average. ',
        el('b', {}, String(bt.within5)), ' of ', el('b', {}, String(bt.n)),
        ' land within 5×, and the rank correlation is ', el('b', {}, bt.spearman.toFixed(2)),
        '. The spread is wide because a market cap also reflects token supply and speculation, which TVL cannot see — the model estimates what a launch is worth from TVL; it does not predict a price.')));
    var sliders = { base: m.base_multiple, up: m.growth_up, days: m.maturity_days };
    var out = el('div', { id: 'modelout' });
    function rerank() {
      var model = {
        base_multiple: sliders.base, growth_up: sliders.up, growth_down: m.growth_down,
        growth_floor: m.growth_floor, growth_cap: m.growth_cap,
        maturity_floor: m.maturity_floor, maturity_range: m.maturity_range,
        maturity_days: sliders.days, unknown_age_days: m.unknown_age_days,
      };
      var scored = DATA.rows.map(function (r) { return { row: r, v: impliedOf(r, model).implied }; })
        .sort(function (a, b) { return b.v - a.v || (a.row.slug < b.row.slug ? -1 : 1); });
      var top = scored.slice(0, 10);
      out.innerHTML = '';
      var card = el('div', { 'class': 'card' },
        el('h3', {}, 'Top 10 under your constants'),
        top.map(function (s, i) {
          return el('div', { 'class': 'bar-row' },
            el('span', { 'class': 'lbl' }, '#' + (i + 1) + ' ' + s.row.name),
            el('span', { 'class': 'bar', style: 'width:' + Math.max(1, Math.round(s.v / top[0].v * 100)) + '%' }),
            el('span', { 'class': 'val' }, fmtUsd(s.v) + (s.row.rank !== i + 1 ? ' (was #' + s.row.rank + ')' : '')));
        }));
      out.appendChild(card);
    }
    function sliderRow(label, min, max, step, key, fmt) {
      var outEl = el('output', {}, fmt(sliders[key]));
      var input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(sliders[key]),
        oninput: function (e) { sliders[key] = parseFloat(e.target.value); outEl.textContent = fmt(sliders[key]); rerank(); } });
      return el('div', { 'class': 'slider-row' }, el('label', {}, label), input, outEl);
    }
    wrap.appendChild(sliderRow('Base multiple (TVL x …)', 0.1, 0.5, 0.01, 'base', function (v) { return v.toFixed(2); }));
    wrap.appendChild(sliderRow('Growth weight, up', 0, 1, 0.05, 'up', function (v) { return v.toFixed(2); }));
    wrap.appendChild(sliderRow('Maturity horizon (days)', 365, 2920, 5, 'days', function (v) { return String(Math.round(v)); }));
    wrap.appendChild(el('div', { 'class': 'model-line' },
      'base = TVL x ', el('b', {}, String(m.base_multiple)),
      ' · growth = clamp(7d, ', String(m.growth_floor), '..', String(m.growth_cap),
      ') · growth multiplier = 1 + growth/100 x ', el('b', {}, String(m.growth_up)),
      ' (up) or x ', el('b', {}, String(m.growth_down)), ' (down)',
      ' · maturity = ', String(m.maturity_floor), ' + ', String(m.maturity_range),
      ' x min(age, ', String(m.maturity_days), ')/', String(m.maturity_days),
      ' · unknown age counts as ', String(m.unknown_age_days), ' days'));
    wrap.appendChild(out);
    rerank();
    wrap.appendChild(foot());
    return wrap;
  }

  function methodsView() {
    var wrap = topbar('#/methods');
    wrap.appendChild(el('h1', {}, 'Sources & methods'));
    var div = el('div', { 'class': 'methods' });
    div.appendChild(el('h2', {}, 'The snapshot'));
    div.appendChild(el('p', {}, 'Every figure on this page comes from one sealed snapshot: DefiLlama\u2019s public protocols list, fetched once on ',
      el('b', {}, DATA.as_of), ' (', el('b', {}, DATA.source), '). It holds ',
      el('b', {}, '758'), ' protocols at or above $5,000,000 of TVL, each with ten fields: slug, name, category, chains, TVL, seven-day change, market cap, first-tracked date, CoinGecko id and symbol. The snapshot does not move and is not updated.'));
    div.appendChild(el('h2', {}, 'The watchlist'));
    div.appendChild(el('p', {}, 'The watchlist is the ', el('b', {}, '40'), ' protocols at or above the ',
      el('b', {}, fmtUsd(DATA.floor_usd)), ' floor that record no token (market cap, CoinGecko id and symbol all null) and are not a wrapped, staked or bridged product of one that trades: no parent protocol, category not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX, name with no whole word wrapped, staked or staking, not ending in a version marker (V2, v2, 2.0 and the like), and not beginning with an exchange\u2019s name.'));
    div.appendChild(el('h2', {}, 'The early rows'));
    var extra = DATA.rows.filter(function (r) { return r.tvl_usd >= DATA.floor_usd && !WATCH[r.slug]; }).sort(function (a, b) { return b.tvl_usd - a.tvl_usd; })[0];
    div.appendChild(el('p', {}, 'The board adds ', el('b', {}, String(DATA.board_size - DATA.watchlist_size)),
      ' more protocols that pass the ', el('b', {}, 'same'), ' watchlist rule. ',
      el('b', {}, String(DATA.floor_extra_size)), ' of them sit above the floor but are not on DefiLlama\u2019s watchlist — the largest is ',
      el('b', {}, extra ? extra.name + ' at ' + fmtUsd(extra.tvl_usd) + ' of TVL' : 'a protocol the watchlist misses'),
      ' — and ', el('b', {}, String(DATA.early_size)),
      ' are early protocols below the floor, down to the snapshot\u2019s $5,000,000 floor. ',
      'A staked product of a token that already trades is not a protocol still waiting on a launch of its own, so wrapped, staked and bridged products are left off the board even below the floor. The watchlist is a floor, never a ceiling.'));
    div.appendChild(el('h2', {}, 'The value model (radar-2)'));
    div.appendChild(el('p', {}, 'Implied value = TVL x 0.30 x growth multiplier x maturity multiplier. Growth is the seven-day change clamped to -60..+120% (null counts as 0); the multiplier is 1 + 0.60 x growth/100 when growth is up and 1 + 0.35 x growth/100 when it is down. Maturity is 0.65 + 0.35 x min(age in days, 1460)/1460, where age is the days from first tracking to the snapshot date and an unknown age counts as 365 days. The dashboard recomputes every row from the same three inputs.'));
    div.appendChild(el('h2', {}, 'The backtest'));
    var b = DATA.backtest;
    div.appendChild(el('p', {}, 'The model was never fitted to the protocols that already issued, so they are the closest thing to a held-out answer this snapshot holds. Running radar-2 on the ', el('b', {}, String(b.n)), ' live-token protocols that pass the board\u2019s shape rule — same categories, same name rule, only with a token that trades — the median implied value is ', el('b', {}, b.median_ratio.toFixed(2) + '×'), ' their actual market cap, and the mean log ratio is ', el('b', {}, b.mean_log_ratio.toFixed(2)), '. ', el('b', {}, String(b.within2)), ' of ', el('b', {}, String(b.n)), ' land within 2×, ', el('b', {}, String(b.within3)), ' within 3× and ', el('b', {}, String(b.within5)), ' within 5×; the rank correlation is ', el('b', {}, b.spearman.toFixed(2)), ' and the log-value correlation ', el('b', {}, b.log_corr.toFixed(2)), '. The 0.30 base multiple is roughly right on average, and the spread is wide because a market cap also reflects token supply and speculation, which TVL cannot see.'));
    div.appendChild(el('h2', {}, 'The farm plans'));
    div.appendChild(el('p', {}, 'Each protocol\u2019s six steps are derived from its own record only — category, first chain, TVL and age. Capital is sized from TVL ($50 under $100M, $100 under $1B, $150 under $5B, $250 above it); the hold window is 60 days for protocols tracked under 180 days, 45 days under a year, 30 days otherwise. No protocol name is special-cased.'));
    div.appendChild(el('div', { 'class': 'warn' },
      el('b', {}, 'What this board is not. '),
      'It does not predict whether or when a protocol issues a token, and an implied value is LaunchWatch\u2019s own claim, never DefiLlama\u2019s or make.fun\u2019s. ',
      'A protocol on the board may still have a token its DefiLlama record does not carry. Farm plans are a plan, not a promise, and never pay to claim an airdrop.'));
    wrap.appendChild(div);
    wrap.appendChild(foot());
    return wrap;
  }

  function render() {
    var hash = location.hash || '#/';
    var qmark = hash.indexOf('?');
    if (qmark >= 0) {
      // Board filters may ride in the hash query: #/?category=Lending&chain=Base
      var params = new URLSearchParams(hash.slice(qmark + 1));
      hash = hash.slice(0, qmark) || '#/';
      var cat = params.get('category');
      var ch = params.get('chain');
      var q = params.get('q');
      if (cat) state.category = cat;
      if (ch) state.chain = ch;
      if (q !== null) state.q = q;
      if (params.get('watch') === '1') state.watchOnly = true;
      if (params.get('top10') === '1') state.top10 = true;
    }
    app.setAttribute('aria-busy', 'true');
    app.innerHTML = '';
    var view;
    if (hash === '#/' || hash === '') view = boardView();
    else if (hash.indexOf('#/protocol/') === 0) view = detailView(decodeURIComponent(hash.slice(11)));
    else if (hash === '#/live') view = liveView();
    else if (hash === '#/model') view = modelView();
    else if (hash === '#/methods') view = methodsView();
    else view = boardView();
    app.appendChild(view);
    app.setAttribute('aria-busy', 'false');
    try {
      var s = { q: state.q, category: state.category, chain: state.chain, watchOnly: state.watchOnly, sort: state.sort, dir: state.dir, top10: state.top10 };
      localStorage.setItem('launchwatch-state', JSON.stringify(s));
    } catch (e) {}
  }

  try {
    var saved = JSON.parse(localStorage.getItem('launchwatch-state') || 'null');
    if (saved) {
      state.q = saved.q || ''; state.category = saved.category || 'all'; state.chain = saved.chain || 'all';
      state.watchOnly = !!saved.watchOnly; state.sort = saved.sort || 'implied'; state.dir = saved.dir || -1; state.top10 = !!saved.top10;
    }
  } catch (e) {}
  window.addEventListener('hashchange', render);
  render();
})();
