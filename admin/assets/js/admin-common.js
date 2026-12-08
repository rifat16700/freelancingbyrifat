// ============================================================
// admin-common.js — Shared Admin Panel Logic
// Include on every admin page (after config.js + supabase-init.js)
// ============================================================

// Prevent search engines from indexing any admin pages
(function() {
    var meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow, noarchive, nosnippet';
})();

// ── Admin Light/Dark Theme + Dynamic BRAND_COLORS Engine (Before Paint) ──
(function() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    window.getAdminTheme = function() {
        var saved = '';
        try { saved = localStorage.getItem('fbr_admin_theme') || ''; } catch(e) {}
        if (saved === 'dark' || saved === 'light') return saved;
        return 'light';
    };
    window.applyAdminTheme = function(mode) {
        var m = (mode === 'dark') ? 'dark' : 'light';
        document.documentElement.setAttribute('data-admin-theme', m);
        try { localStorage.setItem('fbr_admin_theme', m); } catch(e) {}
        var btns = document.querySelectorAll('.js-admin-theme-btn');
        for (var i = 0; i < btns.length; i++) {
            btns[i].innerHTML = (m === 'dark') ? '☀️' : '🌙';
            btns[i].title = (m === 'dark') ? 'Switch to Light Mode' : 'Switch to Dark Mode';
        }
    };
    window.toggleAdminTheme = function() {
        window.applyAdminTheme(window.getAdminTheme() === 'dark' ? 'light' : 'dark');
    };
    window.applyAdminTheme(window.getAdminTheme());

    // Apply BRAND_COLORS from Cloudflare Env (CONFIG.BRAND_COLORS) dynamically on :root
    if (typeof CONFIG !== 'undefined' && CONFIG.BRAND_COLORS) {
        try {
            var rawBc = CONFIG.BRAND_COLORS;
            var bc = (typeof rawBc === 'object') ? rawBc : JSON.parse(String(rawBc).trim());
            if (bc && typeof bc === 'object') {
                var r = document.documentElement.style;
                if (bc.primary)       r.setProperty('--primary', bc.primary);
                if (bc.primary_light) r.setProperty('--primary-light', bc.primary_light);
                if (bc.primary_dark)  r.setProperty('--primary-dark', bc.primary_dark);
                else if (bc.primaryDark) r.setProperty('--primary-dark', bc.primaryDark);
            }
        } catch(e) {}
    }
})();

// ── Global Admin Fetch Wrapper: Proxy Routing + Auth Header + Browser Rate Limit ──
(function() {
    if (typeof window === 'undefined' || !window.fetch || window.__fbrAdminFetchPatched) return;
    window.__fbrAdminFetchPatched = true;
    var _origFetch = window.fetch.bind(window);
    var _recentWrites = {};

    var PROXY_ROUTES = [
        '/admin-login',
        '/verify-admin-otp',
        '/admin-logout',
        '/verify-token',
        '/master-security',
        '/staff',
        '/staff-logs',
        '/d1-query',
        '/admin-query',
        '/add-product',
        '/update-product',
        '/delete-product',
        '/update-order',
        '/delete-order',
        '/update-settings',
        '/brands',
        '/save-review',
        '/save-order',
        '/update-payment-status',
        '/clean-nulls'
    ];

    function getProxyRoutePath(urlPath) {
        if (!urlPath) return null;
        var clean = urlPath.startsWith('/api/') ? urlPath.slice(4) : urlPath;
        var basePath = clean.split('?')[0];
        if (PROXY_ROUTES.indexOf(basePath) !== -1) {
            return clean;
        }
        return null;
    }

    function getProxyBase() {
        var b = (typeof CONFIG !== 'undefined' && (CONFIG.PROXY_API_URL || CONFIG.HF_API_BASE)) || '';
        return String(b).trim().replace(/\/+$/, '');
    }

    window.fetch = async function(input, init) {
        var urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        var opts = init ? Object.assign({}, init) : {};
        var method = String(opts.method || (typeof input !== 'string' && input && input.method) || 'GET').toUpperCase();

        var proxyBase = getProxyBase();
        var isRelativeApi = urlStr.startsWith('/api/');
        var isProxyUrl = proxyBase && urlStr.startsWith(proxyBase + '/');
        var directRoute = !isRelativeApi && !isProxyUrl ? getProxyRoutePath(urlStr) : null;

        if (isRelativeApi || isProxyUrl || directRoute) {
            var relPath = isProxyUrl ? urlStr.slice(proxyBase.length) : urlStr;
            var strippedPath = relPath.startsWith('/api/') ? relPath.slice(4) : relPath;
            var cleanRel = strippedPath.split('?')[0];

            // Attach HMAC Admin Session Token automatically on every admin API call
            var token = localStorage.getItem('admin_token') || '';
            var hdrs = new Headers(opts.headers || (typeof input !== 'string' && input ? input.headers : undefined) || {});
            if (token && !hdrs.has('Authorization')) {
                hdrs.set('Authorization', 'Bearer ' + token);
            }
            opts.headers = hdrs;

            // Browser-level rate limiting against rapid accidental/automated duplicate writes (skip read queries)
            var isMutation = (method === 'POST' || method === 'PUT' || method === 'DELETE') &&
                cleanRel !== '/d1-query' &&
                cleanRel !== '/verify-token' &&
                cleanRel !== '/admin-login';
            if (isMutation && typeof opts.body === 'string' && opts.body.length < 4096) {
                var rlKey = cleanRel + ':' + opts.body.slice(0, 120);
                var now = Date.now();
                if (_recentWrites[rlKey] && (now - _recentWrites[rlKey]) < 350) {
                    return new Response(JSON.stringify({ success: false, error: 'Too many requests — please wait a moment.' }), {
                        status: 429,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
                _recentWrites[rlKey] = now;
            }

            // Route directly to AlwaysData WITHOUT /api/ prefix and WITHOUT hitting Cloudflare Functions!
            var matchedProxyPath = getProxyRoutePath(relPath);
            var targetUrl = urlStr;
            if (proxyBase && matchedProxyPath) {
                targetUrl = proxyBase + matchedProxyPath;
            }

            var res = await _origFetch(targetUrl, opts);

            // Auto-clear tampered/expired token on 401 from server
            if (res && res.status === 401 && cleanRel !== '/admin-login' && cleanRel !== '/verify-token') {
                localStorage.removeItem('admin_token');
                localStorage.removeItem('admin_token_exp');
                if (!window.location.pathname.endsWith('/admin/') && !window.location.pathname.endsWith('/admin/index.html')) {
                    window.location.href = 'index.html';
                }
            }
            return res;
        }

        return _origFetch(input, init);
    };
})();

// ── Sidebar HTML Template ────────────────────────────────────
var SIDEBAR_HTML = `
<div class="sidebar-overlay" id="sidebarOverlay" onclick="closeSidebar()"></div>
<aside class="admin-sidebar" id="adminSidebar">
    <div class="sidebar-header">
        <div class="sidebar-logo">
            <div class="logo-icon-box">🛍️</div>
            <div>
                <div class="logo-title" id="sidebarStoreName">Admin Panel</div>
                <div class="logo-sub">Control Center</div>
            </div>
        </div>
        <button class="sidebar-close-btn" onclick="closeSidebar()">✕</button>
    </div>

    <nav class="sidebar-nav">
        <div class="nav-section-label">Overview</div>
        <a href="dashboard.html" class="nav-item" data-page="dashboard">
            <span class="nav-icon">📊</span>
            <span>Dashboard</span>
        </a>
        <a href="insights.html" class="nav-item" data-page="insights">
            <span class="nav-icon">📈</span>
            <span>Insights</span>
            <span class="nav-badge new-tag">New</span>
        </a>

        <div class="nav-section-label">Sell</div>
        <a href="orders.html" class="nav-item" data-page="orders">
            <span class="nav-icon">📦</span>
            <span>Orders</span>
            <span class="nav-badge" id="pendingBadge" style="display:none;">0</span>
        </a>
        <a href="customers.html" class="nav-item" data-page="customers">
            <span class="nav-icon">👥</span>
            <span>Customers</span>
            <span class="nav-badge new-tag">New</span>
        </a>
        <a href="products.html" class="nav-item" data-page="products">
            <span class="nav-icon">🛍️</span>
            <span>Products</span>
        </a>
        <a href="categories.html" class="nav-item" data-page="categories">
            <span class="nav-icon">🏷️</span>
            <span>Categories</span>
        </a>
        <a href="brands.html" class="nav-item" data-page="brands">
            <span class="nav-icon">🏪</span>
            <span>Brands</span>
        </a>

        <div class="nav-section-label">Marketing</div>
        <a href="banners.html" class="nav-item" data-page="banners">
            <span class="nav-icon">🖼️</span>
            <span>Banners</span>
        </a>
        <a href="sections.html" class="nav-item" data-page="sections">
            <span class="nav-icon">🏠</span>
            <span>Homepage Sections</span>
        </a>
        <a href="promos.html" class="nav-item" data-page="promos">
            <span class="nav-icon">🎟️</span>
            <span>Promo Codes</span>
        </a>
        <a href="reviews.html" class="nav-item" data-page="reviews">
            <span class="nav-icon">⭐</span>
            <span>Reviews</span>
            <span class="nav-badge green" id="reviewBadge" style="display:none;">0</span>
        </a>
        <a href="tracking.html" class="nav-item" data-page="tracking">
            <span class="nav-icon">📡</span>
            <span>Tracking</span>
        </a>

        <div class="nav-section-label">Store Setup</div>
        <a href="delivery.html" class="nav-item" data-page="delivery">
            <span class="nav-icon">🚚</span>
            <span>Delivery Zones</span>
        </a>
        <a href="addons.html" class="nav-item" data-page="addons">
            <span class="nav-icon">✨</span>
            <span>Add-ons</span>
        </a>
        <a href="theme.html" class="nav-item" data-page="theme">
            <span class="nav-icon">🎨</span>
            <span>Theme Customizer</span>
        </a>
        <a href="settings.html" class="nav-item" data-page="settings">
            <span class="nav-icon">⚙️</span>
            <span>Settings</span>
        </a>

        <div class="nav-section-label">Tools</div>
        <a href="salary-slip.html" class="nav-item" data-page="salary-slip">
            <span class="nav-icon">🧾</span>
            <span>Salary Slip</span>
        </a>
        <a href="demo-id-card.html" class="nav-item" data-page="demo-id-card">
            <span class="nav-icon">🪪</span>
            <span>Demo ID Prop</span>
        </a>
        <a href="../fraud-chack.html" class="nav-item" data-page="fraud-check">
            <span class="nav-icon">🛡️</span>
            <span>Fraud Checker</span>
        </a>

        <div class="nav-section-label">System</div>
        <a href="staff.html" class="nav-item" data-page="staff" id="navStaffSecurity">
            <span class="nav-icon">🔐</span>
            <span>Staff & Security</span>
        </a>
        <a href="devtools.html" class="nav-item" data-page="devtools">
            <span class="nav-icon">🧰</span>
            <span>Developer Tools</span>
        </a>
        <a href="env-setup.html" class="nav-item" data-page="env-setup">
            <span class="nav-icon">📋</span>
            <span>ENV Setup</span>
        </a>
        <a href="../worker.html" class="nav-item" data-page="worker" target="_blank">
            <span class="nav-icon">⚡</span>
            <span>Worker Auth</span>
        </a>
    </nav>

    <div class="sidebar-footer">
        <div class="admin-user-box">
            <div class="user-avatar" id="userAvatar">A</div>
            <div style="min-width:0;flex:1;">
                <div class="user-email" id="adminUserEmail">Loading...</div>
                <div class="user-role" id="adminUserRole">Master Admin</div>
            </div>
        </div>
        <button class="logout-btn" onclick="adminLogout()">🚪 Logout</button>
    </div>
</aside>`;

// ── Toast & Command Palette HTML ─────────────────────────────
var TOAST_HTML = '<div class="toast-container" id="toastContainer"></div>';

var CMD_PALETTE_HTML = `
<div class="ui-cmd-overlay" id="adminCmdOverlay" onclick="if(event.target===this) closeAdminCmd()">
    <div class="ui-cmd-box">
        <div class="ui-cmd-input-row">
            <span>🔍</span>
            <input type="text" id="adminCmdInput" placeholder="Jump to any page (Orders, Products, Customers, Insights, Staff)..." oninput="renderAdminCmdItems(this.value)">
            <button type="button" class="modal-close" style="width:26px;height:26px;font-size:13px;" onclick="closeAdminCmd()">✕</button>
        </div>
        <div class="ui-cmd-list" id="adminCmdList"></div>
    </div>
</div>`;

window.openAdminCmd = function() {
    var ov = document.getElementById('adminCmdOverlay');
    if (!ov) return;
    ov.classList.add('show');
    var inp = document.getElementById('adminCmdInput');
    if (inp) { inp.value = ''; inp.focus(); }
    window.renderAdminCmdItems('');
};
window.closeAdminCmd = function() {
    var ov = document.getElementById('adminCmdOverlay');
    if (ov) ov.classList.remove('show');
};
window.renderAdminCmdItems = function(q) {
    var listEl = document.getElementById('adminCmdList');
    if (!listEl) return;
    var query = (q || '').toLowerCase().trim();
    var links = Array.from(document.querySelectorAll('.sidebar-nav .nav-item')).filter(function(el) {
        if (el.style.display === 'none') return false;
        var txt = (el.textContent || '').toLowerCase();
        var pg  = (el.getAttribute('data-page') || '').toLowerCase();
        return !query || txt.indexOf(query) !== -1 || pg.indexOf(query) !== -1;
    });
    var html = links.map(function(el) {
        var href = el.getAttribute('href') || '#';
        var icon = (el.querySelector('.nav-icon') && el.querySelector('.nav-icon').textContent) || '📄';
        var label = (el.querySelector('span:nth-child(2)') && el.querySelector('span:nth-child(2)').textContent) || el.textContent.trim();
        var targetAttr = el.getAttribute('target') ? ' target="_blank"' : '';
        return '<a class="ui-cmd-item" href="' + href + '"' + targetAttr + '><span>' + icon + '</span><span>' + label + '</span><small>' + href + '</small></a>';
    }).join('');
    html += '<button type="button" class="ui-cmd-item" onclick="toggleAdminTheme();closeAdminCmd();"><span>🌓</span><span>Toggle Light / Dark Mode</span><small>Theme</small></button>';
    listEl.innerHTML = html || '<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:13px;">No matching page found</div>';
};

function injectAdminHeaderQuickTools() {
    var header = document.querySelector('.admin-header');
    if (!header || header.querySelector('.adm-quick-tools')) return;
    var right = header.querySelector('.header-right');
    if (!right) {
        right = document.createElement('div');
        right.className = 'header-right';
        header.appendChild(right);
    }
    var tools = document.createElement('div');
    tools.className = 'adm-quick-tools';
    var isDark = window.getAdminTheme() === 'dark';
    tools.innerHTML =
        '<button type="button" class="adm-cmd-trigger" onclick="openAdminCmd()" title="Quick Jump (Ctrl+K)">🔍 <span>Quick search…</span> <kbd>Ctrl K</kbd></button>' +
        '<button type="button" class="adm-icon-btn js-admin-theme-btn" onclick="toggleAdminTheme()" title="' + (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') + '">' + (isDark ? '☀️' : '🌙') + '</button>' +
        '<a href="../index.html" target="_blank" class="adm-icon-btn" title="View Live Store">↗️</a>';
    right.appendChild(tools);
}

// ── Init: Inject sidebar + check auth ────────────────────────
function adminInit(activePage, onReady) {
    // Inject sidebar + overlay + toast + command palette into page
    document.body.insertAdjacentHTML('afterbegin', SIDEBAR_HTML);
    document.body.insertAdjacentHTML('beforeend', TOAST_HTML + CMD_PALETTE_HTML);
    injectAdminHeaderQuickTools();

    if (!window.__fbrCmdKeyBound) {
        window.__fbrCmdKeyBound = true;
        document.addEventListener('keydown', function(e) {
            if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
                e.preventDefault();
                var ov = document.getElementById('adminCmdOverlay');
                if (ov && ov.classList.contains('show')) closeAdminCmd();
                else openAdminCmd();
            } else if (e.key === 'Escape') {
                closeAdminCmd();
            }
        });
    }

    // ── Web3 / Appwrite localStorage session check ──
    var awWallet = localStorage.getItem('aw_admin_wallet');
    var awTs     = parseInt(localStorage.getItem('aw_admin_ts') || '0');
    var awValid  = awWallet && (Date.now() - awTs) < 86400000; // 24 hour

    // Legacy Web3 via sessionStorage (Supabase mode)
    var web3Verified = sessionStorage.getItem('web3_admin_verified') === 'true';
    var web3Wallet   = sessionStorage.getItem('web3_admin_wallet') || '';

    if (web3Verified && web3Wallet) {
        var shortAddr = web3Wallet.substring(0, 6) + '...' + web3Wallet.substring(web3Wallet.length - 4);
        var emailEl = document.getElementById('adminUserEmail');
        var avatarEl = document.getElementById('userAvatar');
        if (emailEl) emailEl.textContent = '🦊 ' + shortAddr;
        if (avatarEl) avatarEl.textContent = '⬡';

        if (activePage) {
            var items = document.querySelectorAll('.nav-item[data-page="' + activePage + '"]');
            for (var i = 0; i < items.length; i++) { items[i].classList.add('active'); }
        }
        loadSidebarStoreName();
        adminLoadBadges();
        if (typeof onReady === 'function') onReady();
        return;
    }

    if (CONFIG.DB_PROVIDER === 'appwrite' && awValid) {
        // Appwrite wallet-auth: localStorage token valid
        var shortAddr2 = awWallet.substring(0, 6) + '...' + awWallet.substring(awWallet.length - 4);
        var emailEl2 = document.getElementById('adminUserEmail');
        var avatarEl2 = document.getElementById('userAvatar');
        if (emailEl2) emailEl2.textContent = '🦊 ' + shortAddr2;
        if (avatarEl2) avatarEl2.textContent = '⬡';

        if (activePage) {
            var items2 = document.querySelectorAll('.nav-item[data-page="' + activePage + '"]');
            for (var j = 0; j < items2.length; j++) { items2[j].classList.add('active'); }
        }
        loadSidebarStoreName();
        adminLoadBadges();
        if (typeof onReady === 'function') onReady();
        return;
    }

    // ── Email/Google session check ────────────────────────────
    var sessionPromise;
    if (CONFIG.DB_PROVIDER === 'supabase') {
        sessionPromise = supabaseClient.auth.getSession().then(function(res) {
            return res.data && res.data.session ? res.data.session : null;
        });
    } else if (CONFIG.DB_PROVIDER === 'appwrite') {
        sessionPromise = appwriteAccount.getSession('current')
        .then(function(s) { return s; })
        .catch(function() { return null; });
    } else if (CONFIG.DB_PROVIDER === 'cf_db') {
        var token = localStorage.getItem('admin_token');
        var exp = parseInt(localStorage.getItem('admin_token_exp') || '0', 10);

        if (!token || (exp > 0 && Date.now() > exp)) {
            localStorage.removeItem('admin_token');
            localStorage.removeItem('admin_token_exp');
            sessionPromise = Promise.resolve(null);
        } else {
            // Mandatory Server-Side Session Token Verification (via Proxy first -> CF fallback)
            sessionPromise = fetch('/api/verify-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                body: JSON.stringify({})
            }).then(function(r) {
                if (r.status === 401 || r.status === 403) {
                    localStorage.removeItem('admin_token');
                    localStorage.removeItem('admin_token_exp');
                    return null;
                }
                return r.json().then(function(d) {
                    if (d && d.valid) return d.user || { user: 'admin' };
                    localStorage.removeItem('admin_token');
                    localStorage.removeItem('admin_token_exp');
                    return null;
                });
            }).catch(function() {
                // Offline/network fallback only when server is unreachable and local expiry is valid
                return (exp > 0 && Date.now() < exp) ? { user: 'admin', offline: true } : null;
            });
        }
    } else {
        sessionPromise = Promise.resolve(null);
    }

    sessionPromise.then(function(session) {
        if (!session) {
            window.location.href = 'index.html';
            return;
        }

        var email   = (session && session.sub) || localStorage.getItem('fbr_admin_email') || '';
        var role    = (session && session.role) || localStorage.getItem('fbr_admin_role') || 'master_admin';
        if (session && session.role) localStorage.setItem('fbr_admin_role', session.role);
        if (session && session.permissions !== undefined) {
            localStorage.setItem('fbr_admin_perms', JSON.stringify(session.permissions || {}));
        }
        var initial = email.charAt(0).toUpperCase() || 'A';
        var emailEl  = document.getElementById('adminUserEmail');
        var avatarEl = document.getElementById('userAvatar');
        var roleEl   = document.getElementById('adminUserRole');
        if (emailEl)  emailEl.textContent  = email || 'Admin';
        if (avatarEl) avatarEl.textContent = initial;
        if (roleEl)   roleEl.textContent   = (role === 'staff') ? 'Staff Account' : 'Master Admin';

        if (role === 'staff') {
            var permModules = ['orders', 'products', 'reviews', 'categories', 'promos', 'banners', 'sections', 'delivery', 'addons', 'brands', 'settings'];
            var pageToMod = function(p) {
                if (p === 'theme' || p === 'tracking') return 'settings';
                if (p === 'customers' || p === 'insights') return 'orders';
                return p;
            };
            var masterOnlyPages = ['staff', 'env-setup', 'worker', 'devtools'];

            document.querySelectorAll('.sidebar-nav .nav-item[data-page]').forEach(function(link) {
                var p = link.getAttribute('data-page');
                var mod = pageToMod(p);
                if (masterOnlyPages.indexOf(p) !== -1) {
                    link.style.display = 'none';
                } else if (permModules.indexOf(mod) !== -1 && !window.hasAdminPerm(mod, 'view')) {
                    link.style.display = 'none';
                }
            });

            var curMod = pageToMod(activePage || '');
            if (masterOnlyPages.indexOf(activePage) !== -1 || (permModules.indexOf(curMod) !== -1 && !window.hasAdminPerm(curMod, 'view'))) {
                var firstAllowed = 'dashboard.html';
                for (var mi = 0; mi < permModules.length; mi++) {
                    if (window.hasAdminPerm(permModules[mi], 'view')) {
                        firstAllowed = permModules[mi] + '.html';
                        break;
                    }
                }
                window.location.href = firstAllowed;
                return;
            }
        }

        if (activePage) {
            var items = document.querySelectorAll('.nav-item[data-page="' + activePage + '"]');
            for (var i = 0; i < items.length; i++) { items[i].classList.add('active'); }
        }

        loadSidebarStoreName();
        adminLoadBadges();
        window.loadAdminBrands().finally(function() {
            if (typeof onReady === 'function') onReady();
        });
    });
}

// ── Granular Role & Permission Helpers ────────────────────────
window.getAdminRole = function() {
    return localStorage.getItem('fbr_admin_role') || 'master_admin';
};
window.getAdminPerms = function() {
    try { return JSON.parse(localStorage.getItem('fbr_admin_perms') || '{}') || {}; }
    catch(e) { return {}; }
};
window.hasAdminPerm = function(mod, action) {
    if (window.getAdminRole() !== 'staff') return true;
    var act = action || 'view';
    var perms = window.getAdminPerms();
    if (Array.isArray(perms)) {
        if (perms.indexOf(mod) === -1) return false;
        if (mod === 'orders') return (act === 'view' || act === 'edit');
        return act !== 'delete';
    }
    if (perms && perms[mod] && typeof perms[mod] === 'object') {
        return !!perms[mod][act];
    }
    return false;
};


// ── Load sidebar store name ───────────────────────────────────
function loadSidebarStoreName() {
    if (CONFIG.DB_PROVIDER === 'supabase') {
        supabaseClient.from('settings').select('store_name').eq('id', 1).single()
        .then(function(r) {
            if (r.data && r.data.store_name) {
                var el = document.getElementById('sidebarStoreName');
                if (el) el.textContent = r.data.store_name;
            }
        });
    } else if (CONFIG.DB_PROVIDER === 'appwrite') {
        appwriteDatabases.getDocument(APP_DB, 'settings', 'main_settings')
        .then(function(doc) {
            if (doc.store_name) {
                var el = document.getElementById('sidebarStoreName');
                if (el) el.textContent = doc.store_name;
            }
        }).catch(function() {});
    } else if (CONFIG.DB_PROVIDER === 'cf_db') {
        // Store name is now fetched implicitly via cfDbBatchQuery on each page.
    }
}

// ── CF DB Batch Query Helper (Optimized for 1 Function Call) ──
window.cfDbBatchQuery = function(queries, isMultiple) {
    queries.push({ sql: "SELECT store_name FROM settings WHERE id = 1" });

    // 10s timeout — network hang হলে reject হবে, admin infinite loading এ আটকাবে না
    var timeoutPromise = new Promise(function(_, reject) {
        setTimeout(function() { reject(new Error('Request timeout (10s). Check Cloudflare Functions.')); }, 10000);
    });

    var fetchPromise = fetch("/api/d1-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queries: queries })
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
        if (d.success && d.result) {
            var storeRes = d.result.pop();
            if (storeRes && storeRes.results && storeRes.results.length) {
                var el = document.getElementById('sidebarStoreName');
                if (el) el.textContent = storeRes.results[0].store_name;
            }
            if (isMultiple) {
                return d.result.map(function(item) { return { success: true, result: [item] }; });
            } else {
                return { success: true, result: [d.result[0]] };
            }
        }
        var errStr = d.error || 'Batch query failed';
        if (errStr.includes('no such table') || errStr.includes('has no column')) {
            showSchemaModal(errStr);
        }
        throw new Error(errStr);
    });

    return Promise.race([fetchPromise, timeoutPromise]);
}

function showSchemaModal(errStr) {
    if (document.getElementById('schemaModal')) return;
    errStr = errStr || '';
    var tableName = null;
    var missingColumn = null;
    
    var m1 = errStr.match(/no such table:\s*"?([a-zA-Z0-9_]+)"?/i);
    if (m1) tableName = m1[1];
    else {
        var m2 = errStr.match(/table\s+"?([a-zA-Z0-9_]+)"?\s+has no column named\s+"?([a-zA-Z0-9_]+)"?/i);
        if (m2) {
            tableName = m2[1];
            missingColumn = m2[2];
        } else {
            // fallback for generic missing column without name
            var m3 = errStr.match(/table\s+"?([a-zA-Z0-9_]+)"?\s+has no column/i);
            if (m3) tableName = m3[1];
        }
    }

    var schemas = {
        products: "CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, base_price REAL DEFAULT 0, flash_sale_price REAL DEFAULT 0, flash_sale_end TEXT, variants TEXT DEFAULT '[]', gallery_images TEXT DEFAULT '[]', video_url TEXT, video_type TEXT DEFAULT 'auto', sku TEXT, is_active INTEGER DEFAULT 1, is_featured INTEGER DEFAULT 0, is_add_once INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        categories: "CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon_url TEXT, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        product_categories: "CREATE TABLE IF NOT EXISTS product_categories (product_id TEXT, category_id TEXT, PRIMARY KEY (product_id, category_id));",
        orders: "CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, customer_name TEXT, customer_phone TEXT, customer_email TEXT, division TEXT, district TEXT, upazila TEXT, address TEXT, cart_total REAL, delivery_charge REAL, discount REAL, subtotal REAL, addon_total REAL, promo_discount REAL, grand_total REAL, advance_payable REAL, final_total REAL, payment_method TEXT, payment_status TEXT DEFAULT 'Unpaid', payment_trx_id TEXT, payment_sender TEXT, status TEXT DEFAULT 'Pending', order_type TEXT DEFAULT 'delivery', items TEXT DEFAULT '[]', addons TEXT DEFAULT '[]', promo_code TEXT, transaction_id TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        addons: "CREATE TABLE IF NOT EXISTS addons (id TEXT PRIMARY KEY, name TEXT NOT NULL, price REAL DEFAULT 0, icon TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        promos: "CREATE TABLE IF NOT EXISTS promos (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, type TEXT DEFAULT 'public', discount REAL DEFAULT 0, disc_type TEXT DEFAULT 'flat', disc_val REAL DEFAULT 0, max_cap REAL, min_spend REAL, del_reward TEXT DEFAULT 'none', del_disc_amount REAL, del_disc_cap REAL, applicable_products TEXT DEFAULT '[]', applicable_categories TEXT DEFAULT '[]', applicable_districts TEXT DEFAULT '[]', applicable_payments TEXT DEFAULT '[]', is_active INTEGER DEFAULT 1, usage_limit INTEGER, expires_at TEXT, is_repeated_config INTEGER DEFAULT 0, rep_type TEXT DEFAULT 'flat', rep_value REAL, rep_cap REAL, rep_expiry_days INTEGER, rep_min_spend REAL, rep_del_reward TEXT DEFAULT 'none', created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        reviews: "CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, product_id TEXT NOT NULL, customer_name TEXT, customer_phone TEXT, rating INTEGER DEFAULT 5, review_text TEXT, review_image TEXT, is_approved INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        admins: "CREATE TABLE IF NOT EXISTS admins (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);\nINSERT INTO admins (id, email, password_hash) VALUES ('admin_1', 'admin@example.com', 'admin123');",
        delivery_zones: "CREATE TABLE IF NOT EXISTS delivery_zones (id TEXT PRIMARY KEY, zone_name TEXT NOT NULL, charge REAL DEFAULT 0, districts TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        settings: "CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY DEFAULT 1, store_name TEXT DEFAULT '', logo_url TEXT DEFAULT '', favicon_url TEXT DEFAULT '', footer_text TEXT DEFAULT '', whatsapp_number TEXT DEFAULT '', facebook_url TEXT DEFAULT '', instagram_url TEXT DEFAULT '', youtube_url TEXT DEFAULT '', bkash_number TEXT DEFAULT '', nagad_number TEXT DEFAULT '', binance_manual_uid TEXT DEFAULT '', gateway_api_key TEXT DEFAULT '', gateway_api_key_v2 TEXT DEFAULT '', gateway_version TEXT DEFAULT '', allow_cod INTEGER DEFAULT 1, enable_fun_checkbox INTEGER DEFAULT 1, allow_whatsapp_order INTEGER DEFAULT 1, allow_msg_order INTEGER DEFAULT 1, advance_amount REAL DEFAULT 0, advance_method TEXT DEFAULT '', telegram_main_bot TEXT DEFAULT '', telegram_main_chats TEXT DEFAULT '', telegram_draft_bot TEXT DEFAULT '', telegram_draft_chat TEXT DEFAULT '', messaging_apps TEXT DEFAULT '[]', allow_pickup INTEGER DEFAULT 0, store_address TEXT DEFAULT '', store_map_link TEXT DEFAULT '', pickup_bot_token TEXT DEFAULT '', pickup_chat_id TEXT DEFAULT '', binance_pay_uid TEXT DEFAULT '', binance_proxy_url TEXT DEFAULT '', binance_api_key TEXT DEFAULT '', binance_api_secret TEXT DEFAULT '', usd_to_bdt_rate REAL DEFAULT 120, verify_mode TEXT DEFAULT '', supabase_edge_url TEXT DEFAULT '', hf_api_url TEXT DEFAULT '', crypto_coins TEXT DEFAULT '[]', review_imgbb_key TEXT DEFAULT '', maintenance_mode INTEGER DEFAULT 0, maintenance_message TEXT DEFAULT '', currency TEXT DEFAULT '৳');\nINSERT INTO settings (id, store_name, currency) VALUES (1, 'Freelancing By Rifat', '৳');",
        home_sections: "CREATE TABLE IF NOT EXISTS home_sections (id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, category_id TEXT, product_ids TEXT, max_products INTEGER DEFAULT 0, data TEXT, display_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        devtools: "CREATE TABLE IF NOT EXISTS devtools (id TEXT PRIMARY KEY, key_name TEXT UNIQUE NOT NULL, value TEXT);",
        verified_payments: "CREATE TABLE IF NOT EXISTS verified_payments (id TEXT PRIMARY KEY, transaction_id TEXT UNIQUE NOT NULL, amount REAL, sender_number TEXT, status TEXT DEFAULT 'verified', created_at TEXT DEFAULT CURRENT_TIMESTAMP);",
        banners: "CREATE TABLE IF NOT EXISTS banners (id TEXT PRIMARY KEY, image_url TEXT NOT NULL, title TEXT, subtitle TEXT, link_url TEXT, is_active INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);"
    };

    var sql = '';
    var msg = '';

    if (tableName && missingColumn) {
        sql = "ALTER TABLE " + tableName + " ADD COLUMN " + missingColumn + " TEXT;";
        msg = 'It looks like your D1 Database table "<b>' + tableName + '</b>" is missing the "<b>' + missingColumn + '</b>" column. Please copy the SQL code below, go to your Cloudflare Dashboard -> D1 -> Console, paste it, and run it to fix this table.';
    } else if (tableName && schemas[tableName]) {
        var hasColumnMatch = errStr.match(/has no column/i);
        var alertMsg = hasColumnMatch ? "\n\n-- NOTE: Since you are missing a column, CREATE TABLE IF NOT EXISTS will NOT add the column if the table already exists. You must manually DROP the table first or use ALTER TABLE to add the specific missing column." : "";
        sql = schemas[tableName] + alertMsg;
        msg = 'It looks like your D1 Database table "<b>' + tableName + '</b>" is empty or missing columns. Please copy the SQL code below, go to your Cloudflare Dashboard -> D1 -> Console, paste it, and run it to fix this table.';
    } else {
        // Fallback to all
        for (var k in schemas) { sql += schemas[k] + "\n"; }
        msg = 'It looks like your D1 Database is empty. Please copy the SQL code below, go to your Cloudflare Dashboard -> D1 -> Console, paste it, and run it to create your tables.';
    }

    var div = document.createElement('div');
    div.id = 'schemaModal';
    div.style = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;';
    div.innerHTML = '<div style="background:#fff;border-radius:12px;width:100%;max-width:700px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 10px 30px rgba(0,0,0,0.5);">' +
        '<div style="padding:20px;border-bottom:1px solid #eee;display:flex;justify-content:space-between;align-items:center;">' +
            '<h2 style="margin:0;color:#e74c3c;font-size:20px;"><i data-lucide="alert-circle" style="vertical-align:middle;margin-right:8px;"></i>Database Tables Missing!</h2>' +
            '<button onclick="this.closest(\'#schemaModal\').remove()" style="background:none;border:none;font-size:24px;cursor:pointer;color:#999;">&times;</button>' +
        '</div>' +
        '<div style="padding:20px;overflow-y:auto;flex:1;">' +
            '<p style="margin-top:0;color:#333;font-size:15px;">' + msg + '</p>' +
            '<textarea id="schemaText" style="width:100%;height:250px;font-family:monospace;font-size:13px;padding:15px;border:1px solid #ddd;border-radius:8px;background:#f8f9fa;resize:none;" readonly>' + sql + '</textarea>' +
        '</div>' +
        '<div style="padding:20px;border-top:1px solid #eee;text-align:right;">' +
            '<button onclick="navigator.clipboard.writeText(document.getElementById(\'schemaText\').value);this.textContent=\'Copied!\';setTimeout(()=>this.textContent=\'Copy SQL Schema\',2000);" style="background:#2ecc71;color:#fff;border:none;padding:10px 20px;border-radius:8px;font-weight:bold;cursor:pointer;margin-right:10px;"><i data-lucide="copy" style="width:16px;height:16px;vertical-align:middle;margin-right:5px;"></i>Copy SQL Schema</button>' +
            '<button onclick="this.closest(\'#schemaModal\').remove()" style="background:#eee;color:#333;border:none;padding:10px 20px;border-radius:8px;font-weight:bold;cursor:pointer;">Close</button>' +
        '</div>' +
    '</div>';
    document.body.appendChild(div);
    if(typeof lucide !== 'undefined') lucide.createIcons();
}
// ── D1 Admin Query Helper (For cf_db write operations) ──────────
function d1AdminQuery(sql, params) {
    return fetch('/api/admin-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (localStorage.getItem('admin_token') || '') },
        body: JSON.stringify({ sql: sql, params: params || [] })
    }).then(function(r) { return r.json(); }).then(function(d) {
        if (!d.success) {
            var errStr = d.error || 'D1 Admin Query Failed';
            if (errStr.includes('no such table') || errStr.includes('has no column')) {
                showSchemaModal(errStr);
            }
            throw new Error(errStr);
        }
        return d;
    });
}

// ── Load sidebar badge counts ─────────────────────────────────
function adminLoadBadges() {
    // Pending orders
    if (CONFIG.DB_PROVIDER === 'supabase') {
        supabaseClient.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'Pending')
        .then(function(r) {
            var count = r.count || 0;
            var el = document.getElementById('pendingBadge');
            if (el && count > 0) { el.textContent = count; el.style.display = 'inline-flex'; }
        });
        supabaseClient.from('reviews').select('id', { count: 'exact', head: true }).eq('is_approved', false)
        .then(function(r) {
            var count = r.count || 0;
            var el = document.getElementById('reviewBadge');
            if (el && count > 0) { el.textContent = count; el.style.display = 'inline-flex'; }
        });
    } else if (CONFIG.DB_PROVIDER === 'appwrite') {
        appwriteDatabases.listDocuments(APP_DB, 'orders', [
            AppwriteQuery.equal('status', 'Pending'),
            AppwriteQuery.limit(1)
        ]).then(function(res) {
            var count = res.total || 0;
            var el = document.getElementById('pendingBadge');
            if (el && count > 0) { el.textContent = count; el.style.display = 'inline-flex'; }
        }).catch(function() {});
        appwriteDatabases.listDocuments(APP_DB, 'reviews', [
            AppwriteQuery.equal('is_approved', false),
            AppwriteQuery.limit(1)
        ]).then(function(res) {
            var count = res.total || 0;
            var el = document.getElementById('reviewBadge');
            if (el && count > 0) { el.textContent = count; el.style.display = 'inline-flex'; }
        }).catch(function() {});
    } else if (CONFIG.DB_PROVIDER === 'cf_db') {
        var badgeQueries = [];
        var hasOrd = (typeof window.hasAdminPerm !== 'function' || window.hasAdminPerm('orders', 'view'));
        if (hasOrd) badgeQueries.push({ sql: "SELECT COUNT(*) AS cnt FROM orders WHERE status = 'Pending'" });
        badgeQueries.push({ sql: "SELECT COUNT(*) AS cnt FROM reviews WHERE is_approved = 0" });
        fetch('/api/d1-query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ queries: badgeQueries })
        }).then(function(r) { return r.json(); }).then(function(d) {
            if (!d || !d.success || !Array.isArray(d.result)) return;
            var idx = 0;
            if (hasOrd) {
                var pCnt = (d.result[idx] && d.result[idx].results && d.result[idx].results[0] && Number(d.result[idx].results[0].cnt)) || 0;
                var pel = document.getElementById('pendingBadge');
                if (pel && pCnt > 0) { pel.textContent = pCnt; pel.style.display = 'inline-flex'; }
                idx++;
            }
            var rCnt = (d.result[idx] && d.result[idx].results && d.result[idx].results[0] && Number(d.result[idx].results[0].cnt)) || 0;
            var rel = document.getElementById('reviewBadge');
            if (rel && rCnt > 0) { rel.textContent = rCnt; rel.style.display = 'inline-flex'; }
        }).catch(function() {});
    }
}

// ── Logout ───────────────────────────────────────────────────
function adminLogout() {
    if (!confirm('লগআউট করবেন?')) return;

    sessionStorage.removeItem('web3_admin_verified');
    sessionStorage.removeItem('web3_admin_wallet');
    localStorage.removeItem('aw_admin_wallet');
    localStorage.removeItem('aw_admin_sig');
    localStorage.removeItem('aw_admin_ts');

    if (CONFIG.DB_PROVIDER === 'supabase') {
        supabaseClient.auth.signOut().then(function() {
            window.location.href = 'index.html';
        }).catch(function() {
            window.location.href = 'index.html';
        });
    } else if (CONFIG.DB_PROVIDER === 'appwrite') {
        appwriteAccount.deleteSession('current')
        .then(function() {
            window.location.href = 'index.html';
        }).catch(function() {
            window.location.href = 'index.html';
        });
    } else if (CONFIG.DB_PROVIDER === 'cf_db') {
        var curTok = localStorage.getItem('admin_token');
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_token_exp');
        localStorage.removeItem('fbr_admin_role');
        localStorage.removeItem('fbr_admin_perms');
        if (curTok) {
            fetch('/api/admin-logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + curTok },
                body: '{}'
            }).catch(function() {}).finally(function() {
                window.location.href = 'index.html';
            });
            return;
        }
        window.location.href = 'index.html';
    } else {
        window.location.href = 'index.html';
    }
}

// ── Sidebar Toggle (mobile) ──────────────────────────────────
function openSidebar() {
    var sidebar = document.getElementById('adminSidebar');
    var overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
}

function closeSidebar() {
    var sidebar = document.getElementById('adminSidebar');
    var overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('show');
    document.body.style.overflow = '';
}

// Close mobile sidebar with Escape key
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeSidebar();
});

// ── DB Error Helper HTML & Logic ─────────────────────────────
var DB_ERROR_HTML = `
<style>
.db-err-tabs { display: flex; gap: 8px; margin: 15px 0 10px; flex-wrap: wrap; }
.db-err-tab { padding: 6px 12px; font-size: 13px; background: #e0e0e0; border-radius: 6px; cursor: pointer; color: #333; font-weight: 600; transition: 0.2s; }
.db-err-tab.active { background: var(--primary, #8B1A1A); color: #fff; }
.db-err-content { display: none; padding: 12px; background: #f8f9fa; border-radius: 8px; border: 1px solid #ddd; text-align: left; }
.db-err-content.active { display: block; }
.db-err-sql { display: block; padding: 10px; background: #1e1e1e; color: #4af626; border-radius: 6px; font-family: monospace; font-size: 13px; margin: 10px 0; overflow-x: auto; }
</style>
<div class="modal-overlay" id="dbErrorModal" style="z-index:99999;">
    <div class="modal-box" style="max-width: 500px;">
        <div class="modal-header">
            <div class="modal-title" style="color:#d93025; font-size: 18px;">⚠️ Database Column Missing</div>
            <button class="modal-close" onclick="document.getElementById('dbErrorModal').classList.remove('show')">✕</button>
        </div>
        <p style="font-size:14px; color:#555; margin-bottom:10px; line-height:1.5;" id="dbErrorMsgText"></p>
        
        <div class="db-err-tabs">
            <div class="db-err-tab active" onclick="switchDbErrTab('d1', event)">Cloudflare D1</div>
            <div class="db-err-tab" onclick="switchDbErrTab('supabase', event)">Supabase</div>
            <div class="db-err-tab" onclick="switchDbErrTab('appwrite', event)">Appwrite</div>
        </div>
        
        <div id="dberr-d1" class="db-err-content active">
            <p style="font-size:13px; margin:0;">Run this SQL in your Cloudflare D1 console to add the column:</p>
            <code class="db-err-sql" id="sqlCodeD1"></code>
            <button class="btn btn-primary btn-sm" onclick="copyDbErrSql('sqlCodeD1')">📋 Copy SQL</button>
        </div>
        
        <div id="dberr-supabase" class="db-err-content">
            <p style="font-size:13px; margin:0;">Run this SQL in your Supabase SQL Editor:</p>
            <code class="db-err-sql" id="sqlCodeSupa"></code>
            <button class="btn btn-primary btn-sm" onclick="copyDbErrSql('sqlCodeSupa')">📋 Copy SQL</button>
        </div>
        
        <div id="dberr-appwrite" class="db-err-content">
            <p style="font-size:13px; font-weight:600; margin-bottom:8px;">Manual Steps for Appwrite:</p>
            <ol style="font-size:13px; padding-left:20px; line-height:1.6; margin:0;">
                <li>Go to Appwrite Console → <b>Databases</b></li>
                <li>Select your Database, then click on the relevant Collection.</li>
                <li>Go to the <b>Attributes</b> tab.</li>
                <li>Click <b>Create Attribute</b>.</li>
                <li>Add an attribute named <code style="background:#eee;padding:2px 4px;border-radius:4px;color:#d93025;font-weight:bold;" id="awColName"></code> (Type: String or depending on usage).</li>
            </ol>
        </div>
    </div>
</div>
`;

window.switchDbErrTab = function(tab, e) {
    document.querySelectorAll('.db-err-tab').forEach(function(el) { el.classList.remove('active'); });
    document.querySelectorAll('.db-err-content').forEach(function(el) { el.classList.remove('active'); });
    if(e && e.currentTarget) e.currentTarget.classList.add('active');
    var target = document.getElementById('dberr-' + tab);
    if(target) target.classList.add('active');
};

window.copyDbErrSql = function(id) {
    var txt = document.getElementById(id).innerText;
    navigator.clipboard.writeText(txt).then(function() {
        showToast('SQL Copied to clipboard!', 'success');
    });
};

function handleDbMissingColumnError(message) {
    if (typeof message !== 'string') return false;
    var colMatch = message.match(/no such column:\s*([a-zA-Z0-9_\.]+)/i) || 
                   message.match(/column "([a-zA-Z0-9_\.]+)"/i) || 
                   message.match(/find the '([a-zA-Z0-9_\.]+)' column/i);
                   
    if (!colMatch) return false;
    var colName = colMatch[1];
    if (colName.includes('.')) colName = colName.split('.')[1]; // e.g. "products.is_featured" -> "is_featured"
    
    var tableName = 'your_table_name';
    var tableMatch = message.match(/table ([a-zA-Z0-9_]+)/i) || message.match(/relation "([a-zA-Z0-9_]+)"/i);
    if (tableMatch) tableName = tableMatch[1];

    var sql = "ALTER TABLE " + tableName + " ADD COLUMN " + colName + " TEXT;";
    
    if (!document.getElementById('dbErrorModal')) {
        document.body.insertAdjacentHTML('beforeend', DB_ERROR_HTML);
    }
    
    var msgText = document.getElementById('dbErrorMsgText');
    if(msgText) msgText.innerText = "Error: " + message;
    
    var codeD1 = document.getElementById('sqlCodeD1');
    if(codeD1) codeD1.innerText = sql;
    
    var codeSupa = document.getElementById('sqlCodeSupa');
    if(codeSupa) codeSupa.innerText = sql;
    
    var awCol = document.getElementById('awColName');
    if(awCol) awCol.innerText = colName;
    
    var modal = document.getElementById('dbErrorModal');
    if(modal) modal.classList.add('show');
    
    return true;
}

// ── Toast Notifications ──────────────────────────────────────
var TOAST_ICONS = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

function showToast(message, type) {
    if (!type) type = 'info';
    
    // Intercept database missing column errors
    if (type === 'error' && handleDbMissingColumnError(message)) {
        // We still show the toast as a brief notification
    }

    var container = document.getElementById('toastContainer');
    if (!container) return;

    var toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<span class="toast-icon">' + TOAST_ICONS[type] + '</span><span>' + message + '</span>';
    container.appendChild(toast);

    setTimeout(function() {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(30px)';
        toast.style.transition = '0.3s ease';
        setTimeout(function() { toast.remove(); }, 300);
    }, 3500);
}

// ── Button Loading State ─────────────────────────────────────
function setBtnLoading(btn, isLoading, originalText) {
    if (isLoading) {
        btn.disabled = true;
        btn.dataset.ogText = btn.innerHTML;
        btn.innerHTML = '<span class="spinner spinner-sm" style="display:inline-block;margin-right:6px;"></span>Processing...';
    } else {
        btn.disabled = false;
        btn.innerHTML = originalText || btn.dataset.ogText || 'Save';
    }
}

// ── Format Helpers ───────────────────────────────────────────
function formatMoney(n) {
    return '৳' + (parseInt(n) || 0).toLocaleString('en-IN');
}

function formatDate(d) {
    if (!d) return '—';
    var date = new Date(d);
    return date.toLocaleString('en-BD', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function formatDateShort(d) {
    if (!d) return '—';
    var date = new Date(d);
    return date.toLocaleDateString('en-BD', { day: '2-digit', month: 'short', year: 'numeric' });
}

function genId() {
    return Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
}

function statusBadge(status) {
    var map = {
        'Pending':    'badge-pending',
        'Confirmed':  'badge-confirmed',
        'Processing': 'badge-confirmed',
        'Shipped':    'badge-shipped',
        'Delivered':  'badge-delivered',
        'Cancelled':  'badge-cancelled',
    };
    var cls = map[status] || 'badge-pending';
    return '<span class="badge ' + cls + '">' + (status || '∙') + '</span>';
}

function payBadge(status) {
    var map = { 'Paid': 'badge-paid', 'Unpaid': 'badge-unpaid', 'Advance Paid': 'badge-adv' };
    var cls = map[status] || 'badge-unpaid';
    return '<span class="badge ' + cls + '">' + (status || '—') + '</span>';
}

// ── Confirm Dialog ───────────────────────────────────────────
function adminConfirm(msg) {
    return confirm(msg || 'আপনি কি নিশ্চিত?');
}

// ── Safe JSON Parse ──────────────────────────────────────────
function safeJson(str, fallback) {
    if (fallback === undefined) fallback = [];
    try { return JSON.parse(str); } catch(e) { return fallback; }
}

// ── Lucide Icon Render (একবার load এ, MutationObserver নেই) ──────
// MutationObserver সরানো হয়েছে কারণ এটা infinite loop করছিল।
// পেজ load হলে একবার render করবে, তারপর modals/popups এর জন্য
// প্রতিটি পেজ নিজে lucide.createIcons() call করবে।
document.addEventListener('DOMContentLoaded', function() {
    // ── Global Safety Net: 12s পর লোডার আটকে থাকলে force-show করবে ──
    setTimeout(function() {
        var loader = document.getElementById('pageLoader');
        var main   = document.getElementById('adminMain');
        if (loader && loader.style.display !== 'none') {
            loader.style.display = 'none';
            if (main) main.style.display = 'flex';
            if (typeof showToast === 'function') {
                showToast('⚠️ Loading timeout! DB বা Network সমস্যা।', 'warning');
            }
        }
    }, 12000);
});

// Global helper: যেকোনো জায়গা থেকে lucide icons refresh করতে পারবে
window.refreshIcons = function() {
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons(); } catch(e) {}
    }
};

// ── Multi-Brand Admin Helpers ────────────────────────────────
window.ADMIN_BRANDS = [];

window.loadAdminBrands = function(force) {
    if (!force && window.ADMIN_BRANDS && window.ADMIN_BRANDS.length > 0) {
        window.refreshAllBrandSelects();
        return Promise.resolve(window.ADMIN_BRANDS);
    }
    if (typeof CONFIG === 'undefined' || CONFIG.DB_PROVIDER !== 'cf_db') {
        return Promise.resolve([]);
    }
    return fetch('/api/brands')
        .then(function(r) { return r.json(); })
        .then(function(d) {
            window.ADMIN_BRANDS = (d && d.success && Array.isArray(d.brands)) ? d.brands : [];
            window.refreshAllBrandSelects();
            return window.ADMIN_BRANDS;
        })
        .catch(function() {
            window.ADMIN_BRANDS = [];
            return [];
        });
};

window.populateBrandSelect = function(selectElOrId, selectedValue, opts) {
    var el = typeof selectElOrId === 'string' ? document.getElementById(selectElOrId) : selectElOrId;
    if (!el) return;
    opts = opts || {};
    var currentVal = selectedValue !== undefined ? (selectedValue || '') : (el.value || '');
    var html = '';
    if (opts.isFilter) {
        html += '<option value="all">🌐 All (Main Site + All Brands)</option>';
        html += '<option value="__main__">🏠 Main Site Only</option>';
    } else if (opts.isPromo) {
        html += '<option value="">🌐 All Brands + Main Site</option>';
    } else {
        html += '<option value="">🏠 Main Site (Default)</option>';
    }
    (window.ADMIN_BRANDS || []).forEach(function(b) {
        var statusSuffix = (b.is_active === 0 || b.is_active === false) ? ' [Inactive]' : '';
        html += '<option value="' + b.id + '">🏷️ ' + b.name + ' (/' + b.slug + '/)' + statusSuffix + '</option>';
    });
    el.innerHTML = html;
    el.value = currentVal;
    if (el.value !== currentVal && opts.isFilter) {
        el.value = 'all';
    }
};

window.refreshAllBrandSelects = function() {
    document.querySelectorAll('select[data-brand-select]').forEach(function(el) {
        window.populateBrandSelect(el, el.value, { isPromo: el.getAttribute('data-brand-select') === 'promo' });
    });
    document.querySelectorAll('select[data-brand-filter]').forEach(function(el) {
        window.populateBrandSelect(el, el.value || 'all', { isFilter: true });
    });
};

window.getAdminBrandObj = function(brandId) {
    if (!brandId) return null;
    var list = window.ADMIN_BRANDS || [];
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === brandId) return list[i];
    }
    return null;
};

window.getAdminBrandBadge = function(brandId, showOnMain, isPromo) {
    if (!brandId) {
        if (isPromo) {
            return '<span class="badge" style="background:#f0fdf4;color:#15803d;font-size:11px;font-weight:600;">🌐 All Stores</span>';
        }
        return '<span class="badge" style="background:#f1f5f9;color:#475569;font-size:11px;font-weight:600;">🏠 Main Site</span>';
    }
    var b = window.getAdminBrandObj(brandId);
    var label = b ? b.name : brandId;
    var slugAttr = b ? ' title="/' + b.slug + '/"' : '';
    var html = '<span class="badge"' + slugAttr + ' style="background:#eef2ff;color:#4f46e5;font-size:11px;font-weight:700;">🏷️ ' + label + '</span>';
    if (showOnMain === 1 || showOnMain === true) {
        html += ' <span class="badge" title="Also shown on Main Site" style="background:#ecfdf5;color:#059669;font-size:10px;font-weight:700;">+Main</span>';
    }
    return html;
};

window.matchesAdminBrandFilter = function(itemBrandId, filterVal, showOnMain) {
    if (!filterVal || filterVal === 'all') return true;
    if (filterVal === '__main__') {
        return !itemBrandId || showOnMain === 1 || showOnMain === true;
    }
    return itemBrandId === filterVal;
};

