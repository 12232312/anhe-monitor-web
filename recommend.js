/**
 * Binance Monitor - Recommendation Module
 * Standardized logic for handling trade recommendations
 */

// State management with persistence
const recommendStatePersist = createPersistentState('recommend', {
  activeTab: 'all', // all, high_win, high_rr
  lastUpdate: null,
  signals: []
});

const appState = recommendStatePersist.state;

// Constants
const TABS = {
  'all': '全部信号',
  'high_win': '高胜率',
  'high_rr': '高盈亏比'
};

/**
 * Initialize the recommendation module
 */
const init = () => {
  setupEventListeners();
  loadData();
  // Auto refresh every 60 seconds
  setInterval(loadData, 60000);
};

/**
 * Setup DOM event listeners
 */
const setupEventListeners = () => {
  // Tab switching
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      const targetTab = e.target.getAttribute('data-tab');
      if (targetTab) {
        switchTab(targetTab);
      } else {
        // Fallback if data-tab is missing, infer from text
        const text = e.target.textContent.trim();
        const key = Object.keys(TABS).find(k => TABS[k] === text);
        if (key) switchTab(key);
      }
    });
  });
};

/**
 * Switch active tab and re-render
 * @param {string} tabKey 
 */
const switchTab = (tabKey) => {
  appState.activeTab = tabKey;
  
  // Update UI classes
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(tab => {
    const text = tab.textContent.trim();
    if (TABS[tabKey] === text || tab.getAttribute('data-tab') === tabKey) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  renderTable();
  recommendStatePersist.save(['activeTab']);
};

/**
 * Fetch recommendation data
 * TODO: Replace mock data with actual API call to /api/recommend
 */
const loadData = async () => {
  const signalCountEl = document.getElementById('signalCount');
  if (signalCountEl) signalCountEl.textContent = '加载中...';

  try {
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Mock Data Generation
    const mockSignals = generateMockSignals();
    
    appState.signals = mockSignals;
    appState.lastUpdate = new Date();
    
    renderTable();
    updateSignalCount();
    
    // Update global timestamp if element exists
    const utEl = document.getElementById('dataUpdateTime');
    if (utEl) utEl.textContent = appState.lastUpdate.toLocaleTimeString();

  } catch (error) {
    console.error('Failed to load recommendations:', error);
    const tbody = document.getElementById('recommendTableBody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9" class="text-center p-8 text-danger">
            数据加载失败，请稍后重试
          </td>
        </tr>
      `;
    }
  }
};

/**
 * Generate mock signals for demonstration
 * @returns {Array} List of signal objects
 */
const generateMockSignals = () => {
  const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
  const directions = ['LONG', 'SHORT'];
  const types = ['RSI超卖', 'MFI背离', '趋势突破', '成交量异动'];
  
  return Array.from({ length: 5 }).map((_, i) => {
    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
    const price = Math.random() * 1000 + 10;
    const direction = directions[Math.floor(Math.random() * directions.length)];
    const isLong = direction === 'LONG';
    
    return {
      id: Date.now() + i,
      time: Date.now() - Math.floor(Math.random() * 3600000),
      symbol: symbol,
      direction: direction,
      type: types[Math.floor(Math.random() * types.length)],
      entryPrice: price,
      targetPrice: isLong ? price * 1.05 : price * 0.95,
      stopLoss: isLong ? price * 0.98 : price * 1.02,
      winRate: 60 + Math.random() * 30,
      status: 'PENDING' // PENDING, ACTIVE, COMPLETED, STOPPED
    };
  });
};

/**
 * Render the recommendation table
 */
const renderTable = () => {
  const tbody = document.getElementById('recommendTableBody');
  if (!tbody) return;

  let filtered = appState.signals;
  
  // Filter logic based on tabs
  if (appState.activeTab === 'high_win') {
    filtered = filtered.filter(s => s.winRate >= 80);
  } else if (appState.activeTab === 'high_rr') {
    // Rough estimate of RR
    filtered = filtered.filter(s => {
      const risk = Math.abs(s.entryPrice - s.stopLoss);
      const reward = Math.abs(s.targetPrice - s.entryPrice);
      return (reward / risk) >= 2;
    });
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" class="text-center p-8 text-muted">
          暂无${TABS[appState.activeTab]}信号
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(signal => {
    const isLong = signal.direction === 'LONG';
    const dirClass = isLong ? 'text-success' : 'text-danger';
    const timeStr = new Date(signal.time).toLocaleTimeString();
    
    return `
      <tr class="hover-row">
        <td class="text-muted text-sm">${timeStr}</td>
        <td style="font-weight:500">${signal.symbol}</td>
        <td class="${dirClass} font-bold">${signal.direction === 'LONG' ? '做多' : '做空'}</td>
        <td><span class="badge text-xs">${signal.type}</span></td>
        <td>${fmt(signal.entryPrice, 4)}</td>
        <td class="text-success">${fmt(signal.targetPrice, 4)}</td>
        <td class="text-danger">${fmt(signal.stopLoss, 4)}</td>
        <td>
          <div class="flex items-center gap-2">
            <div class="progress-bar-bg" style="width:50px;height:4px;background:#333;border-radius:2px;">
              <div style="width:${signal.winRate}%;height:100%;background:var(--success);border-radius:2px;"></div>
            </div>
            <span class="text-xs">${fmt(signal.winRate, 0)}%</span>
          </div>
        </td>
        <td>
          <span class="status-dot status-pending"></span>
          <span class="text-xs">等待</span>
        </td>
      </tr>
    `;
  }).join('');
};

/**
 * Update signal count display
 */
const updateSignalCount = () => {
  const el = document.getElementById('signalCount');
  if (el) {
    el.textContent = `共 ${appState.signals.length} 个信号`;
  }
};

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
