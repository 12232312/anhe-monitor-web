(() => {
  // Theme Management
  const applyTheme = (theme) => {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('bm_theme', t);
  };

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  const hexToRgb = (hex) => {
    const s = String(hex || '').trim().replace(/^#/, '');
    if (s.length === 3) {
      const r = parseInt(s[0] + s[0], 16);
      const g = parseInt(s[1] + s[1], 16);
      const b = parseInt(s[2] + s[2], 16);
      if ([r, g, b].every((v) => Number.isFinite(v))) return { r, g, b };
      return null;
    }
    if (s.length === 6) {
      const r = parseInt(s.slice(0, 2), 16);
      const g = parseInt(s.slice(2, 4), 16);
      const b = parseInt(s.slice(4, 6), 16);
      if ([r, g, b].every((v) => Number.isFinite(v))) return { r, g, b };
      return null;
    }
    return null;
  };

  const rgbToHex = (r, g, b) => {
    const rr = clamp(Math.round(r), 0, 255).toString(16).padStart(2, '0');
    const gg = clamp(Math.round(g), 0, 255).toString(16).padStart(2, '0');
    const bb = clamp(Math.round(b), 0, 255).toString(16).padStart(2, '0');
    return `#${rr}${gg}${bb}`;
  };

  const shadeHex = (hex, factor) => {
    const rgb = hexToRgb(hex);
    if (!rgb) return null;
    const f = Number.isFinite(factor) ? factor : -0.15;
    const r = rgb.r + (f < 0 ? rgb.r * f : (255 - rgb.r) * f);
    const g = rgb.g + (f < 0 ? rgb.g * f : (255 - rgb.g) * f);
    const b = rgb.b + (f < 0 ? rgb.b * f : (255 - rgb.b) * f);
    return rgbToHex(r, g, b);
  };

  const applyAccent = (hex) => {
    const clean = String(hex || '').trim();
    const rgb = hexToRgb(clean);
    if (!rgb) return;
    const root = document.documentElement;
    root.style.setProperty('--primary', rgbToHex(rgb.r, rgb.g, rgb.b));
    root.style.setProperty('--primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    const hover = shadeHex(clean, -0.15) || rgbToHex(rgb.r, rgb.g, rgb.b);
    root.style.setProperty('--primary-hover', hover);
    localStorage.setItem('bm_accent', rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const initAccent = () => {
    const saved = localStorage.getItem('bm_accent');
    if (saved) applyAccent(saved);
  };

  const initTheme = () => {
    const saved = localStorage.getItem('bm_theme');
    if (saved) {
      applyTheme(saved);
    } else {
      // Default to dark, or check system preference
      // const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      // applyTheme(prefersDark ? 'dark' : 'light');
      applyTheme('dark'); // Default to dark as per current design
    }
  };

  window.setTheme = applyTheme;
  window.getTheme = () => localStorage.getItem('bm_theme') || 'dark';

  window.setAccent = applyAccent;
  window.getAccent = () => localStorage.getItem('bm_accent') || '';
  
  initTheme();
  initAccent();

  const fmt = (n, d) => {
    if (n == null) return '-';
    const x = Number(n);
    if (!Number.isFinite(x)) return '-';
    const digits = typeof d === 'number' ? d : 2;
    return x.toFixed(digits);
  };

  const volFmt = (n) => {
    if (n == null) return '-';
    const x = Number(n);
    if (!Number.isFinite(x)) return '-';
    if (x >= 1e8) return (x / 1e8).toFixed(2) + '亿';
    if (x >= 1e4) return (x / 1e4).toFixed(2) + '万';
    return x.toFixed(0);
  };
  window.volFmt = volFmt;

  const promiseAny = (promises) => {
    if (Promise.any) return Promise.any(promises);
    return new Promise((resolve, reject) => {
      const list = Array.isArray(promises) ? promises : [];
      let pending = list.length;
      if (!pending) {
        reject([]);
        return;
      }
      const errors = new Array(pending);
      list.forEach((p, idx) => {
        Promise.resolve(p).then(resolve, (err) => {
          errors[idx] = err;
          pending -= 1;
          if (pending <= 0) reject(errors);
        });
      });
    });
  };

  const fetchJson = async (url, opts, timeoutMs) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => { try { controller && controller.abort(); } catch (e) {} }, Math.max(300, timeoutMs || 6000));
    try {
      const r = await fetch(url, Object.assign({ cache: 'no-store' }, opts || {}, controller ? { signal: controller.signal } : {}));
      const text = await r.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
      return { ok: r.ok, status: r.status, json };
    } finally { clearTimeout(t); }
  };

  const setApiStatus = (text, cls) => {
    const el = document.getElementById('apiStatus');
    if (!el) return;
    el.textContent = text;
    el.className = cls || el.className;
  };

  const showBanner = (text) => {
    let el = document.getElementById('startupBanner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'startupBanner';
      el.style.cssText = 'position:fixed;top:12px;right:12px;z-index:9999;background:#171717;border:1px solid #333;color:#ededed;padding:8px 12px;border-radius:8px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1),0 2px 4px -1px rgba(0,0,0,0.06);max-width:60vw';
      document.body.appendChild(el);
    }
    el.textContent = text || '';
    setTimeout(() => { try { el.remove(); } catch (e) {} }, 8000);
  };

  let tooltipEl = null;
  const tooltipConfig = { interval: '3m', loaded: false };

  const ensureTooltipEl = () => {
    if (!tooltipEl) {
      tooltipEl = document.getElementById('tooltip');
    }
    return tooltipEl;
  };

  const loadTooltipConfig = () => {
    if (tooltipConfig.loaded) return;
    tooltipConfig.loaded = true;
    fetch('/api/ui-config')
      .then((r) => r.json())
      .then((j) => {
        if (j && j.klineInterval) tooltipConfig.interval = j.klineInterval;
      })
      .catch(() => {});
  };

  const showTooltip = async (symbol, e, meta) => {
    const el = ensureTooltipEl();
    if (!el || !symbol || !e) return;

    try {
      const t = e && e.target;
      if (t && typeof t.closest === 'function' && (t.closest('.more-link') || t.closest('.more-btn'))) return;
    } catch (err) {}
    
    // Prevent tooltip from getting stuck
    hideTooltip();
    
    loadTooltipConfig();
    const x = e.clientX;
    const y = e.clientY;
    
    // Show loading state first
    el.innerHTML = `<div class="p-4 text-muted text-sm">加载中 ${symbol}...</div>`;
    positionTooltip(x, y);
    
    try {
      const url = `/api/indicator?symbol=${encodeURIComponent(symbol)}&limit=200&interval=${encodeURIComponent(tooltipConfig.interval)}`;
      const r = await fetch(url);
      const data = await r.json();
      renderTooltipContent(symbol, data, meta);
      positionTooltip(x, y); // Reposition after content loads
    } catch (err) {
      el.innerHTML = `<div class="p-4 text-danger text-sm">加载失败</div>`;
    }
  };

  const hideTooltip = () => {
    const el = ensureTooltipEl();
    if (!el) return;
    el.classList.remove('visible');
    el.style.display = '';
  };

  const renderTooltipContent = (symbol, data, meta) => {
    const el = ensureTooltipEl();
    if (!el) return;
    el.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'header';
    
    let priceHtml = '';
    if (meta) {
        const pc = meta.c || 0;
        const color = pc > 0 ? 'text-success' : (pc < 0 ? 'text-danger' : 'text-muted');
        const sign = pc > 0 ? '+' : '';
        priceHtml = `<span class="${color} font-bold ml-auto" style="font-size:0.95rem">${meta.p} (${sign}${fmt(pc, 2)}%)</span>`;
    }

    header.innerHTML = `
      <div class="flex items-center w-full">
        <span style="font-weight:600; font-size:1rem">${symbol}</span>
        <span class="text-muted text-xs ml-2 border border-gray-600 px-1 rounded">${tooltipConfig.interval}</span>
        ${priceHtml}
      </div>
    `;
    el.appendChild(header);

    if (meta) {
        const stats = document.createElement('div');
        stats.className = 'grid grid-cols-2 gap-x-4 gap-y-1 p-3 text-xs border-bottom border-gray-800';
        stats.style.borderBottom = '1px solid var(--border)';
        stats.innerHTML = `
          <div class="flex justify-between"><span class="text-muted">成交额</span> <span class="text-main">${volFmt(meta.v)}</span></div>
          <div class="flex justify-between"><span class="text-muted">量比</span> <span class="text-main">${fmt(meta.vc, 2)}x</span></div>
        `;
        el.appendChild(stats);
    }

    const rsiArr = (data && data.rsi14) || [];
    const mfiArr = (data && data.mfi14) || [];
    const rsi = rsiArr.length ? rsiArr[rsiArr.length - 1] : null;
    const mfi = mfiArr.length ? mfiArr[mfiArr.length - 1] : null;

    const metrics = document.createElement('div');
    metrics.className = 'flex gap-4 px-3 py-2 text-xs';
    metrics.innerHTML = `
      <div><span class="text-muted">RSI14:</span> <span class="${rsi > 70 ? 'text-danger' : rsi < 30 ? 'text-success' : 'text-main'}">${fmt(rsi)}</span></div>
      <div><span class="text-muted">MFI14:</span> <span class="${mfi > 80 ? 'text-danger' : mfi < 20 ? 'text-success' : 'text-main'}">${fmt(mfi)}</span></div>
    `;
    el.appendChild(metrics);

    const canvasContainer = document.createElement('div');
    canvasContainer.style.position = 'relative';
    canvasContainer.style.padding = '0 12px 12px 12px';
    
    const canvas = document.createElement('canvas');
    canvas.width = 316; // 340 - 24 padding
    canvas.height = 140;
    canvasContainer.appendChild(canvas);

    const indCanvas1 = document.createElement('canvas');
    indCanvas1.width = 316;
    indCanvas1.height = 50;
    indCanvas1.classList.add('mt-1');
    canvasContainer.appendChild(indCanvas1);

    const indCanvas2 = document.createElement('canvas');
    indCanvas2.width = 316;
    indCanvas2.height = 50;
    indCanvas2.classList.add('mt-1');
    canvasContainer.appendChild(indCanvas2);
    
    el.appendChild(canvasContainer);

    const klines = (data && data.klines ? data.klines : []).slice(-60);
    drawCandles(canvas, klines);

    const times = klines.map((k) => k.t);
    const rsiSeries = rsiArr.slice(-60);
    const mfiSeries = mfiArr.slice(-60);
    drawIndicator(indCanvas1, rsiSeries, '#3b82f6', times, 'RSI');
    drawIndicator(indCanvas2, mfiSeries, '#f59e0b', times, 'MFI');
  };

  const positionTooltip = (x, y) => {
    const el = ensureTooltipEl();
    if (!el) return;
    const w = 340;
    const h = 400;
    let left = x + 15;
    let top = y + 15;
    if (left + w > window.innerWidth) left = x - w - 15;
    // Try to keep it vertically centered if near edges, or flip up
    if (top + h > window.innerHeight) top = Math.max(10, window.innerHeight - h - 10);
    
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.classList.add('visible');
  };

  const drawCandles = (canvas, kl) => {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    // Background
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(0, 0, W, H);
    
    if (!kl || !kl.length) return;

    const highs = kl.map((k) => k.h);
    const lows = kl.map((k) => k.l);
    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const range = max === min ? 1 : max - min;

    const gap = 1; // tighter gap
    const cw = (W - gap * (kl.length + 1)) / kl.length;
    const scale = (v) => H - ((v - min) / range) * (H - 20) - 10;

    // Grid
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 0.5;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    [0, 0.25, 0.5, 0.75, 1].forEach((p) => {
      const y = scale(min + range * p);
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;

    // Candles
    kl.forEach((k, i) => {
      const x = gap + i * (cw + gap);
      const yH = scale(k.h);
      const yL = scale(k.l);
      const yO = scale(k.o);
      const yC = scale(k.c);
      const isUp = k.c >= k.o;

      ctx.fillStyle = isUp ? '#10b981' : '#ef4444';
      ctx.strokeStyle = isUp ? '#10b981' : '#ef4444';

      // Wick
      ctx.beginPath();
      ctx.moveTo(x + cw / 2, yH);
      ctx.lineTo(x + cw / 2, yL);
      ctx.stroke();

      // Body
      const h = Math.max(1, Math.abs(yC - yO));
      ctx.fillRect(x, isUp ? yC : yO, cw, h);
    });
    
    // Last Price Line
    if (kl.length > 0) {
        const last = kl[kl.length - 1];
        const yLast = scale(last.c);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        ctx.moveTo(0, yLast);
        ctx.lineTo(W, yLast);
        ctx.stroke();
        ctx.setLineDash([]);
    }
  };

  const drawIndicator = (canvas, data, color, times, label) => {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    
    // Background
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#666';
    ctx.font = '10px sans-serif';
    ctx.fillText(label, 4, 10);

    // Zones
    const y30 = H - (30 / 100) * H;
    const y70 = H - (70 / 100) * H;
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(0, y70, W, y30 - y70);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 0.5;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    [30, 70].forEach((lvl) => {
      const y = H - (lvl / 100) * H;
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;

    if (!data || data.length < 2) return;

    const gap = 1;
    const cw = (W - gap * (data.length + 1)) / data.length;

    ctx.strokeStyle = color;
    ctx.beginPath();
    data.forEach((v, i) => {
      if (v == null) return;
      const x = gap + i * (cw + gap) + cw / 2;
      const y = H - (v / 100) * H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    
    // Last value dot
    const lastIdx = data.length - 1;
    const lastVal = data[lastIdx];
    if (lastVal != null) {
        const x = gap + lastIdx * (cw + gap) + cw / 2;
        const y = H - (lastVal / 100) * H;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
  };

  const createPersistentState = (storageKey, defaults) => {
    let state;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state = {};
          Object.keys(defaults).forEach((k) => {
            if (Object.prototype.hasOwnProperty.call(parsed, k)) state[k] = parsed[k];
            else state[k] = defaults[k];
          });
        }
      }
    } catch (e) {}
    if (!state) {
      state = {};
      Object.keys(defaults).forEach((k) => {
        state[k] = defaults[k];
      });
    }
    const save = (fields) => {
      try {
        const payload = {};
        if (fields && fields.length) {
          fields.forEach((k) => {
            if (Object.prototype.hasOwnProperty.call(state, k)) {
              payload[k] = state[k];
            }
          });
        } else {
          Object.keys(state).forEach((k) => {
            payload[k] = state[k];
          });
        }
        sessionStorage.setItem(storageKey, JSON.stringify(payload));
      } catch (e) {}
    };
    return { state, save };
  };

  const getUpdateTimeEl = () => {
    return document.getElementById('dataUpdateTime') || document.getElementById('updatedTime');
  };

  const setDataUpdateTime = (d) => {
    const el = getUpdateTimeEl();
    if (!el) return;
    const date = d instanceof Date ? d : new Date();
    el.textContent = date.toLocaleTimeString();
  };

  const setDataUpdateTimeNow = () => setDataUpdateTime(new Date());

  const updateApiStatusOnce = async () => {
    const apiEl = document.getElementById('apiStatus');
    if (!apiEl) return;
    try {
      const r = await fetch('/api/status', { cache: 'no-store', credentials: 'same-origin' });
      if (r && r.status === 401) {
        apiEl.textContent = '未登录';
        apiEl.className = 'text-muted';
        return;
      }
      const j = await r.json().catch(() => null);
      const ok = !!(j && j.ok);
      apiEl.textContent = ok ? '正常' : '异常';
      apiEl.className = ok ? 'text-success' : 'text-danger';
      setDataUpdateTimeNow();
    } catch (e) {
      apiEl.textContent = '离线';
      apiEl.className = 'text-muted';
    }
  };

  const initGlobalStatus = () => {
    setDataUpdateTimeNow();
    updateApiStatusOnce();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGlobalStatus);
  } else {
    initGlobalStatus();
  }

  // Expose to window
  window.fmt = fmt;
  window.volFmt = volFmt;
  window.showTooltip = showTooltip;
  window.hideTooltip = hideTooltip;
  window.renderTooltipContent = renderTooltipContent;
  window.positionTooltip = positionTooltip;
  window.drawCandles = drawCandles;
  window.drawIndicator = drawIndicator;
  window.createPersistentState = createPersistentState;
  window.setDataUpdateTimeNow = setDataUpdateTimeNow;

  window.addEventListener('click', (e) => {
    const target = e.target;
    if (!target) return;
    const inRow = typeof target.closest === 'function' ? target.closest('tr') : null;
    const inTooltip = typeof target.closest === 'function' ? target.closest('.tooltip') : null;
    if (!inRow && !inTooltip) hideTooltip();
  });
})();
