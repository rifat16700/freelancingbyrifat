// Template V3 Full Live Engine (Modern App-Style Layout over V1 Logic & Theme Variables)
// Dynamically injects template-v3.css ONLY when template=v3 is active.
// Reads Admin Mega Sale 3-product spotlight config, supports Load More, Return Policy link & EN/BN switch.

(function() {
    var state = {
        banners: [],
        cats: [],
        homeSects: [],
        publicPromos: [],
        activeCat: '',
        activeTab: 'for-you',
        searchQuery: '',
        visibleLimit: 12,
        flashInterval: null,
        boundLangListener: false
    };

    function tr(key, fallback) {
        return (window.RX_I18N && typeof window.RX_I18N.t === 'function') ? window.RX_I18N.t(key, fallback) : (fallback || key);
    }

    var IC = {
        bag: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>',
        flame: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path></svg>',
        tag: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>',
        sparkles: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"></path></svg>',
        grid: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>',
        refresh: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15-6.7L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-15 6.7L3 16"></path><path d="M8 16H3v5"></path></svg>',
        truck: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="1"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>',
        shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M9 12l2 2 4-4"></path></svg>',
        mapPin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>',
        bolt: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
        ticket: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"></path><path d="M13 5v2"></path><path d="M13 17v2"></path><path d="M13 11v2"></path></svg>',
        gift: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13"></path><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"></path><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"></path></svg>',
        star: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
        play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>',
        pkg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"></path><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"></path></svg>',
        folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
        cartPlus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>'
    };

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function ensureV3Css() {
        if (document.getElementById('v3ExactCss')) return;
        var lnk = document.createElement('link');
        lnk.id = 'v3ExactCss';
        lnk.rel = 'stylesheet';
        lnk.href = '/assets/css/template-v3.css?v=20261208';
        document.head.appendChild(lnk);
    }

    function getMegaSaleConfig() {
        var s = window.siteSettings || {};
        var aiCfg = s.ai_config || {};
        if (typeof aiCfg === 'string') {
            try { aiCfg = JSON.parse(aiCfg); } catch(e) { aiCfg = {}; }
        }
        var cfg = (aiCfg && aiCfg.megaSale) ? aiCfg.megaSale : {};
        return {
            enabled: cfg.enabled !== false,
            productIds: Array.isArray(cfg.productIds) ? cfg.productIds : [],
            title: String(cfg.title || '').trim(),
            subtitle: String(cfg.subtitle || '').trim()
        };
    }

    function pickMegaSaleThree(allProds, megaCfg) {
        if (!Array.isArray(allProds) || !allProds.length) return [];
        var usedIds = {};
        var slots = [null, null, null];

        // 1. Honor explicit Admin slot picks first
        [0, 1, 2].forEach(function(idx) {
            var targetId = String((megaCfg.productIds && megaCfg.productIds[idx]) || '').trim();
            if (!targetId) return;
            var match = allProds.find(function(p) { return String(p.id) === targetId; });
            if (match && !usedIds[String(match.id)]) {
                slots[idx] = match;
                usedIds[String(match.id)] = true;
            }
        });

        // 2. Auto-fill remaining slots with top discounted / featured products
        var pool = allProds.slice().sort(function(a, b) {
            var discA = Number(a.flash_sale_price || 0);
            var discB = Number(b.flash_sale_price || 0);
            if (discB !== discA) return discB - discA;
            return (Number(b.is_featured || 0) - Number(a.is_featured || 0));
        });
        for (var i = 0; i < 3; i++) {
            if (!slots[i]) {
                var nextP = pool.find(function(p) { return !usedIds[String(p.id)]; });
                if (nextP) {
                    slots[i] = nextP;
                    usedIds[String(nextP.id)] = true;
                }
            }
        }
        return slots.filter(Boolean);
    }

    function syncV3CartBadge() {
        var count = 0;
        if (typeof getCart === 'function') {
            getCart().forEach(function(i) { count += (i.quantity || 1); });
        }
        document.querySelectorAll('.cart-badge-v3').forEach(function(el) {
            el.textContent = count;
            el.style.display = count > 0 ? 'flex' : 'none';
        });
    }

    function v3ProductCardHtml(p) {
        var variants = p.variants || [];
        var rawImg = '';
        if (p.gallery_images && p.gallery_images.length) rawImg = p.gallery_images[0];
        else if (variants.length && (variants[0].imageUrl || variants[0].image)) rawImg = variants[0].imageUrl || variants[0].image;
        var img = (typeof window.getImgThumb === 'function') ? window.getImgThumb(rawImg) : rawImg;

        var basePrice = Number(p.base_price || 0);
        var flashDisc = Number(p.flash_sale_price || 0);
        var finalPrice = flashDisc > 0 ? Math.max(0, basePrice - flashDisc) : basePrice;
        var saleHtml = '';
        var badgeSaleHtml = '';
        if (flashDisc > 0) {
            saleHtml = '<span class="v3-old-price">৳' + basePrice + '</span>';
            var pct = basePrice > 0 ? Math.round((flashDisc / basePrice) * 100) : 0;
            badgeSaleHtml = '<span class="product-badge badge-sale">-৳' + flashDisc + ' (' + pct + '%)</span>';
        }
        var isNew = (Date.now() - new Date(p.created_at || 0).getTime()) < 7 * 24 * 3600 * 1000;

        var cleanAddLabel = String(tr('add_to_cart', 'Add to Cart')).replace(/^\+\s*/, '');
        return '<a href="/product?id=' + esc(p.id) + '" class="v3-card">' +
            '<div class="v3-card-img">' +
                (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div class="v3-card-empty">' + IC.bag + '</div>') +
                '<div class="product-badges">' +
                    badgeSaleHtml +
                    (isNew ? '<span class="product-badge badge-new">' + esc(tr('new_badge', 'NEW')) + '</span>' : '') +
                '</div>' +
            '</div>' +
            '<div class="v3-card-body">' +
                '<div class="v3-card-title">' + esc(p.name) + '</div>' +
                '<div class="v3-card-prices"><span class="v3-price">৳' + finalPrice + '</span>' + saleHtml + '</div>' +
                '<button type="button" class="v3-card-add" onclick="quickAddToCart(event, \'' + esc(p.id) + '\')">' + IC.cartPlus + '<span>' + esc(cleanAddLabel) + '</span></button>' +
            '</div>' +
        '</a>';
    }

    function getFilteredProducts() {
        var list = Array.isArray(window.allProducts) ? window.allProducts.slice() : [];
        if (state.activeCat) {
            list = list.filter(function(p) {
                var cids = p.category_ids || [];
                return cids.some(function(id) { return String(id) === String(state.activeCat); }) || String(p.category_id) === String(state.activeCat);
            });
        }
        if (state.searchQuery) {
            var q = state.searchQuery.toLowerCase();
            var rSet = state.remoteMatches && state.remoteMatches[q];
            list = list.filter(function(p) {
                return String(p.name || '').toLowerCase().includes(q) ||
                    String(p.sku || '').toLowerCase().includes(q) ||
                    String(p.tags || '').toLowerCase().includes(q) ||
                    String(p.slug || '').toLowerCase().includes(q) ||
                    Boolean(rSet && rSet[String(p.id)]);
            });
        }
        if (state.activeTab === 'best-price') {
            list.sort(function(a, b) {
                return (Number(a.base_price || 0) - Number(a.flash_sale_price || 0)) - (Number(b.base_price || 0) - Number(b.flash_sale_price || 0));
            });
        } else if (state.activeTab === 'new') {
            list.sort(function(a, b) {
                return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
            });
        } else if (state.activeTab === 'flash') {
            list = list.filter(function(p) { return Number(p.flash_sale_price || 0) > 0; });
        }
        return list;
    }

    function renderV3Grid() {
        var grid = document.getElementById('v3ProductsGrid');
        var countEl = document.getElementById('v3ProductCount');
        if (!grid) return;

        var prods = getFilteredProducts();
        var shown = prods.slice(0, state.visibleLimit);
        var remaining = prods.length - shown.length;

        if (countEl) {
            var clearBtn = (state.activeCat || state.searchQuery)
                ? ' · <button type="button" onclick="window.__v3ResetFilters()" style="border:0;background:none;color:var(--primary);font-weight:800;cursor:pointer;text-decoration:underline;">' + esc(tr('clear_filter', 'Show All')) + '</button>'
                : '';
            countEl.innerHTML = prods.length + ' ' + esc(tr('items_showing', 'items')) + clearBtn;
        }
        if (!prods.length) {
            grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:56px 16px;color:var(--v3-mute);font-weight:700;">' + esc(tr('no_products', 'No products found.')) + '</div>';
            return;
        }
        var loadMoreHtml = remaining > 0
            ? '<div class="rx-load-more-wrap"><button type="button" class="rx-load-more-btn" onclick="window.__v3LoadMore()">' + esc(tr('load_more', 'Load More Products')) + ' (' + remaining + ' ' + esc(tr('remaining', 'remaining')) + ')</button></div>'
            : '';
        grid.innerHTML = shown.map(v3ProductCardHtml).join('') + loadMoreHtml;
    }

    function buildTopHeaderHtml(storeName, logoMarkup, promosAllowed, trackAllowed, authHref, langSwitchHtml) {
        return '<div class="v3-top">' +
                '<a class="v3-logo notranslate" translate="no" href="/">' + logoMarkup + '</a>' +
                (promosAllowed ? '<a class="v3-tcoin" href="#v3FlashZone">' + IC.flame + '<span>' + esc(tr('offers', 'Offers')) + '</span></a>' : '<span style="margin-left:auto;"></span>') +
                langSwitchHtml +
            '</div>' +
            '<header class="v3-head">' +
                '<div class="v3-shell v3-head-in">' +
                    '<a class="v3-logo v3-dlogo notranslate" translate="no" href="/">' + logoMarkup + '</a>' +
                    '<div class="v3-sx-wrap">' +
                        '<form class="v3-search" onsubmit="event.preventDefault();window.__v3SearchSubmit();">' +
                            '<input type="text" id="v3SearchInput" value="' + esc(state.searchQuery) + '" placeholder="' + esc(tr('search_placeholder', 'Search products...')) + '" oninput="window.__v3LiveSearch(this.value)" autocomplete="off">' +
                            '<button type="submit" class="v3-sx-go"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg><span>' + esc(tr('search_btn', 'Search')) + '</span></button>' +
                        '</form>' +
                    '</div>' +
                    '<nav class="v3-dnav">' +
                        '<a class="on" href="/"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 11l9-8 9 8"></path><path d="M5 10v10h14V10"></path></svg><span>' + esc(tr('home', 'Home')) + '</span></a>' +
                        '<a href="/shop">' + IC.grid + '<span>' + esc(tr('shop', 'Shop')) + '</span></a>' +
                        (trackAllowed ? '<a href="/track">' + IC.pkg + '<span>' + esc(tr('track_order', 'Track')) + '</span></a>' : '') +
                        '<a href="/cart"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 8h14l-1 12H6L5 8z"></path><path d="M9 8a3 3 0 0 1 6 0"></path></svg><span>' + esc(tr('cart', 'Cart')) + '</span><span class="cart-badge-v3" style="display:none;">0</span></a>' +
                        '<a href="' + authHref + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"></path></svg><span>' + esc(tr('account', 'Account')) + '</span></a>' +
                    '</nav>' +
                    '<span class="v3-dlang">' + langSwitchHtml + '</span>' +
                '</div>' +
            '</header>';
    }

    function buildServiceStripHtml() {
        return '<div class="v3-sv-strip">' +
                '<div class="v3-sv-card"><span class="v3-sv-ic">' + IC.truck + '</span><div><b>' + esc(tr('fast_delivery', 'Fast Delivery')) + '</b><small>' + esc(tr('fast_delivery_sub', 'Nationwide parcel service')) + '</small></div></div>' +
                '<div class="v3-sv-card"><span class="v3-sv-ic">' + IC.shield + '</span><div><b>' + esc(tr('secure_payment', 'Secure Payment')) + '</b><small>' + esc(tr('secure_payment_sub', 'COD & verified checkout')) + '</small></div></div>' +
                '<a class="v3-sv-card" href="/return-policy"><span class="v3-sv-ic">' + IC.refresh + '</span><div><b>' + esc(tr('easy_return', 'Easy Return')) + '</b><small>' + esc(tr('easy_return_sub', 'Hassle-free return & exchange')) + '</small></div></a>' +
                '<a class="v3-sv-card" href="/track"><span class="v3-sv-ic">' + IC.mapPin + '</span><div><b>' + esc(tr('full_bd_delivery', 'Full Bangladesh Delivery')) + '</b><small>' + esc(tr('full_bd_delivery_sub', '64 districts doorstep parcel')) + '</small></div></a>' +
            '</div>';
    }

    function buildTrackerCardHtml(trackAllowed) {
        return '<div class="quick-track-card">' +
                '<div class="quick-track-head"><span class="quick-track-title" style="display:inline-flex;align-items:center;gap:6px;">' + IC.pkg + '<span>' + esc(trackAllowed ? tr('quick_tracker', 'Quick Order Tracker') : tr('shop', 'Shop')) + '</span></span><span class="quick-track-sub">' + esc(tr('live_status', 'Live status')) + '</span></div>' +
                (trackAllowed ?
                    '<form class="quick-track-form" onsubmit="quickTrackOrder(event)">' +
                        '<input type="text" class="quick-track-input" id="quickTrackId" placeholder="' + esc(tr('order_id_ph', 'Order ID')) + '" oninput="this.value=this.value.toUpperCase()">' +
                        '<input type="tel" class="quick-track-input" id="quickTrackPhone" placeholder="' + esc(tr('phone_ph', 'Phone (01...)')) + '">' +
                        '<button type="submit" class="quick-track-btn">' + esc(tr('track_btn', 'Track')) + ' <span class="qt-arrow">→</span></button>' +
                    '</form>' :
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><span style="font-size:12px;color:var(--v3-mute);">' + esc(tr('all_products', 'All Products')) + '</span><a href="/shop" class="quick-track-btn" style="text-decoration:none;">' + esc(tr('shop_now', 'Shop Now')) + ' →</a></div>') +
                '<div class="quick-trust-strip">' +
                    '<span class="quick-trust-item">' + IC.shield + '<span>' + esc(tr('cod', 'Cash on Delivery')) + '</span></span>' +
                    '<span class="quick-trust-item">' + IC.truck + '<span>' + esc(tr('fast_delivery', 'Fast Delivery')) + '</span></span>' +
                    '<span class="quick-trust-item">' + IC.refresh + '<span>' + esc(tr('easy_return', 'Easy Return')) + '</span></span>' +
                '</div>' +
            '</div>';
    }

    function buildMobileNavHtml(flashEnabled, trackAllowed, isLoggedIn, authHref) {
        return '<nav class="v3-mb-nav" aria-label="Mobile Navigation">' +
                '<a class="on" href="/"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-8 9 8"></path><path d="M5 10v10h14V10"></path></svg><span>' + esc(tr('home', 'Home')) + '</span></a>' +
                '<a href="/shop">' + IC.grid + '<span>' + esc(tr('categories', 'Categories')) + '</span></a>' +
                '<a href="#v3ProductsSection" class="v3-mb-center" onclick="window.__v3SelectTab(\'' + (flashEnabled ? 'flash' : 'best-price') + '\', true);return false;"><span class="v3-mb-orb">' + IC.bolt + '</span><span>' + esc(tr('deals', 'Deals')) + '</span></a>' +
                '<a href="/cart"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 8h14l-1 12H6L5 8z"></path><path d="M9 8a3 3 0 0 1 6 0"></path></svg><span>' + esc(tr('cart', 'Cart')) + '</span><span class="cart-badge-v3" style="display:none;">0</span></a>' +
                '<a href="' + (trackAllowed && !isLoggedIn ? '/track' : authHref) + '"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"></path></svg><span>' + esc(trackAllowed && !isLoggedIn ? tr('track_order', 'Track') : tr('account', 'Account')) + '</span></a>' +
            '</nav>';
    }

    function hideLegacyV1Nodes() {
        var oldV2 = document.getElementById('v2-theme-wrapper');
        if (oldV2) oldV2.remove();
        var nav = document.getElementById('mainNavbar');
        if (nav) nav.style.display = 'none';
        var main = document.querySelector('main');
        if (main) main.style.display = 'none';
        var mobileMenu = document.getElementById('mobileMenu');
        if (mobileMenu) mobileMenu.style.display = 'none';
        var oldMobileNav = document.querySelector('.mobile-bottom-nav');
        if (oldMobileNav) oldMobileNav.style.display = 'none';
    }

    function buildHeroAreaHtml() {
        var banners = state.banners || [];
        var promos = state.publicPromos || [];
        var promosAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('prm'));
        var trackAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('trk'));

        window.vaultPromosList = (promosAllowed && Array.isArray(promos)) ? promos.filter(function(p) { return p && p.code; }) : [];
        window.vaultPromoIdx = 0;

        var sliderHtml = '';
        if (banners.length > 0) {
            var slides = banners.map(function(b) {
                var rawLink = (b.link_url || '').trim();
                var linkData = null;
                if (rawLink.startsWith('{') && rawLink.endsWith('}')) {
                    try { linkData = JSON.parse(rawLink); } catch(e) {}
                }
                var fullUrl = linkData ? (linkData.url || '') : rawLink;
                var isArea = linkData && linkData.type === 'area';
                if (fullUrl && !fullUrl.startsWith('http') && !fullUrl.startsWith('/') && !fullUrl.startsWith('.')) {
                    fullUrl = 'https://' + fullUrl;
                }
                var inner = '<img src="' + esc(b.image_url) + '" alt="' + esc(b.title || '') + '" loading="eager" fetchpriority="high">';
                if (b.title || b.subtitle) {
                    inner += '<div class="v3-hero-cap">' +
                        (b.title ? '<h2>' + esc(b.title) + '</h2>' : '') +
                        (b.subtitle ? '<p>' + esc(b.subtitle) + '</p>' : '') +
                    '</div>';
                }
                if (isArea && fullUrl) {
                    inner += '<a href="' + esc(fullUrl) + '" style="position:absolute;top:' + linkData.y + '%;left:' + linkData.x + '%;width:' + linkData.w + '%;height:' + linkData.h + '%;z-index:20;display:block;"></a>';
                } else if (fullUrl) {
                    inner += '<a href="' + esc(fullUrl) + '" style="position:absolute;inset:0;z-index:20;display:block;"></a>';
                }
                return '<div class="v3-hero-slide slide">' + inner + '</div>';
            }).join('');

            var dots = banners.map(function(_, i) {
                return '<div class="dot' + (i === 0 ? ' active' : '') + '" onclick="goSlide(' + i + ')"></div>';
            }).join('');

            sliderHtml =
                '<div class="v3-hero-slider hero-slider">' +
                    '<div class="slider-track" id="sliderTrack">' + slides + '</div>' +
                    (banners.length > 1 ? '<button class="slider-btn slider-prev" onclick="prevSlide()">‹</button><button class="slider-btn slider-next" onclick="nextSlide()">›</button><div class="slider-dots">' + dots + '</div>' : '') +
                '</div>';
        } else {
            sliderHtml =
                '<div class="v3-hero-slider" style="display:flex;align-items:center;padding:28px;background:linear-gradient(135deg,var(--primary-dark,#680000),var(--primary,#8B1A1A));color:#fff;">' +
                    '<div><h2 style="font-size:26px;font-weight:900;margin-bottom:6px;">' + esc(tr('hero_fallback_title', 'Best Quality Products at Best Prices!')) + '</h2>' +
                    '<p style="font-size:14px;opacity:0.9;">' + esc(tr('hero_fallback_sub', 'Order directly with trusted nationwide Cash on Delivery.')) + '</p></div>' +
                '</div>';
        }

        var vaultHtml = '';
        if (window.vaultPromosList && window.vaultPromosList.length > 0) {
            var multiClass = window.vaultPromosList.length > 1 ? ' has-multi' : '';
            vaultHtml =
                '<div class="coupon-vault-card' + multiClass + '" id="couponVaultCard">' +
                    '<div class="vault-glow-orb"></div><div class="vault-sheen"></div>' +
                    (window.vaultPromosList.length > 1 ?
                        '<button type="button" class="vault-edge-arrow vault-edge-prev" onclick="prevVaultPromo()" aria-label="Prev">‹</button>' +
                        '<button type="button" class="vault-edge-arrow vault-edge-next" onclick="nextVaultPromo()" aria-label="Next">›</button>' : '') +
                    '<div class="vault-header">' +
                        '<span class="vault-live-badge"><span class="vault-live-dot"></span> ' + esc(tr('live_coupon_vault', 'Live Coupon Vault')) + '</span>' +
                        (window.vaultPromosList.length > 1 ?
                            '<div class="vault-nav"><span class="vault-counter" id="vaultCounter">1/' + window.vaultPromosList.length + '</span><button type="button" class="vault-nav-btn" onclick="prevVaultPromo()">‹</button><button type="button" class="vault-nav-btn" onclick="nextVaultPromo()">›</button></div>'
                            : '<span class="vault-counter">Active</span>') +
                    '</div>' +
                    '<div class="vault-stage" id="vaultStage"></div>' +
                    '<div class="vault-footer">' +
                        '<div style="display:flex;align-items:center;gap:10px;min-width:0;"><span class="coupon-code-pill" id="vaultCodeText">...</span>' + (window.vaultPromosList.length > 1 ? '<div class="vault-dots" id="vaultDots"></div>' : '') + '</div>' +
                        '<button type="button" class="coupon-copy-btn" id="vaultCopyBtn" onclick="copyVaultCoupon(this)">' + esc(tr('copy_code', 'Copy Code')) + '</button>' +
                    '</div>' +
                    (window.vaultPromosList.length > 1 ? '<div class="vault-progress-track"><div class="vault-progress-bar" id="vaultProgressBar"></div></div>' : '') +
                '</div>';
        } else {
            vaultHtml =
                '<div class="coupon-vault-card" id="couponVaultCard">' +
                    '<div class="vault-glow-orb"></div><div class="vault-sheen"></div>' +
                    '<div class="vault-header"><span class="vault-live-badge"><span class="vault-live-dot"></span> ' + esc(tr('vip_perks', 'VIP Store Perks')) + '</span><span class="vault-counter">Verified</span></div>' +
                    '<div class="vault-stage"><span class="vault-offer-tag">MEMBER PRIVILEGE</span><div class="vault-headline">' + esc(tr('mega_sale_live', 'Exclusive Deals Live')) + '</div><div class="vault-cond">' + esc(tr('cod_sub', 'Pay when you receive')) + '</div></div>' +
                    '<div class="vault-footer"><span style="font-size:12px;color:rgba(255,255,255,0.75);font-weight:600;">' + esc(tr('all_products', 'All Products')) + '</span><a href="/shop" class="coupon-copy-btn" style="text-decoration:none;display:inline-flex;align-items:center;">' + esc(tr('shop_now', 'Shop Now')) + ' →</a></div>' +
                '</div>';
        }

        var trackerHtml = buildTrackerCardHtml(trackAllowed);

        return '<div class="v3-hero-grid"><div>' + sliderHtml + '</div><aside class="v3-hero-side">' + vaultHtml + trackerHtml + '</aside></div>';
    }

    function renderV3Shell() {
        var wrap = document.getElementById('v3-theme-wrapper');
        if (!wrap) return;

        var sSettings = window.siteSettings || {};
        var storeName = sSettings.store_name || (typeof CONFIG !== 'undefined' ? CONFIG.STORE_NAME : 'Store') || 'Store';
        var logoUrl = sSettings.logo_url || '';
        var flashEnabled = !(typeof window.hasFeature === 'function' && !window.hasFeature('fls'));
        var trackAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('trk'));
        var promosAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('prm'));
        var isLoggedIn = Boolean(localStorage.getItem('user_token'));
        var authHref = isLoggedIn ? '/profile' : '/login';

        var logoMarkup = logoUrl
            ? '<img src="' + esc(logoUrl) + '" alt="' + esc(storeName) + '"><span>' + esc(storeName) + '</span>'
            : '<span class="v3-logo-ic">' + IC.bag + '</span><span>' + esc(storeName) + '</span>';

        var langSwitchHtml = (window.RX_I18N && window.RX_I18N.renderToggleButtonHtml)
            ? window.RX_I18N.renderToggleButtonHtml('')
            : '';

        // Full-Width Animated Offer Strip
        var promos = (promosAllowed && Array.isArray(state.publicPromos)) ? state.publicPromos.filter(function(p) { return p && p.code; }) : [];
        var firstPromo = promos[0] || null;
        var pCode = firstPromo ? String(firstPromo.code).toUpperCase() : '';
        var pInfo = (firstPromo && typeof window.formatVaultPromo === 'function') ? window.formatVaultPromo(firstPromo) : null;

        var offerStripHtml = '<div class="v3-oc-bar">';
        if (firstPromo) {
            offerStripHtml += '<button type="button" class="v3-oc-pill-coin" onclick="window.__v3QuickCopyPromo(\'' + esc(pCode) + '\', this)">' +
                '<span class="v3-oc-pill-ic">' + IC.ticket + '</span>' +
                '<span class="v3-oc-pill-tx"><b>' + esc(pCode) + ' · ' + esc(pInfo ? pInfo.headline : '') + '</b><small>' + esc(tr('copy_code', 'Copy Code')) + ' ›</small></span>' +
            '</button>';
        } else {
            offerStripHtml += '<a class="v3-oc-pill-coin" href="/shop" style="text-decoration:none;">' +
                '<span class="v3-oc-pill-ic">' + IC.gift + '</span>' +
                '<span class="v3-oc-pill-tx"><b>' + esc(tr('offers', 'Special Offers')) + '</b><small>' + esc(tr('shop_now', 'Shop Now')) + ' ›</small></span>' +
            '</a>';
        }
        var tiles = [
            { tab: 'flash', icon: IC.flame, label: tr('flash_deals', 'Flash Deals'), live: flashEnabled },
            { tab: 'best-price', icon: IC.tag, label: tr('best_price', 'Best Price') },
            { tab: 'new', icon: IC.sparkles, label: tr('new_arrivals', 'New Arrivals') },
            { href: '/shop', icon: IC.grid, label: tr('categories', 'Categories') },
            { href: '/return-policy', icon: IC.refresh, label: tr('return_policy', 'Return Policy') },
            { href: trackAllowed ? '/track' : '/shop', icon: IC.pkg, label: trackAllowed ? tr('track_order', 'Track Order') : tr('shop', 'Shop') }
        ];
        tiles.forEach(function(tl) {
            if (tl.tab) {
                offerStripHtml += '<button type="button" class="v3-oc-tile" onclick="window.__v3SelectTab(\'' + tl.tab + '\', true)">' +
                    '<span class="v3-oc-tile-ic">' + tl.icon + '</span>' +
                    (tl.live ? '<span class="v3-oc-live">' + esc(tr('live_badge', 'LIVE')) + '</span>' : '') +
                    '<small>' + esc(tl.label) + '</small></button>';
            } else {
                offerStripHtml += '<a class="v3-oc-tile" href="' + esc(tl.href) + '">' +
                    '<span class="v3-oc-tile-ic">' + tl.icon + '</span>' +
                    '<small>' + esc(tl.label) + '</small></a>';
            }
        });
        offerStripHtml += '</div>';

        // Admin-Controlled Mega Sale 3-Product Spotlight (strictly skips if disabled)
        var megaCfg = getMegaSaleConfig();
        var megaZoneHtml = '';
        var megaItems = [];
        if (megaCfg.enabled) {
            megaItems = pickMegaSaleThree(window.allProducts || [], megaCfg);
            if (megaItems.length > 0) {
                var cardsHtml = megaItems.map(function(mp, idx) {
                    var isCenter = (megaItems.length >= 2 && idx === 1);
                    var rawImg = (mp.gallery_images && mp.gallery_images[0]) ? mp.gallery_images[0] : ((mp.variants && mp.variants[0] && (mp.variants[0].imageUrl || mp.variants[0].image)) || '');
                    var mImg = (typeof window.getImgThumb === 'function') ? window.getImgThumb(rawImg) : rawImg;
                    var baseP = Number(mp.base_price || 0);
                    var disc = Number(mp.flash_sale_price || 0);
                    var finalP = disc > 0 ? Math.max(0, baseP - disc) : baseP;
                    var pct = (baseP > 0 && disc > 0) ? Math.round((disc / baseP) * 100) : 0;
                    var discLabel = pct > 0 ? ('-' + pct + '% ' + tr('save_badge', 'OFF')) : (disc > 0 ? ('-৳' + disc) : tr('mega_sale_badge', 'FEATURED'));

                    return '<a href="/product?id=' + esc(mp.id) + '" class="v3-mega-card' + (isCenter ? ' is-center' : '') + '">' +
                        '<div class="v3-mega-img">' +
                            (mImg ? '<img src="' + esc(mImg) + '" alt="' + esc(mp.name) + '" loading="lazy">' : '<span class="v3-card-empty">' + IC.bag + '</span>') +
                            '<span class="v3-mega-disc-pill">' + esc(discLabel) + '</span>' +
                            (isCenter ? '<span class="v3-mega-crown">TOP DEAL</span>' : '') +
                        '</div>' +
                        '<div class="v3-mega-foot">' +
                            '<div class="v3-mega-name">' + esc(mp.name) + '</div>' +
                            '<div class="v3-mega-price-row"><span class="v3-mega-price">৳' + finalP + '</span>' + (disc > 0 ? '<span class="v3-mega-old">৳' + baseP + '</span>' : '') + '</div>' +
                        '</div>' +
                    '</a>';
                }).join('');

                megaZoneHtml =
                    '<section class="v3-mega-zone" id="v3FlashZone">' +
                        '<div class="v3-mega-head">' +
                            '<div><div class="v3-mega-title">' + IC.bolt + '<span>' + esc(megaCfg.title || tr('mega_sale_live', 'Mega Sale Spotlight')) + '</span></div>' +
                            '<div class="v3-mega-sub">' + esc(megaCfg.subtitle || tr('mega_sale_sub', 'Limited-time savings on top picks')) + '</div></div>' +
                            '<span class="v3-mega-timer" id="v3FlashTimer">' + esc(tr('ends_in', 'Ends')) + ': --:--:--</span>' +
                        '</div>' +
                        '<div class="v3-mega-marquee-wrap"><span class="v3-mega-marquee">' + esc(megaCfg.title || tr('mega_sale_live', 'Mega Sale Live')) + ' &middot; ' + esc(tr('cod', 'Cash on Delivery')) + ' &middot; ' + esc(tr('fast_delivery', 'Fast Delivery')) + ' &middot; ' + esc(tr('easy_exchange', 'Easy Exchange')) + '</span></div>' +
                        '<div class="v3-mega-stage">' + cardsHtml + '</div>' +
                    '</section>';
            }
        }

        var cats = state.cats || [];
        var allProds = Array.isArray(window.allProducts) ? window.allProducts : [];
        var activeSects = (state.homeSects || []).filter(function(s) { return s && s.is_active !== false; })
            .slice().sort(function(a, b) { return Number(a.sort_order || 0) - Number(b.sort_order || 0); });

        var hasCustomFlash = activeSects.some(function(s) {
            return s.type === 'flash' || /flash|ফ্ল্যাশ/i.test(String(s.title || ''));
        });

        var flashPool = allProds.filter(function(p) { return Number(p.flash_sale_price || 0) > 0; });
        var defaultFlashHtml = '';
        if (flashEnabled && !hasCustomFlash && flashPool.length > 0) {
            defaultFlashHtml =
                '<section class="v3-flash-block" id="v3FlashSaleSection">' +
                    '<div class="v3-sec-head">' +
                        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                            '<h3>' + IC.bolt + '<span>' + esc(tr('flash_sale', 'Flash Sale')) + '</span></h3>' +
                            '<span class="v3-flash-pill" id="v3FlashSaleTimer">' + esc(tr('ends_in', 'Ends')) + ': --:--:--</span>' +
                        '</div>' +
                        '<a href="/shop?flash=1">' + esc(tr('view_all', 'View All')) + ' ›</a>' +
                    '</div>' +
                    '<div class="v3-grid">' + flashPool.slice(0, 5).map(v3ProductCardHtml).join('') + '</div>' +
                '</section>';
        }

        var homeSectsHtml = '';
        activeSects.forEach(function(sec) {
            var prods = [];
            var maxP = Number(sec.max_products || 10);
            if (sec.type === 'all_products') {
                prods = allProds.slice(0, maxP);
            } else if (sec.type === 'category' && sec.category_id) {
                prods = allProds.filter(function(p) {
                    var cids = p.category_ids || [];
                    return cids.some(function(id) { return String(id) === String(sec.category_id); }) || String(p.category_id) === String(sec.category_id);
                }).slice(0, maxP);
            } else if (sec.type === 'custom' && Array.isArray(sec.product_ids) && sec.product_ids.length) {
                prods = sec.product_ids.map(function(id) {
                    return allProds.find(function(p) { return String(p.id) === String(id); });
                }).filter(Boolean).slice(0, maxP);
            } else if (sec.type === 'flash') {
                prods = flashPool.slice(0, maxP);
            }
            if (!prods.length) return;

            var isFlashSec = sec.type === 'flash' || /flash|ফ্ল্যাশ/i.test(String(sec.title || ''));
            var viewHref = (sec.type === 'category' && sec.category_id)
                ? ('/shop?cat=' + esc(sec.category_id))
                : (sec.type === 'flash' ? '/shop?flash=1' : (sec.type === 'all_products' ? '/shop' : ''));
            homeSectsHtml +=
                '<section class="' + (isFlashSec ? 'v3-flash-block' : 'v3-section-block') + '">' +
                    '<div class="v3-sec-head">' +
                        '<h3>' + (isFlashSec ? IC.bolt : IC.sparkles) + '<span>' + esc(sec.title) + '</span></h3>' +
                        (viewHref ? '<a href="' + viewHref + '">' + esc(tr('view_all', 'View All')) + ' ›</a>' : '') +
                    '</div>' +
                    '<div class="v3-grid">' + prods.map(v3ProductCardHtml).join('') + '</div>' +
                '</section>';
        });

        // Interactive Visual Category Cards directly above Product Grid (clicking filters below grid cleanly)
        var catsHtml = '';
        if (cats.length > 0) {
            var totalAll = allProds.length;
            var cards = '<button type="button" class="v3-cat-card' + (state.activeCat === '' ? ' active' : '') + '" data-cat="" onclick="window.__v3FilterCat(\'\')">' +
                '<span class="v3-cat-ic">' + IC.grid + '</span>' +
                '<span class="v3-cat-name">' + esc(tr('all', 'All')) + '</span>' +
                (totalAll ? '<span class="v3-cat-cnt">' + totalAll + '</span>' : '') +
                '</button>' +
                cats.map(function(c) {
                    var icUrl = (c.icon_url || '').trim();
                    var icEl = icUrl.startsWith('<')
                        ? '<span class="v3-cat-ic">' + icUrl + '</span>'
                        : (icUrl ? '<span class="v3-cat-ic"><img src="' + esc(icUrl) + '" alt="" loading="lazy"></span>' : '<span class="v3-cat-ic">' + IC.folder + '</span>');
                    var cnt = allProds.filter(function(p) {
                        var cids = p.category_ids || [];
                        return cids.some(function(id) { return String(id) === String(c.id); }) || String(p.category_id) === String(c.id);
                    }).length;
                    var act = String(state.activeCat) === String(c.id) ? ' active' : '';
                    return '<button type="button" class="v3-cat-card' + act + '" data-cat="' + esc(c.id) + '" onclick="window.__v3FilterCat(\'' + esc(c.id) + '\')">' +
                        icEl +
                        '<span class="v3-cat-name">' + esc(c.name) + '</span>' +
                        (cnt ? '<span class="v3-cat-cnt">' + cnt + '</span>' : '') +
                        '</button>';
                }).join('');
            catsHtml =
                '<section class="v3-cat-panel" id="v3CatSection">' +
                    '<div class="v3-sec-head"><h3>' + IC.grid + '<span>' + esc(tr('explore_categories', tr('categories', 'Categories'))) + '</span></h3><a href="/shop">' + esc(tr('view_all', 'View All')) + ' ›</a></div>' +
                    '<div class="v3-cat-grid">' + cards + '</div>' +
                '</section>';
        }

        wrap.innerHTML =
            buildTopHeaderHtml(storeName, logoMarkup, promosAllowed, trackAllowed, authHref, langSwitchHtml) +

            '<div class="v3-shell">' +
                '<div class="v3-hero-wrap">' + buildHeroAreaHtml() + '</div>' +

                offerStripHtml +

                megaZoneHtml +

                buildServiceStripHtml() +

                defaultFlashHtml +

                homeSectsHtml +

                catsHtml +

                '<div class="v3-tabs-bar" id="v3ProductsSection">' +
                    '<div class="v3-tabs">' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'for-you' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'for-you\')">' + IC.play + '<span>' + esc(tr('for_you', 'For You')) + '</span></button>' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'best-price' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'best-price\')">' + IC.star + '<span>' + esc(tr('best_price', 'Best Price')) + '</span></button>' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'new' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'new\')">' + IC.sparkles + '<span>' + esc(tr('new_arrivals', 'New Arrivals')) + '</span></button>' +
                        (flashEnabled ? '<button type="button" class="v3-tab' + (state.activeTab === 'flash' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'flash\')">' + IC.bolt + '<span>' + esc(tr('flash_deals', 'Flash Deals')) + '</span></button>' : '') +
                        '<span class="v3-count-pill" id="v3ProductCount"></span>' +
                    '</div>' +
                '</div>' +

                '<section><div class="v3-grid" id="v3ProductsGrid"></div></section>' +
            '</div>' +

            buildMobileNavHtml(flashEnabled, trackAllowed, isLoggedIn, authHref);

        renderV3Grid();
        syncV3CartBadge();

        if (window.vaultPromosList && window.vaultPromosList.length > 0 && typeof renderVaultSlide === 'function') {
            renderVaultSlide();
            if (typeof startVaultRotation === 'function') startVaultRotation();
        }
        if ((state.banners || []).length > 1) {
            if (typeof startSlider === 'function') startSlider(state.banners.length);
            if (typeof initHeroSwipe === 'function') initHeroSwipe(state.banners.length);
        }

        if (state.flashInterval) clearInterval(state.flashInterval);
        var timerSrc = (megaItems && megaItems.length > 0) ? megaItems : flashPool;
        if (timerSrc && timerSrc.length > 0) {
            var endTime = timerSrc[0].flash_sale_end ? new Date(timerSrc[0].flash_sale_end) : new Date();
            if (!timerSrc[0].flash_sale_end) endTime.setHours(23, 59, 59);
            var tickMega = function() {
                var diff = endTime - Date.now();
                var textVal = '';
                if (diff <= 0) {
                    textVal = tr('ended', 'Ended!');
                } else {
                    var h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
                    var p2 = function(n) { return n < 10 ? '0' + n : n; };
                    textVal = tr('ends_in', 'Ends') + ': ' + p2(h) + ':' + p2(m) + ':' + p2(s);
                }
                var el = document.getElementById('v3FlashTimer');
                if (el) el.textContent = textVal;
                var el2 = document.getElementById('v3FlashSaleTimer');
                if (el2) el2.textContent = textVal;
            };
            tickMega();
            state.flashInterval = setInterval(tickMega, 1000);
        }

        var footer = document.getElementById('mainFooter');
        if (footer) {
            footer.style.display = '';
            wrap.appendChild(footer);
        }
        if (window.RX_I18N && typeof window.RX_I18N.applyV1Translations === 'function') {
            window.RX_I18N.applyV1Translations();
        }
    }

    window.__v3LoadMore = function() {
        state.visibleLimit += 12;
        renderV3Grid();
    };

    window.__v3SelectTab = function(tabId, shouldScroll) {
        state.activeTab = tabId || 'for-you';
        state.visibleLimit = 12;
        document.querySelectorAll('.v3-tab').forEach(function(btn) {
            var act = (btn.getAttribute('onclick') || '').indexOf("'" + state.activeTab + "'") !== -1;
            btn.classList.toggle('active', act);
        });
        renderV3Grid();
        if (shouldScroll) {
            var sec = document.getElementById('v3ProductsSection');
            if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    window.__v3FilterCat = function(catId) {
        state.activeCat = String(catId || '');
        state.visibleLimit = 12;
        document.querySelectorAll('.v3-cat-card, .v3-cat-chip').forEach(function(btn) {
            var dcat = btn.getAttribute('data-cat');
            var act = dcat !== null ? (dcat === state.activeCat) : ((btn.getAttribute('onclick') || '').indexOf("'" + state.activeCat + "'") !== -1);
            btn.classList.toggle('active', act);
        });
        renderV3Grid();
        var sec = document.getElementById('v3ProductsSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    var _v3SearchTimer = null;
    var _v3SearchAbort = null;

    window.__v3LiveSearch = function(val) {
        var raw = String(val || '').trim();
        var q = raw.toLowerCase();
        state.searchQuery = raw;
        state.visibleLimit = 12;
        renderV3Grid();

        clearTimeout(_v3SearchTimer);
        if (!q || q.length < 2) return;

        _v3SearchTimer = setTimeout(function() {
            var apiBase = (typeof CONFIG !== 'undefined' ? (CONFIG.PROXY_API_URL || CONFIG.HF_API_BASE || '') : '').replace(/\/+$/, '');
            if (!apiBase) return;
            if (_v3SearchAbort && typeof _v3SearchAbort.abort === 'function') {
                try { _v3SearchAbort.abort(); } catch (e) {}
            }
            _v3SearchAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            var sUrl = window.BRAND ? window.BRAND.api(apiBase + '/search-products?q=' + encodeURIComponent(raw)) : (apiBase + '/search-products?q=' + encodeURIComponent(raw));

            fetch(sUrl, _v3SearchAbort ? { signal: _v3SearchAbort.signal } : undefined)
                .then(function(r) { return r.json(); })
                .then(function(res) {
                    if (!res || !res.success || !Array.isArray(res.products)) return;
                    if (!state.remoteMatches) state.remoteMatches = {};
                    var idSet = state.remoteMatches[q] || {};
                    var curList = Array.isArray(window.allProducts) ? window.allProducts : [];
                    var existing = {};
                    curList.forEach(function(x) { existing[String(x.id)] = true; });
                    var fresh = [];
                    res.products.forEach(function(p) {
                        if (!p || !p.id) return;
                        idSet[String(p.id)] = true;
                        if (!existing[String(p.id)]) {
                            existing[String(p.id)] = true;
                            try { p.gallery_images = (typeof p.gallery_images === 'string' ? JSON.parse(p.gallery_images) : p.gallery_images) || []; } catch (e) { p.gallery_images = []; }
                            try { p.variants = (typeof p.variants === 'string' ? JSON.parse(p.variants) : p.variants) || []; } catch (e) { p.variants = []; }
                            if (!Array.isArray(p.category_ids)) p.category_ids = [];
                            if (p.category_id && !p.category_ids.some(function(c) { return String(c) === String(p.category_id); })) {
                                p.category_ids.push(String(p.category_id));
                            }
                            fresh.push(p);
                        }
                    });
                    state.remoteMatches[q] = idSet;
                    if (fresh.length > 0) {
                        window.allProducts = curList.concat(fresh);
                        if (window.BRAND && typeof window.BRAND.indexProducts === 'function') {
                            window.BRAND.indexProducts(fresh);
                        }
                    }
                    if (String(state.searchQuery || '').trim().toLowerCase() === q) {
                        renderV3Grid();
                    }
                })
                .catch(function() {});
        }, 260);
    };

    window.__v3SearchSubmit = function() {
        var el = document.getElementById('v3SearchInput');
        var q = el ? el.value.trim() : String(state.searchQuery || '').trim();
        if (q) {
            var url = '/shop?search=' + encodeURIComponent(q);
            window.location.href = (window.BRAND && window.BRAND.url) ? window.BRAND.url(url) : url;
            return;
        }
        state.searchQuery = '';
        state.visibleLimit = 12;
        renderV3Grid();
        var sec = document.getElementById('v3ProductsSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.__v3ResetFilters = function() {
        state.activeCat = '';
        state.searchQuery = '';
        state.activeTab = 'for-you';
        state.visibleLimit = 12;
        var el = document.getElementById('v3SearchInput');
        if (el) el.value = '';
        renderV3Shell();
    };

    window.__v3QuickCopyPromo = function(code, btnEl) {
        if (!code) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).catch(function() {});
        }
        if (typeof showCartToast === 'function') {
            showCartToast(code + ' ' + tr('copied', 'Copied!'));
        }
    };

    window.refreshV3Products = function() {
        if (!document.getElementById('v3-theme-wrapper')) return;
        renderV3Shell();
    };

    window.mountV3ShellInstant = function() {
        ensureV3Css();
        if (window.allProducts && window.allProducts.length > 0 && document.getElementById('v3-theme-wrapper')) return;
        hideLegacyV1Nodes();

        var wrap = document.getElementById('v3-theme-wrapper');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'v3-theme-wrapper';
            document.body.appendChild(wrap);
        }

        var storeName = (typeof CONFIG !== 'undefined' && CONFIG.STORE_NAME) ? CONFIG.STORE_NAME : 'Store';
        var logoMarkup = '<span class="v3-logo-ic">' + IC.bag + '</span><span>' + esc(storeName) + '</span>';
        var trackAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('trk'));
        var promosAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('prm'));
        var flashEnabled = !(typeof window.hasFeature === 'function' && !window.hasFeature('fls'));
        var isLoggedIn = Boolean(localStorage.getItem('user_token'));
        var authHref = isLoggedIn ? '/profile' : '/login';
        var langSwitchHtml = (window.RX_I18N && window.RX_I18N.renderToggleButtonHtml)
            ? window.RX_I18N.renderToggleButtonHtml('')
            : '';

        var catSkels = new Array(8).fill('<div class="v3-skel v3-skel-cat"></div>').join('');
        var prodSkels = new Array(8).fill('<div class="v3-skel v3-skel-card"></div>').join('');

        wrap.innerHTML =
            buildTopHeaderHtml(storeName, logoMarkup, promosAllowed, trackAllowed, authHref, langSwitchHtml) +
            '<div class="v3-shell">' +
                '<div class="v3-hero-wrap">' +
                    '<div class="v3-hero-grid">' +
                        '<div class="v3-skel v3-skel-hero"></div>' +
                        '<aside class="v3-hero-side"><div class="v3-skel v3-skel-vault"></div>' + buildTrackerCardHtml(trackAllowed) + '</aside>' +
                    '</div>' +
                '</div>' +
                buildServiceStripHtml() +
                '<section class="v3-cat-panel" id="v3CatSection">' +
                    '<div class="v3-sec-head"><h3>' + IC.grid + '<span>' + esc(tr('explore_categories', tr('categories', 'Categories'))) + '</span></h3><a href="/shop">' + esc(tr('view_all', 'View All')) + ' ›</a></div>' +
                    '<div style="display:flex;gap:10px;overflow:hidden;">' + catSkels + '</div>' +
                '</section>' +
                '<div class="v3-tabs-bar" id="v3ProductsSection">' +
                    '<div class="v3-tabs">' +
                        '<button type="button" class="v3-tab active">' + IC.play + '<span>' + esc(tr('for_you', 'For You')) + '</span></button>' +
                        '<button type="button" class="v3-tab">' + IC.star + '<span>' + esc(tr('best_price', 'Best Price')) + '</span></button>' +
                        '<button type="button" class="v3-tab">' + IC.sparkles + '<span>' + esc(tr('new_arrivals', 'New Arrivals')) + '</span></button>' +
                    '</div>' +
                '</div>' +
                '<section><div class="v3-grid" id="v3ProductsGrid">' + prodSkels + '</div></section>' +
            '</div>' +
            buildMobileNavHtml(flashEnabled, trackAllowed, isLoggedIn, authHref);

        syncV3CartBadge();
        var footer = document.getElementById('mainFooter');
        if (footer) {
            footer.style.display = '';
            wrap.appendChild(footer);
        }
    };

    window.initV3Theme = function(banners, cats, homeSects, publicPromos) {
        ensureV3Css();
        state.banners = banners || [];
        state.cats = cats || [];
        state.homeSects = homeSects || [];
        state.publicPromos = publicPromos || window.__publicPromos || [];
        state.visibleLimit = 12;
        if (Array.isArray(cats)) window.__heroCats = cats;

        hideLegacyV1Nodes();

        var wrap = document.getElementById('v3-theme-wrapper');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'v3-theme-wrapper';
            document.body.appendChild(wrap);
        }

        renderV3Shell();

        if (!state.boundLangListener) {
            state.boundLangListener = true;
            window.addEventListener('rx:langchange', function() {
                if (document.getElementById('v3-theme-wrapper')) {
                    renderV3Shell();
                }
            });
        }
    };

    document.addEventListener('DOMContentLoaded', function() {
        var qTpl = '';
        try { qTpl = (new URLSearchParams(window.location.search).get('template') || '').trim().toLowerCase(); } catch(e) {}
        var tv = qTpl || ((typeof CONFIG !== 'undefined' && CONFIG.TEMPLATE_VERSION) ? String(CONFIG.TEMPLATE_VERSION).trim().toLowerCase() : 'v1');
        if (tv === 'v3' || tv === '3') {
            window.mountV3ShellInstant();
        }
    });
})();
