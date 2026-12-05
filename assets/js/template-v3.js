// Template V3 Full Shell Engine (BadhonsWorld Mobile + Desktop Layout over V1 Core Logic)
// Relies on V1 globals: allProducts, siteSettings, getImgThumb, quickAddToCart, getCart, updateCartBadge,
// formatVaultPromo, renderVaultSlide, startVaultRotation, quickTrackOrder, startSlider, initHeroSwipe, window.RX_I18N.

(function() {
    var state = {
        banners: [],
        cats: [],
        homeSects: [],
        publicPromos: [],
        activeCat: '',
        activeTab: 'for-you',
        searchQuery: '',
        flashInterval: null,
        boundLangListener: false
    };

    function tr(key, fallback) {
        return (window.RX_I18N && typeof window.RX_I18N.t === 'function') ? window.RX_I18N.t(key, fallback) : (fallback || key);
    }

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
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
        var salePriceHtml = '';
        var badgeSaleHtml = '';
        if (flashDisc > 0) {
            salePriceHtml = '<span class="v3-old-price">৳' + basePrice + '</span>';
            var pct = basePrice > 0 ? Math.round((flashDisc / basePrice) * 100) : 0;
            badgeSaleHtml = '<span class="product-badge badge-sale">-৳' + flashDisc + ' (' + pct + '%)</span>';
        }
        var isNew = (Date.now() - new Date(p.created_at || 0).getTime()) < 7 * 24 * 3600 * 1000;

        return '<a href="/product?id=' + esc(p.id) + '" class="v3-card">' +
            '<div class="v3-card-img">' +
                (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div style="font-size:40px;opacity:0.35;">🛍️</div>') +
                '<div class="product-badges">' +
                    badgeSaleHtml +
                    (isNew ? '<span class="product-badge badge-new">' + esc(tr('new_badge', 'NEW')) + '</span>' : '') +
                '</div>' +
            '</div>' +
            '<div class="v3-card-body">' +
                '<div class="v3-card-title">' + esc(p.name) + '</div>' +
                '<div class="v3-card-prices">' +
                    '<span class="v3-price">৳' + finalPrice + '</span>' + salePriceHtml +
                '</div>' +
                '<button type="button" class="v3-card-add" onclick="quickAddToCart(event, \'' + esc(p.id) + '\')">' + esc(tr('add_to_cart', '+ Add to Cart')) + '</button>' +
            '</div>' +
        '</a>';
    }

    function getFilteredSortedProducts() {
        var list = Array.isArray(window.allProducts) ? window.allProducts.slice() : [];
        if (state.activeCat) {
            list = list.filter(function(p) {
                var cids = p.category_ids || [];
                return cids.some(function(id) { return String(id) === String(state.activeCat); }) || String(p.category_id) === String(state.activeCat);
            });
        }
        if (state.searchQuery) {
            var q = state.searchQuery.toLowerCase();
            list = list.filter(function(p) {
                return String(p.name || '').toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q);
            });
        }
        if (state.activeTab === 'best-price') {
            list.sort(function(a, b) {
                var pa = (Number(a.base_price || 0) - Number(a.flash_sale_price || 0));
                var pb = (Number(b.base_price || 0) - Number(b.flash_sale_price || 0));
                return pa - pb;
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

    function renderV3ProductGrid() {
        var grid = document.getElementById('v3ProductsGrid');
        var countEl = document.getElementById('v3ProductCount');
        if (!grid) return;

        var prods = getFilteredSortedProducts();
        if (countEl) {
            var clearBtn = state.activeCat || state.searchQuery
                ? ' · <button type="button" onclick="window.__v3ResetFilters()" style="border:0;background:none;color:var(--primary);font-weight:800;cursor:pointer;text-decoration:underline;">' + esc(tr('clear_filter', 'Show All')) + '</button>'
                : '';
            countEl.innerHTML = prods.length + ' ' + esc(tr('items_showing', 'items')) + clearBtn;
        }
        if (!prods.length) {
            grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:56px 16px;color:var(--v3-mute);font-weight:700;">' + esc(tr('no_products', 'No products found.')) + '</div>';
            return;
        }
        grid.innerHTML = prods.map(v3ProductCardHtml).join('');
    }

    function buildHeroAreaHtml() {
        var banners = state.banners || [];
        var publicPromos = state.publicPromos || [];
        var promosAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('prm'));
        var trackAllowed = !(typeof window.hasFeature === 'function' && !window.hasFeature('trk'));

        window.vaultPromosList = (promosAllowed && Array.isArray(publicPromos))
            ? publicPromos.filter(function(p) { return p && p.code; })
            : [];
        window.vaultPromoIdx = 0;

        var sliderHtml = '';
        if (banners.length > 0) {
            var slidesHtml = banners.map(function(b) {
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
                var inner = '<img src="' + esc(b.image_url) + '" alt="' + esc(b.title || '') + '" loading="lazy">';
                inner += '<div class="slide-content" style="pointer-events:none;">' +
                    (b.title ? '<div class="slide-headline">' + esc(b.title) + '</div>' : '') +
                    (b.subtitle ? '<div class="slide-sub">' + esc(b.subtitle) + '</div>' : '') +
                '</div>';
                if (isArea && fullUrl) {
                    inner += '<a href="' + esc(fullUrl) + '" style="position:absolute;top:' + linkData.y + '%;left:' + linkData.x + '%;width:' + linkData.w + '%;height:' + linkData.h + '%;z-index:20;display:block;"></a>';
                } else if (fullUrl) {
                    inner += '<a href="' + esc(fullUrl) + '" style="position:absolute;inset:0;z-index:20;display:block;"></a>';
                }
                return '<div class="slide" style="position:relative;">' + inner + '</div>';
            }).join('');

            var dotsHtml = banners.map(function(_, i) {
                return '<div class="dot' + (i === 0 ? ' active' : '') + '" onclick="goSlide(' + i + ')"></div>';
            }).join('');

            sliderHtml =
                '<div class="hero-slider">' +
                    '<div class="slider-track" id="sliderTrack">' + slidesHtml + '</div>' +
                    (banners.length > 1 ? '<button class="slider-btn slider-prev" onclick="prevSlide()">‹</button><button class="slider-btn slider-next" onclick="nextSlide()">›</button><div class="slider-dots">' + dotsHtml + '</div>' : '') +
                '</div>';
        } else {
            sliderHtml =
                '<div class="hero-slider" style="display:flex;align-items:center;padding:28px;background:linear-gradient(135deg,var(--primary-dark,#680000),var(--primary,#8B1A1A));color:#fff;">' +
                    '<div>' +
                        '<h1 style="font-size:28px;font-weight:900;line-height:1.2;margin-bottom:8px;">' + esc(tr('hero_fallback_title', 'Best Quality Products at Best Prices!')) + '</h1>' +
                        '<p style="font-size:14px;opacity:0.9;max-width:440px;">' + esc(tr('hero_fallback_sub', 'Order directly with trusted nationwide Cash on Delivery.')) + '</p>' +
                    '</div>' +
                '</div>';
        }

        var vaultHtml = '';
        if (window.vaultPromosList && window.vaultPromosList.length > 0) {
            var multiClass = window.vaultPromosList.length > 1 ? ' has-multi' : '';
            vaultHtml =
                '<div class="coupon-vault-card' + multiClass + '" id="couponVaultCard">' +
                    '<div class="vault-glow-orb"></div>' +
                    '<div class="vault-sheen"></div>' +
                    (window.vaultPromosList.length > 1 ?
                        '<button type="button" class="vault-edge-arrow vault-edge-prev" onclick="prevVaultPromo()" aria-label="Previous promo">‹</button>' +
                        '<button type="button" class="vault-edge-arrow vault-edge-next" onclick="nextVaultPromo()" aria-label="Next promo">›</button>' : '') +
                    '<div class="vault-header">' +
                        '<span class="vault-live-badge"><span class="vault-live-dot"></span> ' + esc(tr('live_coupon_vault', 'Live Coupon Vault')) + '</span>' +
                        (window.vaultPromosList.length > 1 ?
                            '<div class="vault-nav">' +
                                '<span class="vault-counter" id="vaultCounter">1/' + window.vaultPromosList.length + '</span>' +
                                '<button type="button" class="vault-nav-btn" onclick="prevVaultPromo()" aria-label="Previous promo">‹</button>' +
                                '<button type="button" class="vault-nav-btn" onclick="nextVaultPromo()" aria-label="Next promo">›</button>' +
                            '</div>' : '<span class="vault-counter">Active</span>') +
                    '</div>' +
                    '<div class="vault-stage" id="vaultStage"></div>' +
                    '<div class="vault-footer">' +
                        '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
                            '<span class="coupon-code-pill" id="vaultCodeText">...</span>' +
                            (window.vaultPromosList.length > 1 ? '<div class="vault-dots" id="vaultDots"></div>' : '') +
                        '</div>' +
                        '<button type="button" class="coupon-copy-btn" id="vaultCopyBtn" onclick="copyVaultCoupon(this)">' + esc(tr('copy_code', 'Copy Code')) + '</button>' +
                    '</div>' +
                    (window.vaultPromosList.length > 1 ? '<div class="vault-progress-track"><div class="vault-progress-bar" id="vaultProgressBar"></div></div>' : '') +
                '</div>';
        } else {
            vaultHtml =
                '<div class="coupon-vault-card" id="couponVaultCard">' +
                    '<div class="vault-glow-orb"></div>' +
                    '<div class="vault-sheen"></div>' +
                    '<div class="vault-header">' +
                        '<span class="vault-live-badge"><span class="vault-live-dot"></span> ' + esc(tr('vip_perks', 'VIP Store Perks')) + '</span>' +
                        '<span class="vault-counter">Verified</span>' +
                    '</div>' +
                    '<div class="vault-stage">' +
                        '<span class="vault-offer-tag">MEMBER PRIVILEGE</span>' +
                        '<div class="vault-headline">' + esc(tr('mega_sale_live', 'Exclusive Deals Live')) + '</div>' +
                        '<div class="vault-cond">' + esc(tr('cod_sub', 'Pay when you receive')) + '</div>' +
                    '</div>' +
                    '<div class="vault-footer">' +
                        '<span style="font-size:12px;color:rgba(255,255,255,0.75);font-weight:600;">' + esc(tr('all_products', 'All Products')) + '</span>' +
                        '<a href="/shop" class="coupon-copy-btn" style="text-decoration:none;display:inline-flex;align-items:center;">' + esc(tr('shop_now', 'Shop Now')) + ' →</a>' +
                    '</div>' +
                '</div>';
        }

        var trackerHtml =
            '<div class="quick-track-card">' +
                '<div class="quick-track-head">' +
                    '<span class="quick-track-title">' +
                        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--primary);"><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/></svg> ' +
                        esc(trackAllowed ? tr('quick_tracker', 'Quick Order Tracker') : tr('shop', 'Shop')) +
                    '</span>' +
                    '<span class="quick-track-sub">' + esc(tr('live_status', 'Live status')) + '</span>' +
                '</div>' +
                (trackAllowed ?
                    '<form class="quick-track-form" onsubmit="quickTrackOrder(event)">' +
                        '<input type="text" class="quick-track-input" id="quickTrackId" placeholder="' + esc(tr('order_id_ph', 'Order ID')) + '" oninput="this.value=this.value.toUpperCase()">' +
                        '<input type="tel" class="quick-track-input" id="quickTrackPhone" placeholder="' + esc(tr('phone_ph', 'Phone (01...)')) + '">' +
                        '<button type="submit" class="quick-track-btn">' + esc(tr('track_btn', 'Track')) + ' <span class="qt-arrow">→</span></button>' +
                    '</form>' :
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
                        '<span style="font-size:12px;color:var(--v3-mute);font-weight:600;">' + esc(tr('all_products', 'All Products')) + '</span>' +
                        '<a href="/shop" class="quick-track-btn" style="text-decoration:none;">' + esc(tr('shop_now', 'Shop Now')) + ' →</a>' +
                    '</div>'
                ) +
                '<div class="quick-trust-strip">' +
                    '<span class="quick-trust-item">🛡️ ' + esc(tr('cod', 'Cash on Delivery')) + '</span>' +
                    '<span class="quick-trust-item">🚚 ' + esc(tr('fast_delivery', 'Fast Delivery')) + '</span>' +
                    '<span class="quick-trust-item">🔄 ' + esc(tr('easy_return', 'Easy Return')) + '</span>' +
                '</div>' +
            '</div>';

        return '<div class="hero-desktop-grid">' + sliderHtml + '<aside class="hero-side-panel">' + vaultHtml + trackerHtml + '</aside></div>';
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
            : '<span style="font-size:20px;">🛍️</span><span>' + esc(storeName) + '</span>';

        var langSwitchHtml = (window.RX_I18N && window.RX_I18N.renderToggleButtonHtml)
            ? window.RX_I18N.renderToggleButtonHtml('')
            : '';

        // Offer pills row
        var firstPromoCode = (state.publicPromos && state.publicPromos[0] && state.publicPromos[0].code) ? String(state.publicPromos[0].code).toUpperCase() : '';
        var offerBubbles = '';
        if (promosAllowed && firstPromoCode) {
            offerBubbles += '<button type="button" class="v3-oc-coin" onclick="window.__v3QuickCopyPromo(\'' + esc(firstPromoCode) + '\')">' +
                '<span class="v3-oc-cimg">🎟️</span>' +
                '<span class="v3-oc-ct"><b>' + esc(firstPromoCode) + '</b><small>' + esc(tr('vouchers', 'Vouchers')) + '</small></span>' +
                '<span class="v3-oc-cgo">' + esc(tr('copy_code', 'Copy')) + ' ›</span>' +
            '</button>';
        }
        var quickActions = [
            flashEnabled ? { tab: 'flash', icon: '🔥', label: tr('flash_deals', 'Flash Deals'), live: true } : null,
            { tab: 'best-price', icon: '🏷️', label: tr('best_price', 'Best Price') },
            { tab: 'new', icon: '✨', label: tr('new_arrivals', 'New Arrivals') },
            { href: '/shop', icon: '🧭', label: tr('categories', 'Categories') },
            trackAllowed ? { href: '/track', icon: '📦', label: tr('track_order', 'Track Order') } : null
        ].filter(Boolean);

        quickActions.forEach(function(qa) {
            if (qa.tab) {
                offerBubbles += '<button type="button" class="v3-oc-b" onclick="window.__v3SelectTab(\'' + qa.tab + '\', true)">' +
                    '<span class="v3-oc-in">' + qa.icon + '</span>' +
                    (qa.live ? '<span class="v3-oc-live">' + esc(tr('live_badge', 'LIVE')) + '</span>' : '') +
                    '<small>' + esc(qa.label) + '</small></button>';
            } else {
                offerBubbles += '<a class="v3-oc-b" href="' + esc(qa.href) + '">' +
                    '<span class="v3-oc-in">' + qa.icon + '</span>' +
                    '<small>' + esc(qa.label) + '</small></a>';
            }
        });

        // Mega Sale / Flash Spotlight section
        var flashProds = flashEnabled ? (window.allProducts || []).filter(function(p) { return Number(p.flash_sale_price || 0) > 0; }) : [];
        var flashTilesHtml = '';
        if (flashProds.length > 0) {
            var featuredFlash = flashProds.filter(function(p) { return p.is_featured; });
            var showcaseFlash = (featuredFlash.length ? featuredFlash : flashProds).slice(0, 3);
            flashTilesHtml =
                '<section class="v3-zn" id="v3FlashZone">' +
                    '<div class="v3-zn-head">' +
                        '<div class="v3-zn-brand">' +
                            '<span class="v3-zn-badge">⚡ ' + esc(storeName) + '</span>' +
                            '<div>' +
                                '<div class="v3-zn-title">' + esc(tr('mega_sale_live', 'Mega Sale Live')) + '</div>' +
                                '<div style="font-size:11.5px;opacity:0.85;">' + esc(tr('mega_sale_sub', 'Limited-time savings on top picks')) + '</div>' +
                            '</div>' +
                        '</div>' +
                        '<span class="v3-zn-timer" id="v3FlashTimer">' + esc(tr('ends_in', 'Ends')) + ': --:--:--</span>' +
                    '</div>' +
                    '<div class="v3-zn-bar"><span class="v3-zn-marquee">⚡ ' + esc(tr('mega_sale_live', 'Mega Sale Live')) + ' • 💵 ' + esc(tr('cod', 'Cash on Delivery')) + ' • 🚚 ' + esc(tr('fast_delivery', 'Fast Delivery')) + ' • 🔄 ' + esc(tr('easy_exchange', 'Easy Exchange')) + '</span></div>' +
                    '<div class="v3-zn-tiles">' +
                        showcaseFlash.map(function(fp) {
                            var rawImg = (fp.gallery_images && fp.gallery_images[0]) ? fp.gallery_images[0] : ((fp.variants && fp.variants[0] && (fp.variants[0].imageUrl || fp.variants[0].image)) || '');
                            var fImg = (typeof window.getImgThumb === 'function') ? window.getImgThumb(rawImg) : rawImg;
                            var finalP = Math.max(0, Number(fp.base_price || 0) - Number(fp.flash_sale_price || 0));
                            var pct = Number(fp.base_price || 0) > 0 ? Math.round((Number(fp.flash_sale_price) / Number(fp.base_price)) * 100) : 0;
                            return '<a href="/product?id=' + esc(fp.id) + '" class="v3-zn-tile">' +
                                '<div class="v3-zn-im">' +
                                    (fImg ? '<img src="' + esc(fImg) + '" alt="' + esc(fp.name) + '" loading="lazy">' : '<span style="font-size:28px;">🛍️</span>') +
                                    (pct > 0 ? '<span class="v3-zn-disc">-' + pct + '%</span>' : '') +
                                '</div>' +
                                '<div class="v3-zn-lb"><span>' + esc(fp.name) + '</span><span class="v3-zn-price">৳' + finalP + '</span></div>' +
                            '</a>';
                        }).join('') +
                    '</div>' +
                '</section>';
        }

        // Category grid
        var cats = state.cats || [];
        var catGridHtml = '';
        if (cats.length > 0) {
            var catTiles = '<button type="button" class="v3-cg-i' + (state.activeCat === '' ? ' active' : '') + '" onclick="window.__v3FilterCat(\'\')">' +
                '<span class="v3-cg-ic">🌟</span><small>' + esc(tr('all', 'All')) + '</small></button>';
            catTiles += cats.map(function(c) {
                var iconUrl = (c.icon_url || '').trim();
                var ic = iconUrl.startsWith('<')
                    ? '<div style="width:24px;height:24px;display:flex;align-items:center;justify-content:center;">' + iconUrl + '</div>'
                    : (iconUrl ? '<img src="' + esc(iconUrl) + '" alt="' + esc(c.name) + '" loading="lazy">' : '📁');
                var isAct = String(state.activeCat) === String(c.id);
                return '<button type="button" class="v3-cg-i' + (isAct ? ' active' : '') + '" onclick="window.__v3FilterCat(\'' + esc(c.id) + '\')">' +
                    '<span class="v3-cg-ic">' + ic + '</span><small>' + esc(c.name) + '</small></button>';
            }).join('');

            catGridHtml =
                '<section class="v3-cg" id="v3CatSection">' +
                    '<div class="v3-sh">' +
                        '<span class="v3-sh-ic">🧭</span>' +
                        '<div class="v3-sh-tt"><h3>' + esc(tr('categories', 'Categories')) + '</h3><small>' + esc(tr('categories_sub', 'Browse what you need in one tap')) + '</small></div>' +
                        '<a class="v3-sh-all" href="/shop">' + esc(tr('view_all', 'View All')) + ' ›</a>' +
                    '</div>' +
                    '<div class="v3-cg-grid">' + catTiles + '</div>' +
                '</section>';
        }

        // Brands band (if multiple brands exist)
        var brandsHtml = '';
        var brandList = (window.BRAND && Array.isArray(window.BRAND.all)) ? window.BRAND.all.filter(function(b) { return b && b.is_active !== 0; }) : [];
        if (brandList.length > 1) {
            brandsHtml =
                '<section class="v3-bf-band">' +
                    '<div class="v3-bf-head"><h2>' + esc(tr('explore_brands', 'Explore Our Brands')) + '</h2><span class="v3-bf-vip">★ VIP</span></div>' +
                    '<div class="v3-bf-row">' +
                        brandList.map(function(b) {
                            var href = b.slug ? ('/?brand=' + encodeURIComponent(b.slug)) : '/';
                            return '<a class="v3-bf-item" href="' + esc(href) + '">' +
                                '<span class="v3-bf-ring"><span>' + (b.logo_url ? '<img src="' + esc(b.logo_url) + '" alt="' + esc(b.name) + '">' : esc(b.emoji || '🏪')) + '</span></span>' +
                                '<b>' + esc(b.name) + '</b></a>';
                        }).join('') +
                    '</div>' +
                '</section>';
        }

        wrap.innerHTML =
            // Mobile Top Header
            '<div class="v3-top">' +
                '<a class="v3-logo notranslate" translate="no" href="/">' + logoMarkup + '</a>' +
                (promosAllowed ? '<a class="v3-tcoin" href="#v3CatSection" onclick="window.__v3SelectTab(\'best-price\', true);return false;">🔥 ' + esc(tr('offers', 'Offers')) + '</a>' : '<span style="margin-left:auto;"></span>') +
                langSwitchHtml +
            '</div>' +

            // Sticky Unified Header (Search + Desktop Nav + Language Toggle)
            '<header class="v3-head">' +
                '<div class="v3-head-in">' +
                    '<a class="v3-logo v3-dlogo notranslate" translate="no" href="/">' + logoMarkup + '</a>' +
                    '<div class="v3-sx-wrap">' +
                        '<form class="v3-search" onsubmit="event.preventDefault();window.__v3SearchSubmit();">' +
                            '<input type="text" id="v3SearchInput" value="' + esc(state.searchQuery) + '" placeholder="' + esc(tr('search_placeholder', 'Search products...')) + '" oninput="window.__v3LiveSearch(this.value)" autocomplete="off">' +
                            '<button type="submit" class="v3-sx-go"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span>' + esc(tr('search_btn', 'Search')) + '</span></button>' +
                        '</form>' +
                    '</div>' +
                    '<nav class="v3-dnav">' +
                        '<a class="on" href="/"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg><span>' + esc(tr('home', 'Home')) + '</span></a>' +
                        '<a href="/shop"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>' + esc(tr('shop', 'Shop')) + '</span></a>' +
                        (trackAllowed ? '<a href="/track"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg><span>' + esc(tr('track_order', 'Track')) + '</span></a>' : '') +
                        '<a href="/cart"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg><span>' + esc(tr('cart', 'Cart')) + '</span><span class="cart-badge-v3" style="display:none;">0</span></a>' +
                        '<a href="' + authHref + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg><span>' + esc(tr('account', 'Account')) + '</span></a>' +
                    '</nav>' +
                    '<span class="v3-dlang">' + langSwitchHtml + '</span>' +
                '</div>' +
            '</header>' +

            '<div class="v3-in">' +
                '<section class="v3-hero-shell">' + buildHeroAreaHtml() + '</section>' +

                '<div class="v3-trust">' +
                    '<span>💳 ' + esc(tr('secure_payment', 'Secure Payment')) + '</span>' +
                    '<span>🚚 ' + esc(tr('fast_delivery', 'Fast Delivery')) + '</span>' +
                    '<span>🔄 ' + esc(tr('easy_exchange', 'Easy Exchange')) + '</span>' +
                '</div>' +

                '<section class="v3-oc-wrap"><div class="v3-oc-row">' + offerBubbles + '</div></section>' +

                flashTilesHtml +

                catGridHtml +

                '<section class="v3-sv">' +
                    '<div class="v3-sv-i"><span>💵</span><div><b>' + esc(tr('cod', 'Cash on Delivery')) + '</b><small>' + esc(tr('cod_sub', 'Pay when you receive')) + '</small></div></div>' +
                    '<div class="v3-sv-i"><span>🚚</span><div><b>' + esc(tr('fast_delivery', 'Fast Delivery')) + '</b><small>' + esc(tr('fast_delivery_sub', 'Nationwide parcel service')) + '</small></div></div>' +
                    '<div class="v3-sv-i"><span>🎥</span><div><b>' + esc(tr('easy_exchange', 'Easy Exchange')) + '</b><small>' + esc(tr('easy_exchange_sub', 'Keep unboxing video ready')) + '</small></div></div>' +
                    '<div class="v3-sv-i"><span>💬</span><div><b>' + esc(tr('chat_support', 'Chat Support')) + '</b><small>' + esc(tr('chat_support_sub', 'Message anytime for help')) + '</small></div></div>' +
                '</section>' +

                '<div class="v3-tabs-bar" id="v3ProductsSection">' +
                    '<div class="v3-tabs">' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'for-you' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'for-you\')">▶ ' + esc(tr('for_you', 'For You')) + '</button>' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'best-price' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'best-price\')">★ ' + esc(tr('best_price', 'Best Price')) + '</button>' +
                        '<button type="button" class="v3-tab' + (state.activeTab === 'new' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'new\')">✨ ' + esc(tr('new_arrivals', 'New Arrivals')) + '</button>' +
                        (flashEnabled ? '<button type="button" class="v3-tab' + (state.activeTab === 'flash' ? ' active' : '') + '" onclick="window.__v3SelectTab(\'flash\')">⚡ ' + esc(tr('flash_deals', 'Flash Deals')) + '</button>' : '') +
                        '<span class="v3-count-pill" id="v3ProductCount"></span>' +
                    '</div>' +
                '</div>' +

                '<section><div class="v3-grid" id="v3ProductsGrid"></div></section>' +

                brandsHtml +
            '</div>' +

            // Mobile Bottom Navigation
            '<nav class="v3-mb-nav" aria-label="Mobile Navigation">' +
                '<a class="on" href="/"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg><span>' + esc(tr('home', 'Home')) + '</span></a>' +
                '<a href="#v3CatSection"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>' + esc(tr('categories', 'Categories')) + '</span></a>' +
                '<a href="#v3ProductsSection" class="v3-mb-center" onclick="window.__v3SelectTab(\'' + (flashEnabled ? 'flash' : 'best-price') + '\', true);return false;"><span class="v3-mb-center-orb">🔥</span><span>' + esc(tr('deals', 'Deals')) + '</span></a>' +
                '<a href="/cart"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg><span>' + esc(tr('cart', 'Cart')) + '</span><span class="cart-badge-v3" style="display:none;">0</span></a>' +
                '<a href="' + (trackAllowed && !isLoggedIn ? '/track' : authHref) + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg><span>' + esc(trackAllowed && !isLoggedIn ? tr('track_order', 'Track') : tr('account', 'Account')) + '</span></a>' +
            '</nav>';

        renderV3ProductGrid();
        syncV3CartBadge();

        // Wire slider & Coupon Vault using V1 engines
        if (window.vaultPromosList && window.vaultPromosList.length > 0 && typeof renderVaultSlide === 'function') {
            renderVaultSlide();
            if (typeof startVaultRotation === 'function') startVaultRotation();
        }
        if ((state.banners || []).length > 1) {
            if (typeof startSlider === 'function') startSlider(state.banners.length);
            if (typeof initHeroSwipe === 'function') initHeroSwipe(state.banners.length);
        }

        // Start Flash Timer if zone present
        if (state.flashInterval) clearInterval(state.flashInterval);
        if (flashProds.length > 0) {
            var endTime = flashProds[0].flash_sale_end ? new Date(flashProds[0].flash_sale_end) : new Date();
            if (!flashProds[0].flash_sale_end) endTime.setHours(23, 59, 59);
            var updateV3Flash = function() {
                var el = document.getElementById('v3FlashTimer');
                if (!el) return;
                var diff = endTime - Date.now();
                if (diff <= 0) { el.textContent = tr('ended', 'Ended!'); return; }
                var h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
                var pad2 = function(n) { return n < 10 ? '0' + n : n; };
                el.textContent = tr('ends_in', 'Ends') + ': ' + pad2(h) + ':' + pad2(m) + ':' + pad2(s);
            };
            updateV3Flash();
            state.flashInterval = setInterval(updateV3Flash, 1000);
        }

        // Attach footer at bottom of V3 wrapper
        var footer = document.getElementById('mainFooter');
        if (footer) {
            footer.style.display = '';
            wrap.appendChild(footer);
        }
        if (window.RX_I18N && typeof window.RX_I18N.applyV1Translations === 'function') {
            window.RX_I18N.applyV1Translations();
        }
    }

    // Exposed interaction callbacks
    window.__v3SelectTab = function(tabId, shouldScroll) {
        state.activeTab = tabId || 'for-you';
        document.querySelectorAll('.v3-tab').forEach(function(btn) {
            var onClickStr = btn.getAttribute('onclick') || '';
            btn.classList.toggle('active', onClickStr.indexOf("'" + state.activeTab + "'") !== -1);
        });
        renderV3ProductGrid();
        if (shouldScroll) {
            var sec = document.getElementById('v3ProductsSection');
            if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    window.__v3FilterCat = function(catId) {
        state.activeCat = String(catId || '');
        document.querySelectorAll('.v3-cg-i').forEach(function(btn) {
            var oc = btn.getAttribute('onclick') || '';
            btn.classList.toggle('active', oc.indexOf("'" + state.activeCat + "'") !== -1);
        });
        renderV3ProductGrid();
        var sec = document.getElementById('v3ProductsSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.__v3LiveSearch = function(val) {
        state.searchQuery = String(val || '').trim();
        renderV3ProductGrid();
    };

    window.__v3SearchSubmit = function() {
        var el = document.getElementById('v3SearchInput');
        state.searchQuery = el ? el.value.trim() : '';
        renderV3ProductGrid();
        var sec = document.getElementById('v3ProductsSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.__v3ResetFilters = function() {
        state.activeCat = '';
        state.searchQuery = '';
        state.activeTab = 'for-you';
        var el = document.getElementById('v3SearchInput');
        if (el) el.value = '';
        renderV3Shell();
    };

    window.__v3QuickCopyPromo = function(code) {
        if (!code) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).catch(function() {});
        }
        if (typeof showCartToast === 'function') {
            showCartToast(code + ' ' + tr('copied', 'Copied!'));
        }
    };

    window.refreshV3Products = function() {
        var wrap = document.getElementById('v3-theme-wrapper');
        if (!wrap) return;
        renderV3ProductGrid();
    };

    window.initV3Theme = function(banners, cats, homeSects, publicPromos) {
        state.banners = banners || [];
        state.cats = cats || [];
        state.homeSects = homeSects || [];
        state.publicPromos = publicPromos || window.__publicPromos || [];
        if (Array.isArray(cats)) window.__heroCats = cats;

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
})();
