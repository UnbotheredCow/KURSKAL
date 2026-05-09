// ─── Fog Node Sync — Kruskal's Algorithm Visualization ───

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const speedSlider = document.getElementById('speed');
const edgeListEl = document.getElementById('edgeList');
const ufGridEl = document.getElementById('ufGrid');

// ─── Palette for component colors ───
const PALETTE = [
  '#22d3ee','#a78bfa','#f472b6','#fbbf24','#34d399',
  '#fb923c','#60a5fa','#e879f9','#4ade80','#f87171',
  '#2dd4bf','#818cf8','#facc15','#c084fc','#38bdf8'
];

// ─── State ───
let nodes = [], edges = [], sortedEdges = [];
let parent = [], rank = [];
let mstEdges = [], rejectedEdges = [];
let running = false, stepIndex = 0, animTimer = null;
let currentEdge = null, currentEdgeState = null; // 'checking','accepted','rejected'

// ─── Canvas Resize ───
function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * devicePixelRatio;
  canvas.height = rect.height * devicePixelRatio;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  draw();
}
window.addEventListener('resize', resizeCanvas);

// ─── Graph Generation ───
function generateGraph() {
  nodes = []; edges = [];
  const w = canvas.parentElement.clientWidth;
  const h = canvas.parentElement.clientHeight - 40; // status bar
  const clusterCount = 4 + Math.floor(Math.random() * 3); // 4-6 clusters
  const nodesPerCluster = 4 + Math.floor(Math.random() * 4); // 4-7

  // Generate cluster centers
  const centers = [];
  const pad = 100;
  for (let c = 0; c < clusterCount; c++) {
    centers.push({
      x: pad + Math.random() * (w - 2 * pad),
      y: pad + Math.random() * (h - 2 * pad)
    });
  }

  // Generate nodes around cluster centers
  let id = 0;
  for (let c = 0; c < clusterCount; c++) {
    const spread = 50 + Math.random() * 40;
    for (let i = 0; i < nodesPerCluster; i++) {
      const angle = (Math.PI * 2 * i) / nodesPerCluster + Math.random() * 0.5;
      const r = 20 + Math.random() * spread;
      nodes.push({
        id: id++,
        x: centers[c].x + Math.cos(angle) * r,
        y: centers[c].y + Math.sin(angle) * r,
        cluster: c
      });
    }
  }

  // Generate edges: intra-cluster (high connectivity) + inter-cluster (sparse)
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Intra-cluster
  for (let c = 0; c < clusterCount; c++) {
    const clusterNodes = nodes.filter(n => n.cluster === c);
    for (let i = 0; i < clusterNodes.length; i++) {
      for (let j = i + 1; j < clusterNodes.length; j++) {
        if (Math.random() < 0.6) {
          const d = dist(clusterNodes[i], clusterNodes[j]);
          const weight = Math.round(d / 10 + Math.random() * 5);
          edges.push({ u: clusterNodes[i].id, v: clusterNodes[j].id, weight });
        }
      }
    }
  }

  // Inter-cluster: connect nearest pairs
  for (let c1 = 0; c1 < clusterCount; c1++) {
    for (let c2 = c1 + 1; c2 < clusterCount; c2++) {
      const cn1 = nodes.filter(n => n.cluster === c1);
      const cn2 = nodes.filter(n => n.cluster === c2);
      let best = Infinity, bu = -1, bv = -1;
      for (const a of cn1) {
        for (const b of cn2) {
          const d = dist(a, b);
          if (d < best) { best = d; bu = a.id; bv = b.id; }
        }
      }
      if (bu >= 0) {
        const weight = Math.round(best / 10 + Math.random() * 8);
        edges.push({ u: bu, v: bv, weight });
        // Add 1-2 more inter-cluster edges
        if (Math.random() < 0.5) {
          const a = cn1[Math.floor(Math.random() * cn1.length)];
          const b = cn2[Math.floor(Math.random() * cn2.length)];
          edges.push({ u: a.id, v: b.id, weight: Math.round(dist(a, b) / 10 + Math.random() * 8) });
        }
      }
    }
  }

  // Sort edges by weight
  sortedEdges = [...edges].sort((a, b) => a.weight - b.weight);

  // Init Union-Find
  initUnionFind();
  mstEdges = [];
  rejectedEdges = [];
  stepIndex = 0;
  currentEdge = null;
  currentEdgeState = null;
  updateUI();
  buildEdgeListUI();
  buildUFGrid();
  updateStats();
}

// ─── Union-Find ───
function initUnionFind() {
  parent = [];
  rank = [];
  for (let i = 0; i < nodes.length; i++) {
    parent[i] = i;
    rank[i] = 0;
  }
}

function find(x) {
  if (parent[x] !== x) {
    parent[x] = find(parent[x]); // path compression
  }
  return parent[x];
}

function union(x, y) {
  const rx = find(x), ry = find(y);
  if (rx === ry) return false;
  // union by rank
  if (rank[rx] < rank[ry]) parent[rx] = ry;
  else if (rank[rx] > rank[ry]) parent[ry] = rx;
  else { parent[ry] = rx; rank[rx]++; }
  return true;
}

function getComponentColor(nodeId) {
  const root = find(nodeId);
  return PALETTE[root % PALETTE.length];
}

function countComponents() {
  const roots = new Set();
  for (let i = 0; i < nodes.length; i++) roots.add(find(i));
  return roots.size;
}

// ─── Drawing ───
function draw() {
  const w = canvas.parentElement.clientWidth;
  const h = canvas.parentElement.clientHeight;
  ctx.clearRect(0, 0, w, h);

  // Draw grid dots
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  for (let x = 0; x < w; x += 30) {
    for (let y = 0; y < h; y += 30) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw all edges faintly
  for (const e of edges) {
    const a = nodes[e.u], b = nodes[e.v];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Draw rejected edges flash
  for (const e of rejectedEdges) {
    const a = nodes[e.u], b = nodes[e.v];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(248,113,113,0.12)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Draw MST edges
  for (const e of mstEdges) {
    const a = nodes[e.u], b = nodes[e.v];
    // Glow
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(52,211,153,0.2)';
    ctx.lineWidth = 6;
    ctx.stroke();
    // Line
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Weight label
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.font = '600 10px "JetBrains Mono"';
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'center';
    ctx.fillText(e.weight, mx, my - 6);
  }

  // Draw current edge being processed
  if (currentEdge) {
    const a = nodes[currentEdge.u], b = nodes[currentEdge.v];
    const color = currentEdgeState === 'accepted' ? '#34d399' :
                  currentEdgeState === 'rejected' ? '#f87171' : '#22d3ee';
    // Animated glow
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color + '40';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (currentEdgeState === 'rejected') ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Weight
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.font = '700 12px "JetBrains Mono"';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(currentEdge.weight, mx, my - 8);
  }

  // Draw nodes
  for (const node of nodes) {
    const color = getComponentColor(node.id);
    // Outer glow
    ctx.beginPath();
    ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = color + '15';
    ctx.fill();
    // Node circle
    ctx.beginPath();
    ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = color + '30';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    // Inner dot
    ctx.beginPath();
    ctx.arc(node.x, node.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    // Label
    ctx.font = '600 9px "Inter"';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(node.id, node.x, node.y - 12);
  }
}

// ─── Edge List UI ───
function buildEdgeListUI() {
  edgeListEl.innerHTML = '';
  sortedEdges.forEach((e, i) => {
    const div = document.createElement('div');
    div.className = 'edge-item';
    div.id = 'edge-' + i;
    div.innerHTML = `<span>${e.u} ↔ ${e.v}</span><span class="w">${e.weight}</span><span class="tag" id="etag-${i}"></span>`;
    edgeListEl.appendChild(div);
  });
}

function updateEdgeListHighlight() {
  document.querySelectorAll('.edge-item').forEach(el => {
    el.classList.remove('active', 'accepted', 'rejected');
  });
  if (stepIndex > 0) {
    // Mark processed edges
    for (let i = 0; i < stepIndex && i < sortedEdges.length; i++) {
      const el = document.getElementById('edge-' + i);
      const tag = document.getElementById('etag-' + i);
      if (mstEdges.includes(sortedEdges[i])) {
        el.classList.add('accepted');
        tag.className = 'tag mst';
        tag.textContent = 'MST';
      } else if (rejectedEdges.includes(sortedEdges[i])) {
        el.classList.add('rejected');
        tag.className = 'tag skip';
        tag.textContent = 'SKIP';
      }
    }
  }
  // Current
  if (currentEdge) {
    const idx = sortedEdges.indexOf(currentEdge);
    const el = document.getElementById('edge-' + idx);
    if (el) {
      el.classList.add('active');
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

// ─── Union-Find Grid UI ───
function buildUFGrid() {
  ufGridEl.innerHTML = '';
  nodes.forEach((n) => {
    const div = document.createElement('div');
    div.className = 'uf-cell';
    div.id = 'uf-' + n.id;
    div.innerHTML = `<div class="id">${n.id}</div><div class="rank">r:0</div>`;
    div.style.borderColor = getComponentColor(n.id);
    div.style.background = getComponentColor(n.id) + '12';
    ufGridEl.appendChild(div);
  });
}

function updateUFGrid() {
  nodes.forEach((n) => {
    const div = document.getElementById('uf-' + n.id);
    if (!div) return;
    const root = find(n.id);
    const color = getComponentColor(n.id);
    div.style.borderColor = color;
    div.style.background = color + '15';
    div.innerHTML = `<div class="id" style="color:${color}">${n.id}</div><div class="rank">p:${root} r:${rank[n.id]}</div>`;
  });
}

// ─── Stats ───
function updateStats() {
  document.getElementById('statNodes').textContent = nodes.length;
  document.getElementById('statEdges').textContent = edges.length;
  document.getElementById('statMST').textContent = mstEdges.length;
  document.getElementById('statStep').textContent = `${stepIndex} / ${sortedEdges.length}`;
}

function updateUI() {
  document.getElementById('mstCount').textContent = mstEdges.length;
  document.getElementById('rejCount').textContent = rejectedEdges.length;
  document.getElementById('compCount').textContent = countComponents();
  document.getElementById('totalCost').textContent = mstEdges.reduce((s, e) => s + e.weight, 0);
}

// ─── Animation ───
function getDelay() {
  return 1200 - speedSlider.value * 100; // 100ms - 1100ms
}

function step() {
  if (stepIndex >= sortedEdges.length || mstEdges.length >= nodes.length - 1) {
    finish();
    return;
  }
  const edge = sortedEdges[stepIndex];
  currentEdge = edge;
  currentEdgeState = 'checking';
  draw();
  updateEdgeListHighlight();

  setTimeout(() => {
    const ru = find(edge.u), rv = find(edge.v);
    if (ru !== rv) {
      union(edge.u, edge.v);
      mstEdges.push(edge);
      currentEdgeState = 'accepted';
    } else {
      rejectedEdges.push(edge);
      currentEdgeState = 'rejected';
    }
    stepIndex++;
    draw();
    updateUI();
    updateStats();
    updateUFGrid();
    updateEdgeListHighlight();

    setTimeout(() => {
      if (currentEdgeState === 'rejected') currentEdge = null;
      if (currentEdgeState === 'accepted') currentEdge = null;
      draw();
      if (running) animTimer = setTimeout(step, getDelay() * 0.3);
    }, getDelay() * 0.7);
  }, getDelay() * 0.5);
}

function finish() {
  running = false;
  currentEdge = null;
  draw();
  startBtn.textContent = '✓ Complete';
  startBtn.disabled = true;
}

// ─── Controls ───
startBtn.addEventListener('click', () => {
  if (!running) {
    running = true;
    startBtn.textContent = '⏸ Pause';
    step();
  } else {
    running = false;
    clearTimeout(animTimer);
    startBtn.textContent = '▶ Resume';
  }
});

resetBtn.addEventListener('click', () => {
  running = false;
  clearTimeout(animTimer);
  startBtn.textContent = '▶ Start';
  startBtn.disabled = false;
  generateGraph();
  resizeCanvas();
});

// ─── Init ───
resizeCanvas();
generateGraph();
resizeCanvas();
