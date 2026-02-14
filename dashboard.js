const dashboardStatePersist = createPersistentState('dashboard', {
  data: {},
  activeTab: '5m',
  sortKey: 'quoteVolume',
  sortDir: 'desc',
  filter: '',
  lastUpdate: null
});

const appState = dashboardStatePersist.state;

const TAB_NAMES = {
  '5m': '5分钟', '15m': '15分钟', '1h': '1小时', '4h': '4小时', '1d': '日线'
};

const TF_ORDER = ['5m', '15m', '1h', '4h', '1d'];

const getCoinglassUrl = (symbol) => {
  const s = String(symbol || '').toUpperCase().trim();
  if (!s) return 'https://www.coinglass.com/';
  const quotes = ['USDT', 'BUSD', 'USDC', 'BTC', 'ETH'];
  for (let i = 0; i < quotes.length; i += 1) {
    const q = quotes[i];
    if (s.endsWith(q)) {
      const base = s.slice(0, s.length - q.length);
      const pair = encodeURIComponent(base + '-' + q);
      return 'https://www.coinglass.com/tv/zh/Binance_' + pair;
    }
  }
  return 'https://www.coinglass.com/tv/zh/Binance_' + encodeURIComponent(s);
};

const init = () => {
  const input = document.getElementById('searchInput');
  if (input && typeof appState.filter === 'string') {
    input.value = appState.filter;
  }
  setupEventListeners();
  startTimers();
  loadData();
};

const setupEventListeners = () => {
  document.getElementById('searchInput').addEventListener('input', (e) => {
    appState.filter = e.target.value.toUpperCase();
    renderTable();
    dashboardStatePersist.save(['activeTab', 'sortKey', 'sortDir', 'filter']);
  });
};

const loadData = async () => {
  try {
    const res = await fetch('/api/recent');
    const json = await res.json();
    appState.data = json.data || {};
    appState.lastUpdate = new Date();
    const utEl = document.getElementById('updatedTime');
    if (utEl) utEl.textContent = appState.lastUpdate.toLocaleTimeString();
    
    updateTabs();
    renderTable();
    updateCounts();
  } catch (e) {
    console.error('Failed to load data', e);
  }
};

const updateTabs = () => {
  const container = document.getElementById('timeframeTabs');
  const availableKeys = Object.keys(appState.data).sort((a, b) => {
    return TF_ORDER.indexOf(a) - TF_ORDER.indexOf(b);
  });
  
  if (availableKeys.length === 0) return;
  
  // Default to first available if current active is invalid
  if (!appState.data[appState.activeTab]) {
    appState.activeTab = availableKeys[0];
  }

  container.innerHTML = availableKeys.map(k => `
    <div class="tab ${appState.activeTab === k ? 'active' : ''}" 
         onclick="switchTab('${k}')">
      ${TAB_NAMES[k] || k}
    </div>
  `).join('');
};

// Make accessible to HTML onclick
window.switchTab = (key) => {
  appState.activeTab = key;
  updateTabs();
  renderTable();
  dashboardStatePersist.save(['activeTab', 'sortKey', 'sortDir', 'filter']);
};

window.handleSort = (key) => {
  if (appState.sortKey === key) {
    appState.sortDir = appState.sortDir === 'desc' ? 'asc' : 'desc';
  } else {
    appState.sortKey = key;
    appState.sortDir = 'desc'; // Default to desc for new columns usually
  }
  renderTable();
  dashboardStatePersist.save(['activeTab', 'sortKey', 'sortDir', 'filter']);
};

const renderTable = () => {
  const tbody = document.getElementById('marketTableBody');
  const items = appState.data[appState.activeTab] || [];
  
  // Filter
  let filtered = items.filter(it => it.symbol.includes(appState.filter));
  
  // Sort
  filtered.sort((a, b) => {
    let va = a[appState.sortKey];
    let vb = b[appState.sortKey];
    
    // Handle nulls
    if (va == null) return 1;
    if (vb == null) return -1;
    
    // String vs Number
    if (typeof va === 'string') {
      return appState.sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return appState.sortDir === 'asc' ? va - vb : vb - va;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:#666">暂无数据</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(it => {
    const pc = it.priceChange;
    const colorClass = pc > 0 ? 'text-success' : (pc < 0 ? 'text-danger' : 'text-muted');
    const sign = pc > 0 ? '+' : '';
    const sym = encodeURIComponent(String(it.symbol || ''));
    const iv = encodeURIComponent(String(appState.activeTab || '3m'));
    const cgUrl = getCoinglassUrl(it.symbol);
    
    return `
      <tr style="cursor:pointer" onclick="showTooltip('${it.symbol}', event, { p: ${it.lastPrice}, v: ${it.quoteVolume}, c: ${it.priceChange}, vc: ${it.volumeChange} })">
        <td style="font-weight:500">${it.symbol}</td>
        <td>${fmt(it.lastPrice, 4)}</td>
        <td>${volFmt(it.quoteVolume)}</td>
        <td>${fmt(it.volumeChange, 2)}x</td>
        <td class="${colorClass}">${sign}${fmt(pc, 2)}%</td>
        <td class="more-col">
          <a class="more-btn" href="detail.html?symbol=${sym}&interval=${iv}" title="更多" aria-label="更多">⋯</a>
          <a class="more-btn coinglass-btn" href="${cgUrl}" target="_blank" rel="noreferrer" title="Coinglass" aria-label="Coinglass">CG</a>
        </td>
      </tr>
    `;
  }).join('');
};

const updateCounts = () => {
  const total = Object.values(appState.data).reduce((acc, arr) => acc + arr.length, 0);
  document.getElementById('pairsCount').textContent = `共 ${total} 条数据`;
};

let nextRefreshTs = Date.now() + 10000;
const startTimers = () => {
  setInterval(() => {
    const s = Math.max(0, Math.ceil((nextRefreshTs - Date.now()) / 1000));
    const el = document.getElementById('nextRefresh');
    if (el) el.textContent = s + 's';
    if (s <= 0) {
       nextRefreshTs = Date.now() + 10000;
       loadData();
    }
  }, 1000);
};

init();
