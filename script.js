const $ = id => document.getElementById(id);

let M = 3;   // number of sources (rows)
let N = 4;   // number of destinations (columns)


/* ==========================================================
   Input table
   ========================================================== */

// Draw the input grid. Optional arguments pre-fill costs, supply and demand.
function grid(c, s, d) {
  M = +$('m').value;
  N = +$('n').value;

  let h = '<table><tr><th></th>';
  for (let j = 0; j < N; j++) {
    h += `<th>D${j + 1}</th>`;
  }
  h += '<th>Supply</th></tr>';

  for (let i = 0; i < M; i++) {
    h += `<tr><th>S${i + 1}</th>`;

    for (let j = 0; j < N; j++) {
      h += `<td><input aria-label="Cost S${i + 1} to D${j + 1}" data-c="${i},${j}" type="number" min="0" value="${c ? c[i][j] : ''}"></td>`;
    }

    h += `<td class="sd"><input aria-label="Supply S${i + 1}" data-s="${i}" type="number" min="0" value="${s ? s[i] : ''}"></td></tr>`;
  }

  h += '<tr><th>Demand</th>';
  for (let j = 0; j < N; j++) {
    h += `<td class="sd"><input aria-label="Demand D${j + 1}" data-d="${j}" type="number" min="0" value="${d ? d[j] : ''}"></td>`;
  }

  $('grid').innerHTML = h + '<td></td></tr></table>';
}

// Fill in a sample 3 x 4 problem
function example() {
  $('m').value = 3;
  $('n').value = 4;

  grid(
    [[19, 30, 50, 10], [70, 30, 40, 60], [40, 8, 70, 20]],
    [7, 9, 18],
    [5, 8, 7, 14]
  );
}

// Show a message under the solve button
function say(text, isError) {
  $('msg').textContent = text;
  $('msg').className = 'msg' + (isError ? ' err' : '');
}

// Read costs, supply and demand from the grid. Returns null if any cell is empty.
function read() {
  const c = [...Array(M)].map(() => Array(N));
  const s = [];
  const d = [];
  let bad = false;

  document.querySelectorAll('input[data-c]').forEach(e => {
    const [i, j] = e.dataset.c.split(',');
    if (e.value === '') bad = true;
    c[i][j] = +e.value;
  });

  document.querySelectorAll('input[data-s]').forEach(e => {
    if (e.value === '') bad = true;
    s[e.dataset.s] = +e.value;
  });

  document.querySelectorAll('input[data-d]').forEach(e => {
    if (e.value === '') bad = true;
    d[e.dataset.d] = +e.value;
  });

  return bad ? null : { c, s, d };
}

$('build').onclick = () => {
  const m = +$('m').value;
  const n = +$('n').value;

  if (m < 2 || n < 2 || m > 6 || n > 6) {
    say('Use 2 to 6 sources and destinations.', true);
    return;
  }

  say('');
  grid();
};

$('example').onclick = () => {
  say('');
  example();
};


/* ==========================================================
   Least Cost Method
   ========================================================== */

// Returns the starting allocation (a) and a text log of each step.
function lcm(c, s0, d0) {
  const m = c.length;
  const n = c[0].length;
  const s = [...s0];
  const d = [...d0];
  const a = c.map(r => r.map(() => null));
  const rowDone = Array(m).fill(0);
  const colDone = Array(n).fill(0);
  const log = [];

  while (rowDone.includes(0) && colDone.includes(0)) {

    // find the cheapest open cell (ties: the one that can take more units)
    let best = null;

    for (let i = 0; i < m; i++) {
      if (rowDone[i]) continue;

      for (let j = 0; j < n; j++) {
        if (colDone[j]) continue;

        const q = Math.min(s[i], d[j]);

        if (
          !best ||
          c[i][j] < best.v ||
          (c[i][j] == best.v && q > best.q)
        ) {
          best = { i, j, q, v: c[i][j] };
        }
      }
    }

    const { i, j, q } = best;

    a[i][j] = q;
    s[i] -= q;
    d[j] -= q;

    log.push(
      `Cheapest open cell is S${i + 1}→D${j + 1} (cost ${c[i][j]}). ` +
      `Allocate ${q}${q ? '' : ' (zero, keeps the plan non-degenerate)'}.`
    );

    // cross out the satisfied row or column
    const rowsLeft = rowDone.filter(x => !x).length;

    if (s[i] == 0 && d[j] == 0) {
      if (rowsLeft > 1) rowDone[i] = 1;
      else colDone[j] = 1;
    } else if (s[i] == 0) {
      rowDone[i] = 1;
    } else {
      colDone[j] = 1;
    }
  }

  return { a, log };
}


/* ==========================================================
   MODI method
   ========================================================== */

// Total transportation cost of an allocation
const cost = (c, a) =>
  a.reduce(
    (total, row, i) =>
      total + row.reduce((sum, q, j) => sum + (q ? q * c[i][j] : 0), 0),
    0
  );

// Solve u[i] + v[j] = c[i][j] for every allocated cell
function uv(c, a) {
  const m = c.length;
  const n = c[0].length;
  const u = Array(m).fill(null);
  const v = Array(n).fill(null);

  u[0] = 0;

  let changed = true;

  while (changed) {
    changed = false;

    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        if (a[i][j] === null) continue;

        if (u[i] !== null && v[j] === null) {
          v[j] = c[i][j] - u[i];
          changed = true;
        } else if (v[j] !== null && u[i] === null) {
          u[i] = c[i][j] - v[j];
          changed = true;
        }
      }
    }
  }

  return {
    u: u.map(x => x ?? 0),
    v: v.map(x => x ?? 0)
  };
}

// Find the closed loop that starts and ends at the entering cell e = [row, col]
function loop(a, e) {
  const m = a.length;
  const n = a[0].length;
  const cells = [];

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      if (a[i][j] !== null || (i == e[0] && j == e[1])) {
        cells.push([i, j]);
      }
    }
  }

  const same = (p, q) => p[0] == q[0] && p[1] == q[1];

  // h = true: next move is along the row. h = false: along the column.
  function search(path, h) {
    const last = path.at(-1);

    for (const k of cells) {
      if (same(k, last)) continue;
      if (h ? k[0] != last[0] : k[1] != last[1]) continue;

      if (same(k, path[0])) {
        if (path.length >= 4) return path;
        continue;
      }

      if (path.some(p => same(p, k))) continue;

      const result = search([...path, k], !h);
      if (result) return result;
    }

    return null;
  }

  return search([e], true) || search([e], false);
}

// Repeat MODI steps until no empty cell has a negative d value.
// Returns one record per iteration.
function modi(c, a0) {
  let a = a0.map(r => [...r]);
  const iterations = [];
  const m = c.length;
  const n = c[0].length;

  for (let it = 0; it < 50; it++) {
    const { u, v } = uv(c, a);

    // d = c - u - v for every empty cell
    const d = c.map((row, i) =>
      row.map((x, j) => (a[i][j] !== null ? null : x - u[i] - v[j]))
    );

    // most negative d becomes the entering cell
    let best = null;

    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        if (
          d[i][j] !== null &&
          d[i][j] < -1e-9 &&
          (!best || d[i][j] < best.v)
        ) {
          best = { i, j, v: d[i][j] };
        }
      }
    }

    const record = {
      a: a.map(r => [...r]),
      u,
      v,
      d,
      cost: cost(c, a),
      enter: best ? [best.i, best.j] : null
    };

    iterations.push(record);

    if (!best) break;   // all d >= 0, the plan is optimal

    const lp = loop(a, [best.i, best.j]);
    if (!lp) break;

    // cells at odd positions lose units, cells at even positions gain
    const minus = lp.filter((_, k) => k % 2 == 1);
    const theta = Math.min(...minus.map(([i, j]) => a[i][j]));

    record.theta = theta;
    record.loop = lp;

    const leaving = minus.find(([i, j]) => a[i][j] == theta);

    lp.forEach(([i, j], k) => {
      a[i][j] = (a[i][j] ?? 0) + (k % 2 ? -theta : theta);
    });

    a[leaving[0]][leaving[1]] = null;
  }

  return iterations;
}


/* ==========================================================
   Drawing results
   ========================================================== */

// Build the HTML of a transportation table.
// o can hold: rs, cs (original size), u, v, d, e (entering cell)
function tbl(c, a, s, d, o = {}) {
  const m = c.length;
  const n = c[0].length;
  const rowLabel = i => (i >= o.rs ? 'Dummy' : 'S' + (i + 1));
  const colLabel = j => (j >= o.cs ? 'Dummy' : 'D' + (j + 1));

  let h = '<div class="scroll"><table><tr><th></th>';

  for (let j = 0; j < n; j++) {
    h += `<th>${colLabel(j)}${o.v ? `<br><small>v=${o.v[j]}</small>` : ''}</th>`;
  }
  h += '<th>Supply</th></tr>';

  for (let i = 0; i < m; i++) {
    h += `<tr><th>${rowLabel(i)}${o.u ? `<br><small>u=${o.u[i]}</small>` : ''}</th>`;

    for (let j = 0; j < n; j++) {
      const q = a[i][j];
      const isEntering = o.e && o.e[0] == i && o.e[1] == j;
      const cls = q !== null ? 'b' : isEntering ? 'in' : '';
      const shown = q !== null ? (q === 0 ? 'ε' : q) : '';
      const dText = o.d && o.d[i][j] !== null ? `<em>d=${o.d[i][j]}</em>` : '';

      h += `<td class="${cls}"><small>${c[i][j]}</small>${shown}${dText}</td>`;
    }

    h += `<td class="sd">${s[i]}</td></tr>`;
  }

  h += '<tr><th>Demand</th>' + d.map(x => `<td class="sd">${x}</td>`).join('') + '<td></td></tr></table></div>';

  return h;
}


/* ==========================================================
   Solve button
   ========================================================== */
$('solve').onclick = () => {
  const input = read();

  if (!input) {
    say('Fill every cost, supply and demand cell first.', true);
    return;
  }

  let { c, s, d } = input;

  if (s.some(x => x < 0) || d.some(x => x < 0) || c.flat().some(x => x < 0)) {
    say('Use values of 0 or more.', true);
    return;
  }

  const totalSupply = s.reduce((x, y) => x + y, 0);
  const totalDemand = d.reduce((x, y) => x + y, 0);
  const rs = c.length;      // original rows
  const cs = c[0].length;   // original columns

  let note = 'Supply and demand are equal, so the problem is balanced.';

  c = c.map(row => [...row]);
  s = [...s];
  d = [...d];

  // balance the problem with a dummy column or row
  if (totalSupply > totalDemand) {
    c.forEach(row => row.push(0));
    d.push(totalSupply - totalDemand);
    note = `Supply (${totalSupply}) is greater than demand (${totalDemand}). A dummy column with demand ${totalSupply - totalDemand} was added.`;
  } else if (totalDemand > totalSupply) {
    c.push(Array(cs).fill(0));
    s.push(totalDemand - totalSupply);
    note = `Demand (${totalDemand}) is greater than supply (${totalSupply}). A dummy row with supply ${totalDemand - totalSupply} was added.`;
  }

  if (!s.length || s.reduce((x, y) => x + y, 0) == 0) {
    say('Total supply must be above 0.', true);
    return;
  }

  say('');

  // solve
  const o = { rs, cs };
  const L = lcm(c, s, d);
  const its = modi(c, L.a);
  const final = its.at(-1);

  // shipping routes of the optimal plan
  const routes = [];

  final.a.forEach((row, i) => {
    row.forEach((q, j) => {
      if (q > 0) {
        const isDummy = i >= rs || j >= cs;
        routes.push(
          `S${i + 1}→D${j + 1}: ${q} units × ${c[i][j]} = ${q * c[i][j]}` +
          (isDummy ? ' (dummy, not shipped)' : '')
        );
      }
    });
  });

  const hasAlternative = final.d.flat().some(x => x === 0);

  // result card
  let h = `
    <div class="card result">
      <span class="badge">Optimal</span>
      <h2>OPTIMAL COST</h2>
      <div class="big">${final.cost}</div>
      <p>${note}</p>
      <ul>${routes.map(x => `<li>${x}</li>`).join('')}</ul>
      ${hasAlternative ? '<p><b>Note:</b> an empty cell has d = 0, so another plan with the same cost exists.</p>' : ''}
    </div>`;

  // step 1: LCM
  h += `
    <div class="card">
      <h2>STEP 1 · LEAST COST</h2>
      <details open>
        <summary>Allocation steps</summary>
        <ul>${L.log.map(x => `<li>${x}</li>`).join('')}</ul>
      </details>
      ${tbl(c, L.a, s, d, o)}
      <p class="msg">Initial cost: ${its[0].cost}</p>
      <div class="legend">
        <span><i style="background: var(--mint)"></i>allocated</span>
        <span><i style="background: var(--side)"></i>entering cell</span>
        <span>ε = zero allocation</span>
      </div>
    </div>`;

  // step 2: MODI iterations
  h += '<div class="card"><h2>STEP 2 · MODI</h2>';

  its.forEach((t, k) => {
    const isLast = k == its.length - 1;

    const message = isLast
      ? 'All d<sub>ij</sub> ≥ 0, so this plan is optimal.'
      : `Most negative d = ${t.d[t.enter[0]][t.enter[1]]} at S${t.enter[0] + 1}→D${t.enter[1] + 1}. ` +
        `Loop: ${t.loop.map(([i, j]) => `(${i + 1},${j + 1})`).join(' → ')}. θ = ${t.theta}.`;

    h += `
      <details ${k == 0 || isLast ? 'open' : ''}>
        <summary>Iteration ${k + 1} · cost ${t.cost}${isLast ? ' · optimal' : ''}</summary>
        <p class="uv">u = [${t.u.join(', ')}] &nbsp; v = [${t.v.join(', ')}]</p>
        ${tbl(c, t.a, s, d, { ...o, u: t.u, v: t.v, d: t.d, e: t.enter })}
        <p class="msg">${message}</p>
      </details>`;
  });

  h += '</div>';

  // show everything
  const R = $('results');
  R.innerHTML = h;
  R.hidden = false;

  $('st1').textContent = final.cost;
  $('st2').textContent = its[0].cost;
  $('st3').textContent = its.length;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  R.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
};


// Load the sample problem when the page opens
example();