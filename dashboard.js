const dashboardStatePersist = createPersistentState('monitor', {
  data: {},
  activeTab: '5m',
  sortKey: 'rsi',
  sortDir: 'asc',
  filter: '',
  lastUpdate: null
});

const appState = dashboardStatePersist.state;

const TAB_NAMES = {
  '5m': '5分钟', '15m': '15分钟', '30m': '30分钟', '4h': '4小时', '1d': '日线'
};

const TF_ORDER = ['5m', '15m', '30m', '4h', '1d'];

const getCoinglassUrl = (symbol) => {
  const s = String(symbol || '').toUpperCase().trim().replace('/USDT', '');
  if (!s) return 'https://www.coinglass.com/';
  return 'https://www.coinglass.com/tv/zh/Binance_' + encodeURIComponent(s + '-USDT');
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
    const res = await fetch('/api/monitor');
    const json = await res.json();
    if (!json.ok) {
      console.error('Monitor API error:', json.error);
      return;
    }
    appState.data = json.data || {};
    appState.lastUpdate = new Date();

    // Update time display
    const utEl = document.getElementById('dataUpdateTime');
    if (utEl) utEl.textContent = appState.lastUpdate.toLocaleTimeString();

    updateTabs();
    renderTable();
    updateScanStatus();
  } catch (e) {
    console.error('Failed to load monitor data', e);
  }
};

const updateTabs = () => {
  const container = document.getElementById('timeframeTabs');
  if (!container) return;

  // Default to first available if current active is invalid
  if (!appState.data[appState.activeTab]) {
    appState.activeTab = TF_ORDER[0];
  }

  container.innerHTML = TF_ORDER.map(k => {
    const tfData = appState.data[k];
    const count = tfData && tfData.signals ? tfData.signals.length : 0;
    const countLabel = count > 0 ? ` (${count})` : '';
    return `
      <div class="tab ${appState.activeTab === k ? 'active' : ''}" 
           onclick="switchTab('${k}')">
        ${TAB_NAMES[k] || k}${countLabel}
      </div>
    `;
  }).join('');
};

window.switchTab = (key) => {
  appState.activeTab = key;
  updateTabs();
  renderTable();
  updateScanStatus();
  dashboardStatePersist.save(['activeTab', 'sortKey', 'sortDir', 'filter']);
};

window.handleSort = (key) => {
  if (appState.sortKey === key) {
    appState.sortDir = appState.sortDir === 'desc' ? 'asc' : 'desc';
  } else {
    appState.sortKey = key;
    appState.sortDir = key === 'symbol' ? 'asc' : 'desc';
  }
  renderTable();
  dashboardStatePersist.save(['activeTab', 'sortKey', 'sortDir', 'filter']);
};

const updateScanStatus = () => {
  const statusEl = document.getElementById('scanStatus');
  const countEl = document.getElementById('signalCount');
  if (!statusEl) return;

  const tfData = appState.data[appState.activeTab];
  if (!tfData) {
    statusEl.innerHTML = '<span class="dot scanning"></span><span>等待首次扫描...</span>';
    return;
  }

  const dotClass = tfData.scanning ? 'dot scanning' : 'dot';
  let statusText = '';

  if (tfData.scanning) {
    const pct = tfData.total > 0 ? Math.round((tfData.progress / tfData.total) * 100) : 0;
    statusText = `扫描中 ${pct}%`;
  } else if (tfData.updated_at) {
    const ago = Math.round((Date.now() / 1000 - tfData.updated_at));
    if (ago < 60) statusText = `${ago}秒前更新`;
    else if (ago < 3600) statusText = `${Math.round(ago / 60)}分钟前更新`;
    else statusText = `${Math.round(ago / 3600)}小时前更新`;
  } else {
    statusText = '等待首次扫描...';
  }

  statusEl.innerHTML = `<span class="${dotClass}"></span><span>${statusText}</span>`;

  // Signal count
  if (countEl && tfData.signals) {
    const ob = tfData.signals.filter(s => s.side === 'overbought').length;
    const os = tfData.signals.filter(s => s.side === 'oversold').length;
    countEl.innerHTML = `
      <span style="color:#ef4444">超买 <span class="count">${ob}</span></span>
      <span style="margin: 0 4px;">|</span>
      <span style="color:#22c55e">超卖 <span class="count">${os}</span></span>
    `;
  }
};

const renderTable = () => {
  const tbody = document.getElementById('monitorTableBody');
  if (!tbody) return;

  const tfData = appState.data[appState.activeTab];
  const items = (tfData && tfData.signals) || [];

  // Filter
  let filtered = items.filter(it => {
    if (!appState.filter) return true;
    return it.symbol.toUpperCase().includes(appState.filter);
  });

  // Sort
  filtered.sort((a, b) => {
    let va = a[appState.sortKey];
    let vb = b[appState.sortKey];

    if (va == null) return 1;
    if (vb == null) return -1;

    if (typeof va === 'string') {
      return appState.sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return appState.sortDir === 'asc' ? va - vb : vb - va;
  });

  if (filtered.length === 0) {
    const isScanning = tfData && tfData.scanning;
    const hasUpdated = tfData && tfData.updated_at;
    let msg = '';
    if (isScanning) {
      msg = '<div class="empty-state"><div class="icon">🔍</div><div>正在扫描中...</div><div class="desc">首次扫描需要 1-2 分钟，请稍候</div></div>';
    } else if (hasUpdated) {
      msg = '<div class="empty-state"><div class="icon">✅</div><div>当前周期无超买超卖信号</div><div class="desc">市场指标均在正常范围内</div></div>';
    } else {
      msg = '<div class="empty-state"><div class="icon">⏳</div><div>等待首次扫描...</div><div class="desc">服务启动后会自动开始扫描</div></div>';
    }
    tbody.innerHTML = `<tr><td colspan="5">${msg}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(it => {
    const sideClass = it.side === 'overbought' ? 'signal-overbought' : 'signal-oversold';
    const sideLabel = it.side === 'overbought' ? '超买' : '超卖';
    const cleanSymbol = String(it.symbol || '').replace('/USDT', '');
    const cgUrl = getCoinglassUrl(it.symbol);

    // Color RSI/MFI based on value
    const rsiColor = it.rsi != null ? (it.rsi >= 70 ? 'color:#ef4444' : (it.rsi <= 30 ? 'color:#22c55e' : '')) : '';
    const mfiColor = it.mfi != null ? (it.mfi >= 80 ? 'color:#ef4444' : (it.mfi <= 20 ? 'color:#22c55e' : '')) : '';

    return `
      <tr>
        <td style="font-weight:500">
          <a href="${cgUrl}" target="_blank" rel="noreferrer" style="color:inherit;text-decoration:none;" title="在 Coinglass 查看">
            ${it.symbol}
          </a>
        </td>
        <td>${fmt(it.price, 4)}</td>
        <td class="rsi-val" style="${rsiColor}">${it.rsi != null ? it.rsi.toFixed(1) : '-'}</td>
        <td class="mfi-val" style="${mfiColor}">${it.mfi != null ? it.mfi.toFixed(1) : '-'}</td>
        <td><span class="signal-badge ${sideClass}">${sideLabel}</span></td>
      </tr>
    `;
  }).join('');
};

let nextRefreshTs = Date.now() + 30000;
const startTimers = () => {
  setInterval(() => {
    const s = Math.max(0, Math.ceil((nextRefreshTs - Date.now()) / 1000));
    if (s <= 0) {
      nextRefreshTs = Date.now() + 30000; // Refresh every 30 seconds
      loadData();
    }
  }, 1000);
};

init();
