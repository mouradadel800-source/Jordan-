/* ==========================================================================
   IV VAULT — Storefront Application Logic
   Zero-dependency vanilla ES6+ with localStorage persistence
   ========================================================================== */

(() => {
  'use strict';

  const PRODUCTS = window.IV_PRODUCTS || [];
  const CATEGORIES = window.IV_CATEGORIES || [];
  const ERAS = window.IV_ERAS || [];
  const SIZES = window.IV_SIZE_LIST || [];

  const STORAGE_KEYS = {
    cart: 'iv_vault_cart_v1',
    wishlist: 'iv_vault_wishlist_v1',
    orders: 'iv_vault_orders_v1',
    listings: 'iv_vault_listings_v1',
    promo: 'iv_vault_promo_v1',
  };

  const state = {
    category: 'all',
    search: '',
    era: 'all',
    size: 'all',
    sort: 'featured',
    maxPrice: 1600,
    directOnly: false,
    view: 'grid',
    spotlightIdx: 0,
    cart: loadJSON(STORAGE_KEYS.cart, []),
    wishlist: loadJSON(STORAGE_KEYS.wishlist, []),
    orders: loadJSON(STORAGE_KEYS.orders, []),
    listings: loadJSON(STORAGE_KEYS.listings, []),
    compare: [],
    promoCode: loadJSON(STORAGE_KEYS.promo, ''),
    // Detail modal state
    activeProduct: null,
    detailSize: 9.5,
    detailCondition: 'ds',
    detailSizeSys: 'us',
    detailViewMode: 'studio',
    // Checkout state
    checkoutStep: 1,
    checkoutShipping: 'standard',
    checkoutForm: {
      name: '',
      email: '',
      address: '',
      city: '',
      postal: '',
      country: 'United States',
    },
  };

  // ---------- Utilities ----------
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors in private mode
    }
  }

  const fmtUSD = (num) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(Math.round(num));

  const escapeHTML = (str) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const getProduct = (id) => PRODUCTS.find((p) => p.id === id);

  function getSizePrice(product, usSize, condition = 'ds') {
    const sizeObj = SIZES.find((s) => Number(s.us) === Number(usSize));
    const mult = sizeObj ? sizeObj.mult : 1;
    const condMult = condition === 'vnds' ? 0.88 : 1;
    return Math.round((product.price * mult * condMult) / 5) * 5;
  }

  function getGainPct(product) {
    return Math.round(((product.price - product.retail) / product.retail) * 100);
  }

  function imgStyle(product) {
    return product.imgFilter ? `style="filter:${product.imgFilter};"` : '';
  }

  function formatSizeLabel(usSize, system) {
    const obj = SIZES.find((s) => Number(s.us) === Number(usSize));
    if (!obj) return `US ${usSize}`;
    if (system === 'wmns') return `W ${obj.wmns}`;
    if (system === 'eu') return `EU ${obj.eu}`;
    return `US ${obj.us}`;
  }

  // ---------- Toast Notifications ----------
  function showToast(message, type = 'default') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.22s ease';
      setTimeout(() => el.remove(), 230);
    }, 2900);
  }

  // ---------- Market Ticker ----------
  function renderTicker() {
    const track = document.getElementById('tickerTrack');
    if (!track) return;
    const items = PRODUCTS.slice(0, 14).map((p) => {
      const gain = getGainPct(p);
      return `<span class="ticker-item">
        <span class="ticker-dot"></span>
        <strong>${escapeHTML(p.nickname)}</strong>
        <span class="ticker-code">${escapeHTML(p.styleCode)}</span>
        <span class="mono">${fmtUSD(p.price)}</span>
        <span class="mono" style="color:${gain > 0 ? '#4ade80' : '#d6d3cb'};">${gain > 0 ? '+' : ''}${gain}%</span>
      </span>`;
    });
    // Duplicate for seamless infinite loop
    track.innerHTML = items.join('') + items.join('');
  }

  // ---------- Hero Spotlight ----------
  const spotlightProducts = PRODUCTS.filter((p) => p.spotlightOrder).sort(
    (a, b) => a.spotlightOrder - b.spotlightOrder
  );
  let spotlightTimer = null;

  function renderSpotlight() {
    const p = spotlightProducts[state.spotlightIdx];
    if (!p) return;
    const img = document.getElementById('spotlightImg');
    img.src = p.image;
    img.alt = `${p.name} ${p.nickname}`;
    document.getElementById('spotlightBadge').textContent = p.badge;
    document.getElementById('spotlightYear').textContent = p.year;
    document.getElementById('spotlightName').textContent = p.nickname;
    document.getElementById('spotlightCode').textContent = p.styleCode;
    document.getElementById('spotlightHeel').textContent = `${p.heelBranding} Heel`;
    document.getElementById('spotlightPrice').textContent = fmtUSD(p.price);

    const thumbs = document.getElementById('spotlightThumbs');
    thumbs.innerHTML = spotlightProducts
      .map(
        (sp, i) => `
      <button type="button" class="spotlight-thumb ${i === state.spotlightIdx ? 'active' : ''}" data-spot-idx="${i}" aria-label="Show ${escapeHTML(sp.nickname)}">
        <img src="${sp.image}" alt="${escapeHTML(sp.nickname)}" />
        <span>${escapeHTML(sp.nickname.split(' ')[0] === 'Military' ? 'Mil. Blue' : sp.nickname.split(' (')[0])}</span>
      </button>`
      )
      .join('');
  }

  function startSpotlightCycle() {
    if (spotlightTimer) clearInterval(spotlightTimer);
    spotlightTimer = setInterval(() => {
      state.spotlightIdx = (state.spotlightIdx + 1) % spotlightProducts.length;
      renderSpotlight();
    }, 5200);
  }

  // ---------- Evolution Era Cards ----------
  function renderEras() {
    const grid = document.getElementById('eraGrid');
    if (!grid) return;
    grid.innerHTML = ERAS.map((era) => {
      const count = PRODUCTS.filter((p) => p.category === era.filterCat).length;
      return `
      <button type="button" class="era-card" data-era-cat="${era.filterCat}">
        <span class="era-span">${escapeHTML(era.span)}</span>
        <div class="era-name">${escapeHTML(era.name)}</div>
        <div class="era-desc">${escapeHTML(era.desc)}</div>
        <ul class="era-specs">
          ${era.specs.map((s) => `<li>• ${escapeHTML(s)}</li>`).join('')}
        </ul>
        <span class="era-cta">Shop ${count} editions &rarr;</span>
      </button>`;
    }).join('');
  }

  // ---------- Category Pills ----------
  function renderCategories() {
    const strip = document.getElementById('categoryStrip');
    if (!strip) return;
    strip.innerHTML = CATEGORIES.map((cat) => {
      const count =
        cat.id === 'all'
          ? PRODUCTS.length
          : PRODUCTS.filter((p) => p.category === cat.id).length;
      return `
      <button type="button" class="cat-pill ${state.category === cat.id ? 'active' : ''}" role="tab" aria-selected="${state.category === cat.id}" data-cat="${cat.id}">
        <span>${escapeHTML(cat.label)}</span>
        <span class="pill-num">${count}</span>
      </button>`;
    }).join('');
  }

  // ---------- Filtering & Sorting ----------
  function getFilteredProducts() {
    const q = state.search.trim().toLowerCase();
    let list = PRODUCTS.filter((p) => {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (state.era !== 'all' && p.eraBand !== state.era) return false;
      if (state.size !== 'all' && !p.sizesAvailable.includes(Number(state.size))) return false;
      if (p.price > state.maxPrice) return false;
      if (state.directOnly && !p.isDirectPhoto) return false;
      if (q) {
        const hay = [
          p.name,
          p.nickname,
          p.styleCode,
          p.colorway,
          p.category,
          p.silhouette,
          p.designer,
          String(p.year),
          p.heelBranding,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    switch (state.sort) {
      case 'price-asc':
        list.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        list.sort((a, b) => b.price - a.price);
        break;
      case 'year-desc':
        list.sort((a, b) => b.year - a.year || b.price - a.price);
        break;
      case 'year-asc':
        list.sort((a, b) => a.year - b.year || a.price - b.price);
        break;
      case 'gain-desc':
        list.sort((a, b) => getGainPct(b) - getGainPct(a));
        break;
      default:
        list.sort(
          (a, b) =>
            Number(b.featured) - Number(a.featured) ||
            Number(b.isDirectPhoto) - Number(a.isDirectPhoto) ||
            b.year - a.year
        );
    }
    return list;
  }

  function hasActiveFilters() {
    return (
      state.category !== 'all' ||
      state.search.trim() !== '' ||
      state.era !== 'all' ||
      state.size !== 'all' ||
      state.maxPrice < 1600 ||
      state.directOnly
    );
  }

  // ---------- Render Catalog (Grid or Timeline) ----------
  function renderCatalog() {
    const mount = document.getElementById('catalogMount');
    const countEl = document.getElementById('catalogCount');
    const resetBtn = document.getElementById('resetFiltersBtn');
    const list = getFilteredProducts();

    countEl.textContent = `Showing ${list.length} of ${PRODUCTS.length} editions`;
    resetBtn.hidden = !hasActiveFilters();

    if (!list.length) {
      mount.innerHTML = `
      <div class="empty-state">
        <h3>No matching Jordan 4s</h3>
        <p>Try widening your price cap, switching sizes, or clearing the search filter.</p>
        <button type="button" class="btn btn-primary btn-sm" id="emptyResetBtn">Reset All Filters</button>
      </div>`;
      const emptyBtn = document.getElementById('emptyResetBtn');
      if (emptyBtn) emptyBtn.addEventListener('click', resetFilters);
      return;
    }

    if (state.view === 'timeline') {
      const sortedByYear = [...list].sort((a, b) => b.year - a.year || b.retail - a.retail);
      mount.innerHTML = `
      <div class="timeline-view">
        ${sortedByYear
          .map((p) => {
            const gain = getGainPct(p);
            return `
          <article class="timeline-row" data-open-product="${p.id}">
            <div class="tl-year">${p.year}</div>
            <div class="tl-img">
              <img src="${p.image}" alt="${escapeHTML(p.nickname)}" loading="lazy" ${imgStyle(p)} />
            </div>
            <div>
              <div class="tl-title">${escapeHTML(p.name)} — ${escapeHTML(p.nickname)}</div>
              <div class="tl-sub">${escapeHTML(p.colorway)}</div>
            </div>
            <div class="tl-meta">
              <div class="mono" style="font-size:11px;color:var(--ink-2);font-weight:600;">${escapeHTML(p.styleCode)}</div>
              <div>${escapeHTML(p.upper)}</div>
            </div>
            <div class="tl-retail">Retail ${fmtUSD(p.retail)}</div>
            <div>
              <div class="tl-market">${fmtUSD(p.price)}</div>
              <span class="card-delta ${gain > 0 ? 'up' : 'even'}">${gain > 0 ? '+' : ''}${gain}%</span>
            </div>
            <div class="tl-action" style="text-align:right;">
              <button type="button" class="btn btn-primary btn-sm" data-open-product="${p.id}">Select Size</button>
            </div>
          </article>`;
          })
          .join('')}
      </div>`;
      return;
    }

    // Grid View
    mount.innerHTML = `
    <div class="product-grid">
      ${list
        .map((p) => {
          const isSaved = state.wishlist.includes(p.id);
          const isCompared = state.compare.includes(p.id);
          const gain = getGainPct(p);
          const badgeClass =
            p.badgeType === 'red'
              ? 'badge-red'
              : p.badgeType === 'dark'
              ? 'badge-dark'
              : p.badgeType === 'green'
              ? 'badge-green'
              : 'badge-light';
          const quickSizes = [8, 9, 10, 11].filter((sz) => p.sizesAvailable.includes(sz));

          return `
        <article class="product-card" data-product-id="${p.id}">
          <div class="card-media" data-open-product="${p.id}">
            <img src="${p.image}" alt="${escapeHTML(p.name)} ${escapeHTML(p.nickname)}" loading="lazy" ${imgStyle(p)} />
            <div class="card-badges">
              <span class="badge ${badgeClass}">${escapeHTML(p.badge)}</span>
              ${
                p.isDirectPhoto
                  ? ''
                  : '<span class="badge badge-light" style="font-size:8.5px;opacity:.92;">Colorway Preview</span>'
              }
            </div>
            <div class="card-actions-top">
              <button type="button" class="card-icon-btn ${isSaved ? 'active' : ''}" data-toggle-wish="${p.id}" aria-label="${isSaved ? 'Remove from watchlist' : 'Save to watchlist'}" title="Save to watchlist">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <button type="button" class="card-icon-btn ${isCompared ? 'compare-active' : ''}" data-toggle-compare="${p.id}" aria-label="Compare version" title="Compare side-by-side">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              </button>
            </div>
            ${
              quickSizes.length
                ? `<div class="card-quick-add" onclick="event.stopPropagation()">
                    <span class="quick-add-label">Quick Add</span>
                    <div class="quick-sizes">
                      ${quickSizes
                        .map(
                          (sz) =>
                            `<button type="button" class="quick-size-btn" data-quick-add="${p.id}" data-size="${sz}">${sz}</button>`
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
          <div class="card-body" data-open-product="${p.id}">
            <div class="card-meta-row">
              <span class="card-style-code">${escapeHTML(p.styleCode)}</span>
              <span class="mono">${p.year}</span>
            </div>
            <h3 class="card-title">${escapeHTML(p.nickname)}</h3>
            <div class="card-nickname">${escapeHTML(p.name)} • ${escapeHTML(p.heelBranding)}</div>
            <div class="swatch-row">
              ${p.swatches
                .map(
                  (sw) =>
                    `<span class="swatch-dot" style="background:${sw.hex};" title="${escapeHTML(sw.name)}"></span>`
                )
                .join('')}
              <span class="swatch-text">${escapeHTML(p.upper)}</span>
            </div>
            <div class="card-footer">
              <div>
                <div class="price-col-label">Lowest Ask</div>
                <div class="card-price">${fmtUSD(p.price)}</div>
              </div>
              <span class="card-delta ${gain > 0 ? 'up' : 'even'}" title="Market price vs ${fmtUSD(p.retail)} retail">
                ${gain > 0 ? '+' : ''}${gain}% vs retail
              </span>
            </div>
          </div>
        </article>`;
        })
        .join('')}
    </div>`;
  }

  function resetFilters() {
    state.category = 'all';
    state.search = '';
    state.era = 'all';
    state.size = 'all';
    state.maxPrice = 1600;
    state.directOnly = false;
    state.sort = 'featured';

    document.getElementById('searchInput').value = '';
    const mobSearch = document.getElementById('mobileSearchInput');
    if (mobSearch) mobSearch.value = '';
    document.getElementById('clearSearchBtn').classList.remove('visible');
    document.getElementById('eraFilter').value = 'all';
    document.getElementById('sizeFilter').value = 'all';
    document.getElementById('sortSelect').value = 'featured';
    document.getElementById('maxPriceRange').value = '1600';
    document.getElementById('maxPriceValue').textContent = '$1,600';
    document.getElementById('directPhotoOnly').checked = false;

    renderCategories();
    renderCatalog();
  }

  // ---------- Modal / Drawer Management ----------
  const backdrop = document.getElementById('backdrop');

  function closeAllOverlays() {
    document.querySelectorAll('.modal.open, .drawer.open').forEach((el) => {
      el.classList.remove('open');
    });
    backdrop.classList.remove('open');
    document.body.style.overflow = '';
  }

  function openOverlay(id) {
    closeAllOverlays();
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  // ---------- Product Detail Modal ----------
  function buildSparklineSVG(values, darkMode = false) {
    const w = 360;
    const h = 76;
    const pad = 10;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return [x, y, v];
    });
    const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${h - 2} L${pts[0][0].toFixed(1)},${h - 2} Z`;
    const stroke = '#c81e1e';
    const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    return `
    <svg viewBox="0 0 ${w} ${h + 18}" width="100%" height="94" role="img" aria-label="6 month market price trend">
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="${darkMode ? '0.32' : '0.18'}" />
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#sparkFill)" />
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      ${pts
        .map(
          ([x, y, v], i) => `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === pts.length - 1 ? 4.2 : 2.8}" fill="${stroke}">
          <title>${months[i]}: ${fmtUSD(v)}</title>
        </circle>
        <text x="${x.toFixed(1)}" y="${h + 13}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9.5" fill="${darkMode ? '#96928a' : '#6e6b64'}">${months[i]}</text>`
        )
        .join('')}
    </svg>`;
  }

  function openProductDetail(productId) {
    const p = getProduct(productId);
    if (!p) return;
    state.activeProduct = p;
    state.detailSize = p.sizesAvailable.includes(9.5) ? 9.5 : p.sizesAvailable[0];
    state.detailCondition = 'ds';
    state.detailSizeSys = 'us';
    state.detailViewMode = 'studio';
    renderProductDetail();
    openOverlay('detailModal');
  }

  function renderProductDetail() {
    const p = state.activeProduct;
    if (!p) return;
    const isSaved = state.wishlist.includes(p.id);
    const activePrice = getSizePrice(p, state.detailSize, state.detailCondition);
    const gain = getGainPct(p);
    const darkMode = state.detailViewMode === 'dark';
    const zoomed = state.detailViewMode === 'zoom';
    const suggestedBid = Math.round((activePrice * 0.88) / 5) * 5;

    document.getElementById('detailContent').innerHTML = `
    <div class="detail-grid">
      <div class="detail-gallery ${darkMode ? 'dark-mode' : ''}">
        <div class="detail-main-img ${zoomed ? 'zoomed' : ''}">
          <img src="${p.image}" alt="${escapeHTML(p.name)} ${escapeHTML(p.nickname)}" ${imgStyle(p)} />
        </div>
        <div class="detail-view-pills">
          <button type="button" class="detail-view-pill ${state.detailViewMode === 'studio' ? 'active' : ''}" data-view-mode="studio">Studio Light</button>
          <button type="button" class="detail-view-pill ${state.detailViewMode === 'dark' ? 'active' : ''}" data-view-mode="dark">Dark Gallery</button>
          <button type="button" class="detail-view-pill ${state.detailViewMode === 'zoom' ? 'active' : ''}" data-view-mode="zoom">Macro Zoom</button>
        </div>
        <div class="sparkline-box">
          <div class="sparkline-head">
            <span>6-Month Market Index</span>
            <span class="mono" style="color:${gain > 0 ? '#22c55e' : 'inherit'};">${gain > 0 ? '+' : ''}${gain}% vs ${fmtUSD(p.retail)} retail</span>
          </div>
          ${buildSparklineSVG(p.history, darkMode)}
        </div>
        ${
          p.isDirectPhoto
            ? ''
            : `<p style="margin:0;font-size:11px;color:${darkMode ? '#a9a69d' : 'var(--muted)'};text-align:center;">Studio colorway preview calibrated from verified Air Jordan 4 silhouette photography.</p>`
        }
      </div>

      <div class="detail-info">
        <div class="detail-kicker">
          <span class="badge ${p.badgeType === 'red' ? 'badge-red' : 'badge-dark'}">${escapeHTML(p.badge)}</span>
          <span class="badge badge-light mono">${escapeHTML(p.styleCode)}</span>
          <span class="badge badge-light">${p.year}</span>
        </div>
        <h2 class="detail-title" id="detailTitle">${escapeHTML(p.nickname)}</h2>
        <p class="detail-sub">${escapeHTML(p.name)} • ${escapeHTML(p.silhouette)}</p>

        <div class="detail-price-strip">
          <div>
            <div class="dp-label">Buy Now</div>
            <div class="dp-val">${fmtUSD(activePrice)}</div>
          </div>
          <div>
            <div class="dp-label">Last Sale</div>
            <div class="dp-val">${fmtUSD(p.lastSale)}</div>
          </div>
          <div>
            <div class="dp-label">Orig. Retail</div>
            <div class="dp-val green">${fmtUSD(p.retail)}</div>
          </div>
        </div>

        <p class="detail-story">${escapeHTML(p.story)}</p>

        <div>
          <div class="size-section-head">
            <h4>Condition</h4>
            <span style="font-size:11.5px;color:var(--emerald);font-weight:600;">✓ ${escapeHTML(p.stockNote)}</span>
          </div>
          <div class="condition-tabs">
            <button type="button" class="cond-btn ${state.detailCondition === 'ds' ? 'active' : ''}" data-set-cond="ds">
              <div class="cond-title">Deadstock (New)</div>
              <div class="cond-sub">Unworn, OG box & accessories</div>
            </button>
            <button type="button" class="cond-btn ${state.detailCondition === 'vnds' ? 'active' : ''}" data-set-cond="vnds">
              <div class="cond-title">Verified VNDS (-12%)</div>
              <div class="cond-sub">Lightly tried, authenticated</div>
            </button>
          </div>
        </div>

        <div>
          <div class="size-section-head">
            <h4>Select Size (${formatSizeLabel(state.detailSize, state.detailSizeSys)})</h4>
            <div class="size-system-toggle">
              <button type="button" class="${state.detailSizeSys === 'us' ? 'active' : ''}" data-size-sys="us">US M</button>
              <button type="button" class="${state.detailSizeSys === 'wmns' ? 'active' : ''}" data-size-sys="wmns">US W</button>
              <button type="button" class="${state.detailSizeSys === 'eu' ? 'active' : ''}" data-size-sys="eu">EU</button>
            </div>
          </div>
          <div class="size-grid">
            ${p.sizesAvailable
              .map((sz) => {
                const pr = getSizePrice(p, sz, state.detailCondition);
                return `
              <button type="button" class="size-cell ${Number(state.detailSize) === Number(sz) ? 'active' : ''}" data-detail-size="${sz}">
                <span class="sz-label">${formatSizeLabel(sz, state.detailSizeSys)}</span>
                <span class="sz-price">${fmtUSD(pr)}</span>
              </button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="detail-cta-stack">
          <button type="button" class="btn btn-primary" id="detailAddCartBtn">
            Add to Bag — ${fmtUSD(activePrice)}
          </button>
          <button type="button" class="btn btn-outline" data-toggle-wish="${p.id}" style="padding:0 16px;" aria-label="Save to watchlist">
            ${isSaved ? '♥ Saved' : '♡ Watch'}
          </button>
        </div>

        <form class="detail-offer-row" id="offerForm">
          <input type="number" id="offerInput" min="80" max="${activePrice - 5}" value="${suggestedBid}" step="5" aria-label="Enter bid amount in USD" />
          <button type="submit" class="btn btn-outline btn-sm">Place Bid</button>
        </form>

        <div class="detail-specs">
          <div class="spec-row"><span class="spec-k">Colorway</span><span class="spec-v">${escapeHTML(p.colorway)}</span></div>
          <div class="spec-row"><span class="spec-k">Release Date</span><span class="spec-v">${escapeHTML(p.releaseDate)}</span></div>
          <div class="spec-row"><span class="spec-k">Upper Material</span><span class="spec-v">${escapeHTML(p.upper)}</span></div>
          <div class="spec-row"><span class="spec-k">Heel Tab</span><span class="spec-v">${escapeHTML(p.heelBranding)}</span></div>
          <div class="spec-row"><span class="spec-k">Designer</span><span class="spec-v">${escapeHTML(p.designer)}</span></div>
          <div class="spec-row"><span class="spec-k">Style Code</span><span class="spec-v mono">${escapeHTML(p.styleCode)}</span></div>
        </div>
      </div>
    </div>`;
  }

  // ---------- Cart Operations ----------
  function addToCart(productId, usSize, condition = 'ds') {
    const p = getProduct(productId);
    if (!p) return;
    const unitPrice = getSizePrice(p, usSize, condition);
    const key = `${productId}__${usSize}__${condition}`;
    const existing = state.cart.find((item) => item.key === key);
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        key,
        productId,
        size: Number(usSize),
        condition,
        unitPrice,
        qty: 1,
      });
    }
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateBadges();
    renderCart();
    showToast(`Added ${p.nickname} (US ${usSize}) to bag`, 'success');
  }

  function updateCartQty(key, delta) {
    const item = state.cart.find((i) => i.key === key);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart = state.cart.filter((i) => i.key !== key);
    }
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateBadges();
    renderCart();
  }

  function removeCartItem(key) {
    state.cart = state.cart.filter((i) => i.key !== key);
    saveJSON(STORAGE_KEYS.cart, state.cart);
    updateBadges();
    renderCart();
  }

  function getCartTotals() {
    const subtotal = state.cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const discount = state.promoCode === 'FLIGHT10' ? Math.round(subtotal * 0.1) : 0;
    const afterDiscount = Math.max(0, subtotal - discount);
    const shipping = subtotal === 0 || afterDiscount >= 600 ? 0 : 18;
    const authFee = subtotal === 0 ? 0 : Math.min(25, Math.round(afterDiscount * 0.03));
    const total = afterDiscount + shipping + authFee;
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    return { subtotal, discount, afterDiscount, shipping, authFee, total, count };
  }

  function renderCart() {
    const body = document.getElementById('cartBody');
    const foot = document.getElementById('cartFoot');
    const countLabel = document.getElementById('cartDrawerCount');
    const t = getCartTotals();
    countLabel.textContent = t.count ? `(${t.count})` : '';

    if (!state.cart.length) {
      body.innerHTML = `
      <div class="drawer-empty">
        <div style="font-size:36px;">👟</div>
        <h4 style="margin:8px 0 0;color:var(--ink);">Your bag is empty</h4>
        <p>Add any Air Jordan 4 edition to lock in your verified pair and size.</p>
        <button type="button" class="btn btn-primary btn-sm" data-close-modal>Browse Jordan 4s</button>
      </div>`;
      foot.innerHTML = '';
      return;
    }

    const freeShipRemaining = Math.max(0, 600 - t.afterDiscount);
    const shipPct = Math.min(100, Math.round((t.afterDiscount / 600) * 100));

    body.innerHTML = `
      <div class="ship-progress">
        ${
          freeShipRemaining === 0
            ? '<strong style="color:var(--emerald);">✓ Unlocked free insured express shipping</strong>'
            : `Add <strong>${fmtUSD(freeShipRemaining)}</strong> more for free insured shipping`
        }
        <div class="ship-bar"><span style="width:${shipPct}%;"></span></div>
      </div>
      ${state.cart
        .map((item) => {
          const p = getProduct(item.productId);
          if (!p) return '';
          return `
        <div class="cart-item">
          <div class="cart-item-img">
            <img src="${p.image}" alt="${escapeHTML(p.nickname)}" ${imgStyle(p)} />
          </div>
          <div>
            <div class="cart-item-title">${escapeHTML(p.nickname)}</div>
            <div class="cart-item-meta">US ${item.size} • ${item.condition === 'vnds' ? 'VNDS' : 'Deadstock'} • ${escapeHTML(p.styleCode)}</div>
            <div class="qty-row">
              <button type="button" data-qty-key="${item.key}" data-qty-delta="-1" aria-label="Decrease quantity">&minus;</button>
              <span>${item.qty}</span>
              <button type="button" data-qty-key="${item.key}" data-qty-delta="1" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div class="cart-item-right">
            <div class="cart-item-price">${fmtUSD(item.unitPrice * item.qty)}</div>
            <button type="button" class="remove-btn" data-remove-key="${item.key}">Remove</button>
          </div>
        </div>`;
        })
        .join('')}`;

    foot.innerHTML = `
      <form class="promo-row" id="promoForm">
        <input type="text" id="promoInput" placeholder="Promo code (try FLIGHT10)" value="${escapeHTML(state.promoCode)}" />
        <button type="submit" class="btn btn-outline btn-sm">Apply</button>
      </form>
      <div class="summary-line"><span>Subtotal</span><span class="mono">${fmtUSD(t.subtotal)}</span></div>
      ${
        t.discount
          ? `<div class="summary-line discount"><span>Promo (FLIGHT10 — 10% off)</span><span class="mono">-${fmtUSD(t.discount)}</span></div>`
          : ''
      }
      <div class="summary-line"><span>Vault Authentication</span><span class="mono">${fmtUSD(t.authFee)}</span></div>
      <div class="summary-line"><span>Insured Shipping</span><span class="mono">${t.shipping === 0 ? 'FREE' : fmtUSD(t.shipping)}</span></div>
      <div class="summary-line total"><span>Total</span><span class="mono">${fmtUSD(t.total)}</span></div>
      <button type="button" class="btn btn-primary" id="startCheckoutBtn" style="width:100%;">Proceed to Checkout</button>`;
  }

  // ---------- Wishlist Operations ----------
  function toggleWishlist(productId) {
    const p = getProduct(productId);
    if (!p) return;
    if (state.wishlist.includes(productId)) {
      state.wishlist = state.wishlist.filter((id) => id !== productId);
      showToast(`Removed ${p.nickname} from watchlist`);
    } else {
      state.wishlist.push(productId);
      showToast(`Saved ${p.nickname} to watchlist`, 'success');
    }
    saveJSON(STORAGE_KEYS.wishlist, state.wishlist);
    updateBadges();
    renderCatalog();
    renderWishlist();
    if (state.activeProduct && state.activeProduct.id === productId) {
      renderProductDetail();
    }
  }

  function renderWishlist() {
    const body = document.getElementById('wishlistBody');
    if (!state.wishlist.length) {
      body.innerHTML = `
      <div class="drawer-empty">
        <div style="font-size:32px;">♡</div>
        <h4 style="margin:8px 0 0;color:var(--ink);">Nothing saved yet</h4>
        <p>Tap the heart on any Air Jordan 4 version to track prices and keep it on your radar.</p>
      </div>`;
      return;
    }
    body.innerHTML = state.wishlist
      .map((id) => {
        const p = getProduct(id);
        if (!p) return '';
        return `
      <div class="cart-item">
        <div class="cart-item-img" style="cursor:pointer;" data-open-product="${p.id}">
          <img src="${p.image}" alt="${escapeHTML(p.nickname)}" ${imgStyle(p)} />
        </div>
        <div style="cursor:pointer;" data-open-product="${p.id}">
          <div class="cart-item-title">${escapeHTML(p.nickname)}</div>
          <div class="cart-item-meta">${escapeHTML(p.styleCode)} • ${p.year}</div>
          <button type="button" class="btn btn-primary btn-sm" style="margin-top:8px;height:30px;padding:0 12px;font-size:11.5px;" data-open-product="${p.id}">Pick Size</button>
        </div>
        <div class="cart-item-right">
          <div class="cart-item-price">${fmtUSD(p.price)}</div>
          <button type="button" class="remove-btn" data-toggle-wish="${p.id}">Remove</button>
        </div>
      </div>`;
      })
      .join('');
  }

  // ---------- Orders Drawer ----------
  function renderOrders() {
    const body = document.getElementById('ordersBody');
    if (!state.orders.length && !state.listings.length) {
      body.innerHTML = `
      <div class="drawer-empty">
        <div style="font-size:32px;">📦</div>
        <h4 style="margin:8px 0 0;color:var(--ink);">No orders yet</h4>
        <p>Your completed purchases, bids, and consignment listings will appear here.</p>
      </div>`;
      return;
    }

    const orderHTML = state.orders
      .map(
        (o) => `
      <div class="receipt-box" style="margin:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span class="mono" style="font-weight:700;color:var(--accent);">${escapeHTML(o.id)}</span>
          <span class="badge badge-green">${escapeHTML(o.status)}</span>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">${escapeHTML(o.date)} • ${escapeHTML(o.method)}</div>
        ${o.items
          .map(
            (i) =>
              `<div style="font-size:13px;font-weight:600;">${i.qty}× ${escapeHTML(i.nickname)} (US ${i.size}) — <span class="mono">${fmtUSD(i.unitPrice * i.qty)}</span></div>`
          )
          .join('')}
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-weight:700;font-size:13.5px;">
          <span>Total Paid</span><span class="mono">${fmtUSD(o.total)}</span>
        </div>
      </div>`
      )
      .join('');

    const listingHTML = state.listings
      .map(
        (l) => `
      <div class="receipt-box" style="margin:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span class="mono" style="font-weight:700;">${escapeHTML(l.id)}</span>
          <span class="badge badge-dark">Active Ask</span>
        </div>
        <div style="font-size:13.5px;font-weight:700;">${escapeHTML(l.nickname)} (US ${l.size})</div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHTML(l.condition)} • Ask ${fmtUSD(l.ask)} • Est. Payout <strong style="color:var(--emerald);">${fmtUSD(l.payout)}</strong></div>
      </div>`
      )
      .join('');

    body.innerHTML =
      (orderHTML ? `<h4 style="margin:0;font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);">Purchases & Bids</h4>${orderHTML}` : '') +
      (listingHTML ? `<h4 style="margin:12px 0 0;font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);">Your Consignments</h4>${listingHTML}` : '');
  }

  // ---------- Compare Feature ----------
  function toggleCompare(productId) {
    const p = getProduct(productId);
    if (!p) return;
    if (state.compare.includes(productId)) {
      state.compare = state.compare.filter((id) => id !== productId);
    } else {
      if (state.compare.length >= 3) {
        showToast('You can compare up to 3 editions at a time');
        return;
      }
      state.compare.push(productId);
      showToast(`Added ${p.nickname} to compare`);
    }
    renderCompareDock();
    renderCatalog();
  }

  function renderCompareDock() {
    const dock = document.getElementById('compareDock');
    const items = document.getElementById('compareDockItems');
    if (!state.compare.length) {
      dock.classList.remove('visible');
      return;
    }
    dock.classList.add('visible');
    items.innerHTML = state.compare
      .map((id) => {
        const p = getProduct(id);
        return `
      <span class="compare-chip">
        <img src="${p.image}" alt="${escapeHTML(p.nickname)}" ${imgStyle(p)} />
        <span>${escapeHTML(p.nickname.split(' (')[0])}</span>
        <button type="button" data-toggle-compare="${p.id}" aria-label="Remove from compare">&times;</button>
      </span>`;
      })
      .join('');
  }

  function openCompareModal() {
    const list = state.compare.map(getProduct).filter(Boolean);
    if (!list.length) return;
    const rows = [
      ['Edition', (p) => `<strong>${escapeHTML(p.nickname)}</strong><div style="font-size:11.5px;color:var(--muted);">${escapeHTML(p.name)}</div>`],
      ['Style Code', (p) => `<span class="mono">${escapeHTML(p.styleCode)}</span>`],
      ['Release', (p) => `${escapeHTML(p.releaseDate)} (${p.year})`],
      ['Category', (p) => escapeHTML(p.silhouette)],
      ['Upper', (p) => escapeHTML(p.upper)],
      ['Heel Branding', (p) => escapeHTML(p.heelBranding)],
      ['Orig. Retail', (p) => `<span class="mono">${fmtUSD(p.retail)}</span>`],
      ['Market Ask', (p) => `<strong class="mono">${fmtUSD(p.price)}</strong>`],
      ['vs. Retail', (p) => `<span class="card-delta up">+${getGainPct(p)}%</span>`],
    ];

    document.getElementById('compareContent').innerHTML = `
    <div style="overflow-x:auto;">
      <table class="compare-table">
        <thead>
          <tr>
            <th>Spec</th>
            ${list
              .map(
                (p) => `
              <td class="compare-prod-head">
                <img src="${p.image}" alt="${escapeHTML(p.nickname)}" ${imgStyle(p)} />
                <button type="button" class="btn btn-primary btn-sm" data-open-product="${p.id}">Buy ${fmtUSD(p.price)}</button>
              </td>`
              )
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              ([label, fn]) => `
            <tr>
              <th>${label}</th>
              ${list.map((p) => `<td>${fn(p)}</td>`).join('')}
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
    openOverlay('compareModal');
  }

  // ---------- Multi-step Checkout Modal ----------
  function openCheckout() {
    if (!state.cart.length) {
      showToast('Your bag is empty');
      return;
    }
    state.checkoutStep = 1;
    renderCheckout();
    openOverlay('checkoutModal');
  }

  function renderCheckout(completedOrder = null) {
    const container = document.getElementById('checkoutContent');
    if (completedOrder) {
      container.innerHTML = `
      <div style="text-align:center;">
        <div style="width:54px;height:54px;border-radius:50%;background:var(--emerald-soft);color:var(--emerald);display:grid;place-items:center;margin:0 auto 14px;font-size:26px;">✓</div>
        <h3>Order Confirmed</h3>
        <p class="modal-lead" style="margin-bottom:8px;">Your verified Jordan 4 order is locked in and queued for 10-point inspection.</p>
        <div class="receipt-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);">Vault Order ID</span>
            <span class="receipt-id">${escapeHTML(completedOrder.id)}</span>
          </div>
          <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
            Confirmation sent to <strong>${escapeHTML(completedOrder.email || 'collector@ivvault.demo')}</strong> • ${escapeHTML(completedOrder.method)}
          </div>
          ${completedOrder.items
            .map(
              (i) =>
                `<div class="summary-line" style="margin-bottom:4px;"><span>${i.qty}× ${escapeHTML(i.nickname)} (US ${i.size})</span><span class="mono">${fmtUSD(i.unitPrice * i.qty)}</span></div>`
            )
            .join('')}
          <div class="summary-line total" style="margin-top:8px;"><span>Total</span><span class="mono">${fmtUSD(completedOrder.total)}</span></div>
        </div>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button type="button" class="btn btn-outline" id="viewOrdersAfterCheckout">View Orders</button>
          <button type="button" class="btn btn-primary" data-close-modal>Continue Shopping</button>
        </div>
      </div>`;
      return;
    }

    const t = getCartTotals();
    const extraShip = state.checkoutShipping === 'express' ? 28 : state.checkoutShipping === 'instant' ? 45 : 0;
    const finalTotal = t.total + extraShip;
    const steps = ['1. Shipping', '2. Delivery', '3. Payment'];

    const stepper = `<div class="step-indicator">
      ${steps
        .map(
          (s, i) =>
            `<div class="step-dot ${state.checkoutStep === i + 1 ? 'active' : state.checkoutStep > i + 1 ? 'done' : ''}">${s}</div>`
        )
        .join('')}
    </div>`;

    if (state.checkoutStep === 1) {
      container.innerHTML = `
      <h3>Vault Checkout</h3>
      <p class="modal-lead">Complete your delivery details for insured signature shipping.</p>
      ${stepper}
      <form id="checkoutStep1Form" class="form-grid">
        <div class="form-field full">
          <label for="coName">Full Name</label>
          <input id="coName" required placeholder="Jordan Carter" value="${escapeHTML(state.checkoutForm.name)}" />
        </div>
        <div class="form-field full">
          <label for="coEmail">Email Address</label>
          <input id="coEmail" type="email" required placeholder="collector@example.com" value="${escapeHTML(state.checkoutForm.email)}" />
        </div>
        <div class="form-field full">
          <label for="coAddress">Street Address</label>
          <input id="coAddress" required placeholder="1989 Flight Blvd, Apt 4" value="${escapeHTML(state.checkoutForm.address)}" />
        </div>
        <div class="form-field">
          <label for="coCity">City</label>
          <input id="coCity" required placeholder="Chicago" value="${escapeHTML(state.checkoutForm.city)}" />
        </div>
        <div class="form-field">
          <label for="coPostal">ZIP / Postal Code</label>
          <input id="coPostal" required placeholder="60612" value="${escapeHTML(state.checkoutForm.postal)}" />
        </div>
        <div class="form-field full" style="margin-top:8px;">
          <button type="submit" class="btn btn-primary" style="width:100%;">Continue to Delivery &rarr;</button>
        </div>
      </form>`;
    } else if (state.checkoutStep === 2) {
      container.innerHTML = `
      <h3>Delivery Tier</h3>
      <p class="modal-lead">Choose how fast your authenticated Air Jordan 4 ships.</p>
      ${stepper}
      <div>
        <div class="ship-option ${state.checkoutShipping === 'standard' ? 'active' : ''}" data-ship-tier="standard">
          <div>
            <strong>Standard Vault Verified (5–7 days)</strong>
            <div style="font-size:12px;color:var(--muted);">Seller ships → 10-point check → Insured delivery</div>
          </div>
          <span class="mono" style="font-weight:700;">${t.shipping === 0 ? 'FREE' : fmtUSD(t.shipping)}</span>
        </div>
        <div class="ship-option ${state.checkoutShipping === 'express' ? 'active' : ''}" data-ship-tier="express">
          <div>
            <strong>Express Priority Air (2–3 days)</strong>
            <div style="font-size:12px;color:var(--muted);">Priority bench inspection + overnight courier</div>
          </div>
          <span class="mono" style="font-weight:700;">+${fmtUSD(28)}</span>
        </div>
        <div class="ship-option ${state.checkoutShipping === 'instant' ? 'active' : ''}" data-ship-tier="instant">
          <div>
            <strong>Instant Ship — Pre-Verified Stock</strong>
            <div style="font-size:12px;color:var(--muted);">Dispatches same day directly from IV Vault storage</div>
          </div>
          <span class="mono" style="font-weight:700;">+${fmtUSD(45)}</span>
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-top:18px;">
        <button type="button" class="btn btn-outline" data-co-back="1">&larr; Back</button>
        <button type="button" class="btn btn-primary" style="flex:1;" data-co-next="3">Continue to Payment (${fmtUSD(finalTotal)}) &rarr;</button>
      </div>`;
    } else {
      container.innerHTML = `
      <h3>Payment & Confirm</h3>
      <p class="modal-lead">Review your total and place your simulated order.</p>
      ${stepper}
      <div class="demo-note">
        <strong>Demo Notice:</strong> This is an interactive storefront preview. Do not enter real card details — clicking “Place Order” simulates confirmation locally.
      </div>
      <div class="payout-preview">
        <div class="summary-line"><span>Items (${t.count})</span><span class="mono">${fmtUSD(t.subtotal)}</span></div>
        ${t.discount ? `<div class="summary-line discount"><span>FLIGHT10 Discount</span><span class="mono">-${fmtUSD(t.discount)}</span></div>` : ''}
        <div class="summary-line"><span>Authentication</span><span class="mono">${fmtUSD(t.authFee)}</span></div>
        <div class="summary-line"><span>Shipping & Upgrade</span><span class="mono">${t.shipping + extraShip === 0 ? 'FREE' : fmtUSD(t.shipping + extraShip)}</span></div>
        <div class="summary-line total"><span>Order Total</span><span class="mono">${fmtUSD(finalTotal)}</span></div>
      </div>
      <div class="form-grid">
        <div class="form-field full">
          <label for="demoCard">Card Reference (demo)</label>
          <input id="demoCard" value="•••• •••• •••• 4242" readonly />
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-top:18px;">
        <button type="button" class="btn btn-outline" data-co-back="2">&larr; Back</button>
        <button type="button" class="btn btn-accent" style="flex:1;" id="placeOrderBtn">Place Demo Order — ${fmtUSD(finalTotal)}</button>
      </div>`;
    }
  }

  // ---------- Sell / Consign Modal ----------
  function openSellModal() {
    document.getElementById('sellContent').innerHTML = `
    <h3>Sell Your Jordan 4</h3>
    <p class="modal-lead">List any deadstock or lightly worn pair for a flat 8% seller fee.</p>
    <form id="sellForm" class="form-grid">
      <div class="form-field full">
        <label for="sellProduct">Select Air Jordan 4 Edition</label>
        <select id="sellProduct" required>
          ${PRODUCTS.map(
            (p) =>
              `<option value="${p.id}">${escapeHTML(p.nickname)} (${p.year}) — ${escapeHTML(p.styleCode)} — Avg ${fmtUSD(p.price)}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-field">
        <label for="sellSize">Size (US Men’s)</label>
        <select id="sellSize">
          ${SIZES.map((s) => `<option value="${s.us}" ${s.us === 10 ? 'selected' : ''}>US ${s.us} (EU ${s.eu})</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label for="sellCondition">Condition</label>
        <select id="sellCondition">
          <option value="Deadstock (New, OG Box)">Deadstock (New, OG Box)</option>
          <option value="VNDS (Tried On / Clean)">VNDS (Tried On / Clean)</option>
          <option value="Used w/ OG Box">Used w/ OG Box</option>
        </select>
      </div>
      <div class="form-field full">
        <label for="sellAsk">Your Asking Price (USD)</label>
        <input id="sellAsk" type="number" min="80" max="10000" step="5" value="${PRODUCTS[0].price}" required />
      </div>
      <div class="form-field full">
        <div class="payout-preview" id="sellPayoutBox"></div>
      </div>
      <div class="form-field full">
        <button type="submit" class="btn btn-primary" style="width:100%;">Publish Verified Ask</button>
      </div>
    </form>`;
    updateSellPayout();
    openOverlay('sellModal');
  }

  function updateSellPayout() {
    const askInput = document.getElementById('sellAsk');
    const box = document.getElementById('sellPayoutBox');
    if (!askInput || !box) return;
    const ask = Math.max(0, Number(askInput.value) || 0);
    const fee = Math.round(ask * 0.08);
    const payout = Math.max(0, ask - fee);
    box.innerHTML = `
      <div class="summary-line"><span>Your Ask</span><span class="mono">${fmtUSD(ask)}</span></div>
      <div class="summary-line"><span>IV Vault Flat Fee (8%)</span><span class="mono">-${fmtUSD(fee)}</span></div>
      <div class="summary-line total"><span>Estimated Payout</span><span class="mono" style="color:var(--emerald);">${fmtUSD(payout)}</span></div>`;
  }

  // ---------- Update Badges ----------
  function updateBadges() {
    const t = getCartTotals();
    const cartBadge = document.getElementById('cartBadge');
    cartBadge.textContent = t.count;
    cartBadge.classList.toggle('visible', t.count > 0);

    const wishBadge = document.getElementById('wishlistBadge');
    wishBadge.textContent = state.wishlist.length;
    wishBadge.classList.toggle('visible', state.wishlist.length > 0);
  }

  // ---------- Global Event Delegation ----------
  function bindEvents() {
    // Search (desktop + mobile synced)
    const searchInput = document.getElementById('searchInput');
    const mobileSearchInput = document.getElementById('mobileSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    const syncSearch = (val) => {
      state.search = val;
      if (searchInput.value !== val) searchInput.value = val;
      if (mobileSearchInput && mobileSearchInput.value !== val) mobileSearchInput.value = val;
      clearBtn.classList.toggle('visible', state.search.length > 0);
      renderCatalog();
    };
    searchInput.addEventListener('input', (e) => syncSearch(e.target.value));
    if (mobileSearchInput) {
      mobileSearchInput.addEventListener('input', (e) => syncSearch(e.target.value));
    }
    clearBtn.addEventListener('click', () => syncSearch(''));

    // Filters
    document.getElementById('eraFilter').addEventListener('change', (e) => {
      state.era = e.target.value;
      renderCatalog();
    });
    document.getElementById('sizeFilter').addEventListener('change', (e) => {
      state.size = e.target.value;
      renderCatalog();
    });
    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });
    document.getElementById('maxPriceRange').addEventListener('input', (e) => {
      state.maxPrice = Number(e.target.value);
      document.getElementById('maxPriceValue').textContent = fmtUSD(state.maxPrice);
      renderCatalog();
    });
    document.getElementById('directPhotoOnly').addEventListener('change', (e) => {
      state.directOnly = e.target.checked;
      renderCatalog();
    });
    document.getElementById('resetFiltersBtn').addEventListener('click', resetFilters);

    // View Switcher
    const gridBtn = document.getElementById('gridViewBtn');
    const timeBtn = document.getElementById('timelineViewBtn');
    gridBtn.addEventListener('click', () => {
      state.view = 'grid';
      gridBtn.classList.add('active');
      timeBtn.classList.remove('active');
      gridBtn.setAttribute('aria-pressed', 'true');
      timeBtn.setAttribute('aria-pressed', 'false');
      renderCatalog();
    });
    timeBtn.addEventListener('click', () => {
      state.view = 'timeline';
      timeBtn.classList.add('active');
      gridBtn.classList.remove('active');
      timeBtn.setAttribute('aria-pressed', 'true');
      gridBtn.setAttribute('aria-pressed', 'false');
      renderCatalog();
    });
    document.getElementById('heroTimelineBtn').addEventListener('click', () => {
      timeBtn.click();
      document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
    });

    // Header / Footer Drawer Buttons
    document.getElementById('openCartBtn').addEventListener('click', () => {
      renderCart();
      openOverlay('cartDrawer');
    });
    document.getElementById('footerCartBtn').addEventListener('click', () => {
      renderCart();
      openOverlay('cartDrawer');
    });
    document.getElementById('openWishlistBtn').addEventListener('click', () => {
      renderWishlist();
      openOverlay('wishlistDrawer');
    });
    document.getElementById('footerWishlistBtn').addEventListener('click', () => {
      renderWishlist();
      openOverlay('wishlistDrawer');
    });
    document.getElementById('openOrdersNavBtn').addEventListener('click', () => {
      renderOrders();
      openOverlay('ordersDrawer');
    });
    document.getElementById('footerOrdersBtn').addEventListener('click', () => {
      renderOrders();
      openOverlay('ordersDrawer');
    });
    ['openSellBtn', 'openSellFromAuthBtn', 'footerSellBtn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', openSellModal);
    });

    // Compare dock
    document.getElementById('openCompareBtn').addEventListener('click', openCompareModal);
    document.getElementById('clearCompareBtn').addEventListener('click', () => {
      state.compare = [];
      renderCompareDock();
      renderCatalog();
    });

    // Backdrop & Escape
    backdrop.addEventListener('click', closeAllOverlays);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllOverlays();
    });

    // Spotlight click opens product detail
    document.getElementById('heroSpotlight').addEventListener('click', (e) => {
      const thumb = e.target.closest('[data-spot-idx]');
      if (thumb) {
        state.spotlightIdx = Number(thumb.dataset.spotIdx);
        renderSpotlight();
        startSpotlightCycle();
        return;
      }
      const p = spotlightProducts[state.spotlightIdx];
      if (p) openProductDetail(p.id);
    });

    // Document-level click delegation
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-modal]')) {
        closeAllOverlays();
        return;
      }

      const catBtn = e.target.closest('[data-cat]');
      if (catBtn) {
        state.category = catBtn.dataset.cat;
        renderCategories();
        renderCatalog();
        return;
      }

      const eraBtn = e.target.closest('[data-era-cat]');
      if (eraBtn) {
        state.category = eraBtn.dataset.eraCat;
        renderCategories();
        renderCatalog();
        document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const footerCat = e.target.closest('[data-footer-cat]');
      if (footerCat) {
        state.category = footerCat.dataset.footerCat;
        renderCategories();
        renderCatalog();
        document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const wishBtn = e.target.closest('[data-toggle-wish]');
      if (wishBtn) {
        e.stopPropagation();
        toggleWishlist(wishBtn.dataset.toggleWish);
        return;
      }

      const cmpBtn = e.target.closest('[data-toggle-compare]');
      if (cmpBtn) {
        e.stopPropagation();
        toggleCompare(cmpBtn.dataset.toggleCompare);
        return;
      }

      const quickBtn = e.target.closest('[data-quick-add]');
      if (quickBtn) {
        e.stopPropagation();
        addToCart(quickBtn.dataset.quickAdd, Number(quickBtn.dataset.size), 'ds');
        return;
      }

      const openProd = e.target.closest('[data-open-product]');
      if (openProd) {
        openProductDetail(openProd.dataset.openProduct);
        return;
      }

      // Detail modal controls
      const viewModeBtn = e.target.closest('[data-view-mode]');
      if (viewModeBtn) {
        state.detailViewMode = viewModeBtn.dataset.viewMode;
        renderProductDetail();
        return;
      }
      const condBtn = e.target.closest('[data-set-cond]');
      if (condBtn) {
        state.detailCondition = condBtn.dataset.setCond;
        renderProductDetail();
        return;
      }
      const sysBtn = e.target.closest('[data-size-sys]');
      if (sysBtn) {
        state.detailSizeSys = sysBtn.dataset.sizeSys;
        renderProductDetail();
        return;
      }
      const szBtn = e.target.closest('[data-detail-size]');
      if (szBtn) {
        state.detailSize = Number(szBtn.dataset.detailSize);
        renderProductDetail();
        return;
      }
      if (e.target.closest('#detailAddCartBtn') && state.activeProduct) {
        addToCart(state.activeProduct.id, state.detailSize, state.detailCondition);
        renderCart();
        openOverlay('cartDrawer');
        return;
      }

      // Cart controls
      const qtyBtn = e.target.closest('[data-qty-key]');
      if (qtyBtn) {
        updateCartQty(qtyBtn.dataset.qtyKey, Number(qtyBtn.dataset.qtyDelta));
        return;
      }
      const remBtn = e.target.closest('[data-remove-key]');
      if (remBtn) {
        removeCartItem(remBtn.dataset.removeKey);
        return;
      }
      if (e.target.closest('#startCheckoutBtn')) {
        openCheckout();
        return;
      }

      // Checkout controls
      const shipOpt = e.target.closest('[data-ship-tier]');
      if (shipOpt) {
        state.checkoutShipping = shipOpt.dataset.shipTier;
        renderCheckout();
        return;
      }
      const backBtn = e.target.closest('[data-co-back]');
      if (backBtn) {
        state.checkoutStep = Number(backBtn.dataset.coBack);
        renderCheckout();
        return;
      }
      const nextBtn = e.target.closest('[data-co-next]');
      if (nextBtn) {
        state.checkoutStep = Number(nextBtn.dataset.coNext);
        renderCheckout();
        return;
      }
      if (e.target.closest('#placeOrderBtn')) {
        const t = getCartTotals();
        const extraShip = state.checkoutShipping === 'express' ? 28 : state.checkoutShipping === 'instant' ? 45 : 0;
        const order = {
          id: `IV-${Math.floor(100000 + Math.random() * 899999)}`,
          date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          status: state.checkoutShipping === 'instant' ? 'Ready to Ship' : 'Inspecting',
          method:
            state.checkoutShipping === 'instant'
              ? 'Instant Ship'
              : state.checkoutShipping === 'express'
              ? 'Express Air'
              : 'Standard Verified',
          email: state.checkoutForm.email,
          items: state.cart.map((i) => ({
            nickname: getProduct(i.productId)?.nickname || 'Air Jordan 4',
            size: i.size,
            qty: i.qty,
            unitPrice: i.unitPrice,
          })),
          total: t.total + extraShip,
        };
        state.orders.unshift(order);
        state.cart = [];
        state.promoCode = '';
        saveJSON(STORAGE_KEYS.orders, state.orders);
        saveJSON(STORAGE_KEYS.cart, state.cart);
        saveJSON(STORAGE_KEYS.promo, '');
        updateBadges();
        renderCheckout(order);
        showToast(`Order ${order.id} confirmed!`, 'success');
        return;
      }
      if (e.target.closest('#viewOrdersAfterCheckout')) {
        renderOrders();
        openOverlay('ordersDrawer');
      }
    });

    // Dynamic Form Submissions & Sell inputs
    document.addEventListener('submit', (e) => {
      if (e.target.id === 'promoForm') {
        e.preventDefault();
        const code = document.getElementById('promoInput').value.trim().toUpperCase();
        if (code === 'FLIGHT10') {
          state.promoCode = code;
          saveJSON(STORAGE_KEYS.promo, code);
          showToast('Promo FLIGHT10 applied — 10% off!', 'success');
        } else if (!code) {
          state.promoCode = '';
          saveJSON(STORAGE_KEYS.promo, '');
          showToast('Promo code cleared');
        } else {
          showToast('Unknown code — try FLIGHT10');
        }
        renderCart();
      } else if (e.target.id === 'offerForm' && state.activeProduct) {
        e.preventDefault();
        const bid = Number(document.getElementById('offerInput').value) || 0;
        const ask = getSizePrice(state.activeProduct, state.detailSize, state.detailCondition);
        if (bid >= Math.round(ask * 0.9)) {
          const order = {
            id: `IV-BID-${Math.floor(1000 + Math.random() * 8999)}`,
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            status: 'Bid Accepted',
            method: 'Instant Match',
            email: 'collector@ivvault.demo',
            items: [
              {
                nickname: state.activeProduct.nickname,
                size: state.detailSize,
                qty: 1,
                unitPrice: bid,
              },
            ],
            total: bid + 18,
          };
          state.orders.unshift(order);
          saveJSON(STORAGE_KEYS.orders, state.orders);
          showToast(`Seller accepted your ${fmtUSD(bid)} bid! Check Orders.`, 'success');
        } else {
          showToast(`Bid of ${fmtUSD(bid)} placed! Try ≥ ${fmtUSD(Math.round(ask * 0.9))} for instant match.`);
        }
      } else if (e.target.id === 'checkoutStep1Form') {
        e.preventDefault();
        state.checkoutForm = {
          name: document.getElementById('coName').value.trim(),
          email: document.getElementById('coEmail').value.trim(),
          address: document.getElementById('coAddress').value.trim(),
          city: document.getElementById('coCity').value.trim(),
          postal: document.getElementById('coPostal').value.trim(),
          country: 'United States',
        };
        state.checkoutStep = 2;
        renderCheckout();
      } else if (e.target.id === 'sellForm') {
        e.preventDefault();
        const prod = getProduct(document.getElementById('sellProduct').value);
        const ask = Number(document.getElementById('sellAsk').value) || 0;
        const payout = Math.round(ask * 0.92);
        const listing = {
          id: `ASK-${Math.floor(10000 + Math.random() * 89999)}`,
          nickname: prod ? prod.nickname : 'Air Jordan 4',
          size: document.getElementById('sellSize').value,
          condition: document.getElementById('sellCondition').value,
          ask,
          payout,
        };
        state.listings.unshift(listing);
        saveJSON(STORAGE_KEYS.listings, state.listings);
        showToast(`Listed ${listing.nickname} (US ${listing.size}) for ${fmtUSD(ask)}`, 'success');
        renderOrders();
        openOverlay('ordersDrawer');
      }
    });

    document.addEventListener('change', (e) => {
      if (e.target.id === 'sellProduct') {
        const p = getProduct(e.target.value);
        const askEl = document.getElementById('sellAsk');
        if (p && askEl) {
          askEl.value = p.price;
          updateSellPayout();
        }
      }
    });

    document.addEventListener('input', (e) => {
      if (e.target.id === 'sellAsk') updateSellPayout();
    });
  }

  // ---------- Init ----------
  function init() {
    const metricEl = document.getElementById('metricVersions');
    if (metricEl) metricEl.textContent = PRODUCTS.length;
    renderTicker();
    renderSpotlight();
    startSpotlightCycle();
    renderEras();
    renderCategories();
    renderCatalog();
    updateBadges();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
