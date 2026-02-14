/**
 * Binance Monitor - Filter Module
 * Logic for filtering trading pairs based on RSI/MFI indicators
 */

const allowIntervals = ['5m','15m','30m','1h','4h','1d'];
let autoRefreshTimer = null;

/**
 * Initialize the filter module
 */
const init = () => {
  loadDefaults();
  setupEventListeners();
};

const tryParseJson = async (resp) => {
  try {
    return await resp.json();
  } catch (e) {
    return null;
  }
};

const openCoinglassTv = (symbol) => {
  const s = String(symbol == null ? '' : symbol).trim();
  if (!s) return;
  const url = 'https://www.coinglass.com/tv/zh/Binance_' + encodeURIComponent(s);
  window.open(url, '_blank', 'noopener,noreferrer');
};

/**
 * Start auto-refresh timer with countdown
 */
const startAutoRefresh = () => {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  
  const REFRESH_MS = 3 * 60 * 1000;
  let nextRefresh = Date.now() + REFRESH_MS;
  
  const countdownEl = document.getElementById('refreshCountdown');
  if (countdownEl) {
    countdownEl.style.display = 'inline';
    countdownEl.textContent = `刷新倒计时: ${Math.ceil(REFRESH_MS / 1000)}s`;
  }

  autoRefreshTimer = setInterval(() => {
    const now = Date.now();
    const remaining = Math.ceil((nextRefresh - now) / 1000);
    
    if (countdownEl) {
      countdownEl.textContent = `刷新倒计时: ${remaining > 0 ? remaining : 0}s`;
    }

    if (remaining <= 0) {
      runFilter();
      nextRefresh = Date.now() + REFRESH_MS;
    }
  }, 1000);

  setMsg('已开启自动刷新 (3分钟/次)', false);
};

/**
 * Setup DOM event listeners
 */
const setupEventListeners = () => {
  const saveBtn = document.getElementById('saveBtn');
  const runBtn = document.getElementById('runBtn');
  
  if (saveBtn) {
    saveBtn.addEventListener('click', (e) => { 
      e.preventDefault(); 
      saveDefaults(); 
    });
  }
  
  if (runBtn) {
    runBtn.addEventListener('click', (e) => { 
      e.preventDefault(); 
      runFilter();
      
      startAutoRefresh();

      // Collapse filter section
      const controls = document.getElementById('filterControls');
      const panel = document.getElementById('filterPanel');
      const toggle = document.getElementById('filterToggle');
      if (controls && toggle) {
        controls.style.display = 'none';
        if (panel) panel.style.display = 'none';
        toggle.style.display = 'flex';
      }
    });
  }

  // Handle filter toggle
  const toggle = document.getElementById('filterToggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const controls = document.getElementById('filterControls');
      const panel = document.getElementById('filterPanel');
      if (controls) {
        if (panel) panel.style.display = 'block';
        controls.style.display = 'flex';
        toggle.style.display = 'none';
      }
    });
  }

  // Handle checkbox visual state
  const intervalBox = document.getElementById('intervals');
  if (intervalBox) {
    const inputs = intervalBox.querySelectorAll('input[type="checkbox"]');
    inputs.forEach(input => {
      input.addEventListener('change', (e) => {
        if (e.target.checked) {
          e.target.parentElement.classList.add('active');
        } else {
          e.target.parentElement.classList.remove('active');
        }
      });
    });
  }

  const results = document.getElementById('resultsContainer');
  if (results) {
    results.addEventListener('click', (e) => {
      const target = e && e.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('.more-link')) return;
      const item = target.closest('.result-item-compact');
      if (!item) return;
      const symbol = item.getAttribute('data-symbol') || '';
      openCoinglassTv(symbol);
    });
  }
};

/**
 * Display a message to the user
 * @param {string} text Message text
 * @param {boolean} isError Whether it's an error message
 */
const setMsg = (text, isError) => {
  const el = document.getElementById('msg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'text-xs ' + (isError ? 'text-danger' : 'text-muted');
};

/**
 * Get selected time intervals
 * @returns {Array} List of selected intervals
 */
const getIntervals = () => {
  const box = document.getElementById('intervals');
  const inputs = box ? Array.from(box.querySelectorAll('input[type="checkbox"]')) : [];
  const selected = inputs.filter(i => i.checked).map(i => i.value).filter(v => allowIntervals.includes(v));
  return selected.length ? selected : ['5m', '30m', '1h'];
};

/**
 * Set selected time intervals
 * @param {Array} values List of intervals to select
 */
const setIntervals = (values) => {
    const wanted = new Set((Array.isArray(values) ? values : []).filter(v => allowIntervals.includes(v)));
    const box = document.getElementById('intervals');
    const inputs = box ? Array.from(box.querySelectorAll('input[type="checkbox"]')) : [];
    
    inputs.forEach(i => { 
        i.checked = wanted.has(i.value); 
        // Update UI state
        if (i.checked) i.parentElement.classList.add('active');
        else i.parentElement.classList.remove('active');
    });
    
    // Default fallback if nothing selected
    if (!inputs.some(i => i.checked)) {
      inputs.forEach(i => { 
        if (['5m', '30m', '1h'].includes(i.value)) {
            i.checked = true; 
            i.parentElement.classList.add('active');
        }
      });
    }
  };

/**
 * Read numeric input value
 * @param {string} id Element ID
 * @param {number} fallback Fallback value
 * @returns {number}
 */
const readNumber = (id, fallback) => {
  const el = document.getElementById(id);
  const v = el ? parseFloat(el.value) : NaN;
  return Number.isFinite(v) ? v : fallback;
};

/**
 * Read integer input value
 * @param {string} id Element ID
 * @param {number} fallback Fallback value
 * @returns {number}
 */
const readInt = (id, fallback) => {
  const el = document.getElementById(id);
  const v = el ? parseInt(el.value) : NaN;
  return Number.isFinite(v) ? v : fallback;
};

/**
 * Get all filter parameters from UI
 * @returns {Object} Parameters object
 */
const getParams = () => {
  const direction = (document.getElementById('direction') && document.getElementById('direction').value) || 'both';
  
  const rsiLower = Math.max(0, Math.min(100, readNumber('rsiLower', 30)));
  const rsiUpper = Math.max(0, Math.min(100, readNumber('rsiUpper', 70)));
  const mfiLower = Math.max(0, Math.min(100, readNumber('mfiLower', 20)));
  const mfiUpper = Math.max(0, Math.min(100, readNumber('mfiUpper', 80)));
  const maxSymbols = Math.max(10, Math.min(300, readInt('maxSymbols', 150)));
  const intervals = getIntervals();
  
  return { direction, rsiLower, rsiUpper, mfiLower, mfiUpper, maxSymbols, intervals };
};

/**
 * Apply parameters to UI
 * @param {Object} p Parameters object
 */
const applyParams = (p) => {
  const f = p || {};
  
  const dirEl = document.getElementById('direction');
  if (dirEl) dirEl.value = f.direction || 'both';
  
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };

  setVal('rsiLower', f.rsiLower ?? 30);
  setVal('rsiUpper', f.rsiUpper ?? 70);
  setVal('mfiLower', f.mfiLower ?? 20);
  setVal('mfiUpper', f.mfiUpper ?? 80);
  setVal('maxSymbols', f.maxSymbols ?? 150);
  
  setIntervals(f.intervals || ['5m','30m','1h']);
};

/**
 * Load default configuration from server
 */
const loadDefaults = async () => {
  try {
    const r = await fetch('/api/filter/params', { cache: 'no-store' });
    if (r.status === 404) {
      setMsg('后端缺少过滤器新接口，请重启/更新后端', true);
      applyParams();
      return;
    }
    const j = await r.json();
    const filter = (j && j.data) || {};
    applyParams(filter);
  } catch (e) {
    console.error('Failed to load defaults:', e);
    applyParams();
  }
};

/**
 * Save current configuration as default
 */
const saveDefaults = async () => {
  const params = getParams();
  try {
    const r = await fetch('/api/filter/params', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filter: params })
    });
    if (r.status === 404) {
      setMsg('后端缺少过滤器新接口，请重启/更新后端', true);
      return;
    }
    const j = await tryParseJson(r);
    if (j && j.ok) {
      setMsg('已保存默认参数', false);
      return;
    }
    setMsg('保存失败', true);
  } catch (e) {
    setMsg('保存失败', true);
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForFilterJob = async (jobId) => {
  const start = Date.now();
  while (true) {
    if (Date.now() - start > 5 * 60 * 1000) throw new Error('timeout');
    const r = await fetch('/api/filter/status?jobId=' + encodeURIComponent(jobId), { cache: 'no-store' });
    if (r.status === 404) throw new Error('missing_api');
    const j = await tryParseJson(r);
    if (!j) throw new Error('bad_json');
    if (j && j.ok === false) throw new Error(j.error || 'failed');
    const st = (j && j.data) || null;
    if (!st || !st.state) throw new Error('job_missing');
    if (st.state === 'done') return st;
    if (st.state === 'error') throw new Error(st.error || 'failed');
    const prog = st.progress;
    const completed = prog && Number.isFinite(prog.completed) ? prog.completed : 0;
    const total = prog && Number.isFinite(prog.total) ? prog.total : 0;
    setMsg(`后台计算中... ${total > 0 ? `${completed}/${total}` : ''}`.trim(), false);
    await sleep(800);
  }
};

/**
 * Run the filter logic
 */
const runFilter = async () => {
  const container = document.getElementById('resultsContainer');
  if (container) container.innerHTML = '<div class="p-8 text-muted">加载中...</div>';
  setMsg('', false);

  const p = getParams();

  try {
    const startResp = await fetch('/api/filter/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ params: p })
    });

    if (startResp.status === 404) {
      setMsg('后端缺少过滤器新接口，请重启/更新后端', true);
      if (container) container.innerHTML = '<div class="text-danger p-4">后端接口未更新</div>';
      return;
    }

    const startJson = await tryParseJson(startResp);
    if (!startJson) throw new Error('bad_json');
    if (startJson.ok === false) throw new Error(startJson.error || 'failed');
    const job = (startJson && startJson.data) || null;
    const jobId = job && job.jobId;
    if (!jobId) throw new Error('no jobId');

    setMsg('已提交，后台计算中...', false);
    await waitForFilterJob(jobId);

    const resultResp = await fetch('/api/filter/result?jobId=' + encodeURIComponent(jobId), { cache: 'no-store' });
    if (resultResp.status === 404) throw new Error('missing_api');
    const resultJson = await tryParseJson(resultResp);
    if (!resultJson) throw new Error('bad_json');
    if (resultJson.ok === false) throw new Error(resultJson.error || 'failed');
    const data = (resultJson && resultJson.data) || {};
    renderColumns(data);
  } catch (e) {
    const code = String((e && e.message) || e || 'failed');
    const text = code === 'missing_api'
      ? '后端缺少过滤器新接口，请重启/更新后端'
      : code === 'job_missing'
        ? '任务不存在（可能后端已重启）'
        : code === 'timeout'
          ? '后台计算超时'
          : '请求失败';
    setMsg(text, true);
    if (container) container.innerHTML = `<div class="text-danger p-4">${safeText(text)}</div>`;
  }
};

/**
 * Safe text escaping
 */
const safeText = (s) => {
  return String(s == null ? '' : s).replace(/</g, '&lt;');
};

/**
 * Format number
 */
const fmtNum = (x, digits) => {
  const n = Number(x);
  if (!Number.isFinite(n)) return '-';
  return n.toFixed(typeof digits === 'number' ? digits : 2);
};

/**
 * Render results columns
 * @param {Object} dataMap Map of interval to items
 */
const renderColumns = (dataMap) => {
  const container = document.getElementById('resultsContainer');
  const countEl = document.getElementById('matchCount');
  if (!container) return;
  
  container.innerHTML = '';
  
  // Check if data is empty
  if (!dataMap || Object.keys(dataMap).length === 0) {
    container.innerHTML = '<div class="text-muted p-4">没有找到匹配的结果</div>';
    if (countEl) countEl.textContent = '0';
    return;
  }

  let totalCount = 0;
  const intervals = Object.keys(dataMap).sort((a,b) => {
      // Sort intervals: 5m, 15m, 30m, 1h, 4h, 1d
      const order = ['5m','15m','30m','1h','4h','1d'];
      return order.indexOf(a) - order.indexOf(b);
  });

  intervals.forEach(interval => {
      const items = dataMap[interval] || [];
      if (items.length === 0) return;
      
      totalCount += items.length;
      
      const card = document.createElement('div');
      card.className = 'interval-card';
      
      // Sort items by symbol
      items.sort((a, b) => a.symbol.localeCompare(b.symbol));
      
      const itemsHtml = items.map(it => {
          const isUpper = it.side === 'upper';
          const sideClass = isUpper ? 'upper' : 'lower';
          const sideText = isUpper ? '突破上界' : '跌破下界';
          const sym = encodeURIComponent(String(it.symbol || ''));
          const iv = encodeURIComponent(String(interval || ''));
          
          return `
              <div class="result-item-compact ${sideClass}" data-symbol="${it.symbol}" title="${it.symbol} RSI:${fmtNum(it.rsi,0)} MFI:${fmtNum(it.mfi,0)}">
                  <div class="symbol">${it.symbol}</div>
                  <div class="status">${sideText}</div>
                  <a class="more-link" href="detail.html?symbol=${sym}&interval=${iv}">更多</a>
              </div>
          `;
      }).join('');

      card.innerHTML = `
          <div class="interval-header">
              <span class="interval-title">${interval}</span>
              <span class="interval-count">${items.length}</span>
          </div>
          <div class="interval-results-grid">
              ${itemsHtml}
          </div>
      `;
      
      container.appendChild(card);
  });

  if (totalCount === 0) {
    container.innerHTML = '<div class="text-muted p-4">没有找到匹配的结果</div>';
  }
  
  if (countEl) countEl.textContent = String(totalCount);
  
  if (typeof window.setDataUpdateTimeNow === 'function') window.setDataUpdateTimeNow();
};

// Start initialization
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
