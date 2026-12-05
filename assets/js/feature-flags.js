(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RX_FEATURES = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FEATURE_CATALOG = [
    // 1. Core Catalog (6)
    { code: 'prd', name: 'Products Management', category: 'Core Catalog', desc: 'Create, edit, search, and manage storefront products.', scope: 'Both' },
    { code: 'var', name: 'Product Variants & SKU', category: 'Core Catalog', desc: 'Color, size, SKU, and per-variant extra pricing.', scope: 'Both' },
    { code: 'fls', name: 'Flash Sale Pricing', category: 'Core Catalog', desc: 'Time/promo discounted pricing & sale badges.', scope: 'Both' },
    { code: 'cat', name: 'Categories', category: 'Core Catalog', desc: 'Organize products into categories and filters.', scope: 'Both' },
    { code: 'mbr', name: 'Multi-Brand Sub-Stores', category: 'Core Catalog', desc: 'Separate brand storefronts managed from one admin.', scope: 'Both' },
    { code: 'low', name: 'Low Stock Alerts', category: 'Core Catalog', desc: 'Stock threshold alerts and notifications.', scope: 'Admin' },

    // 2. Storefront & Design (7)
    { code: 'bnr', name: 'Home Banners & Hotspots', category: 'Storefront & Design', desc: 'Homepage hero slider banners with clickable areas.', scope: 'Both' },
    { code: 'hsec', name: 'Dynamic Home Sections', category: 'Storefront & Design', desc: 'Custom product rows and category showcases on home.', scope: 'Both' },
    { code: 'tv2', name: 'Template v2 Layout', category: 'Storefront & Design', desc: 'Modern v2 storefront layout & hero switcher.', scope: 'Both' },
    { code: 'thm', name: 'Theme & Brand Colors', category: 'Storefront & Design', desc: 'Live brand color palette & CSS theme editor.', scope: 'Both' },
    { code: 'mnt', name: 'Maintenance Mode', category: 'Storefront & Design', desc: 'Put storefront in maintenance screen with custom message.', scope: 'Both' },
    { code: 'pkp', name: 'Store Pickup Mode', category: 'Storefront & Design', desc: 'Allow customers to pick up orders from store address.', scope: 'Both' },
    { code: 'acc', name: 'Customer Accounts & Profile', category: 'Storefront & Design', desc: 'Customer login, register, saved address & order history.', scope: 'Storefront' },

    // 3. Checkout & Conversion (6)
    { code: 'dz', name: '64-District Delivery Zones', category: 'Checkout & Conversion', desc: 'Shipping zones mapped to all 64 districts & charges.', scope: 'Both' },
    { code: 'adn', name: 'Checkout Add-ons', category: 'Checkout & Conversion', desc: 'Optional gift wrap or extra add-on items at checkout.', scope: 'Both' },
    { code: 'ado', name: 'Add-Once Upsells', category: 'Checkout & Conversion', desc: 'One-click upsell products inside checkout summary.', scope: 'Both' },
    { code: 'fun', name: 'COD Fun Promise Checkboxes', category: 'Checkout & Conversion', desc: 'Light-hearted promise checkboxes for COD orders.', scope: 'Both' },
    { code: 'wa', name: 'WhatsApp Direct Order', category: 'Checkout & Conversion', desc: 'Quick WhatsApp order button on product pages.', scope: 'Both' },
    { code: 'msg', name: '17 Messaging Apps Order', category: 'Checkout & Conversion', desc: 'Telegram, Messenger, Viber, IMO & social order channels.', scope: 'Both' },

    // 4. Payments & Crypto (8)
    { code: 'cod', name: 'Cash on Delivery (COD)', category: 'Payments & Crypto', desc: 'Standard cash on delivery payment option.', scope: 'Both' },
    { code: 'adv', name: 'Hybrid COD Advance Payment', category: 'Payments & Crypto', desc: 'Require partial advance (fixed or delivery charge) for COD.', scope: 'Both' },
    { code: 'mfs', name: 'Manual bKash & Nagad', category: 'Payments & Crypto', desc: 'Built-in manual bKash/Nagad numbers & TrxID submission.', scope: 'Both' },
    { code: 'cpm', name: 'Custom Payment Methods + ImgBB', category: 'Payments & Crypto', desc: 'Bank/wallet builder with flexible details, verify fields & screenshots.', scope: 'Both' },
    { code: 'ogw', name: 'Online Payment Gateway (v1/v2)', category: 'Payments & Crypto', desc: 'Automatic redirect payment gateway (bKash/Nagad/Card).', scope: 'Both' },
    { code: 'bnm', name: 'Manual Binance Pay UID', category: 'Payments & Crypto', desc: 'Accept manual USDT transfers via Binance UID.', scope: 'Both' },
    { code: 'cry', name: 'Auto Binance & Crypto QR', category: 'Payments & Crypto', desc: 'Binance API auto-verify and multi-network crypto QR wallets.', scope: 'Both' },
    { code: 'web3', name: 'Web3 WalletConnect / Reown', category: 'Payments & Crypto', desc: 'Direct BSC BEP-20 USDT wallet connection at checkout.', scope: 'Both' },

    // 5. Promos & Retention (4)
    { code: 'prm', name: 'Public & Private Promo Codes', category: 'Promos & Retention', desc: 'Flat/percent coupons with checkout verification.', scope: 'Both' },
    { code: 'ptg', name: 'Advanced Coupon Targeting', category: 'Promos & Retention', desc: 'Restrict coupons by product, category, district, payment & delivery cap.', scope: 'Both' },
    { code: 'rep', name: 'Repeat-Customer Phone Coupon', category: 'Promos & Retention', desc: 'Auto-create customer phone-number coupon when order is Delivered.', scope: 'Both' },
    { code: 'rev', name: 'Customer Reviews & ImgBB Photos', category: 'Promos & Retention', desc: 'Product ratings, photo reviews & admin moderation.', scope: 'Both' },

    // 6. AI Features (4)
    { code: 'aic', name: 'Product Page AI Chat', category: 'AI Features', desc: 'Floating AI shopping assistant on storefront & product pages.', scope: 'Both' },
    { code: 'aiv', name: 'Live AI Voice Call Mode', category: 'AI Features', desc: 'Real-time voice assistant shopping mode.', scope: 'Both' },
    { code: 'aio', name: 'Hold-to-Compare AI', category: 'AI Features', desc: 'Hold/select products for instant AI specification comparison.', scope: 'Both' },
    { code: 'aig', name: 'Admin AI Content Generator', category: 'AI Features', desc: 'Gemini AI copywriting & product description generator in admin.', scope: 'Admin' },

    // 7. Orders & Fulfillment (5)
    { code: 'ord', name: 'Orders Management', category: 'Orders & Fulfillment', desc: 'View, confirm, ship, cancel & update order statuses.', scope: 'Admin' },
    { code: 'spl', name: 'Multi-Brand Split Orders', category: 'Orders & Fulfillment', desc: 'Automatically split multi-brand carts into linked sub-orders.', scope: 'Both' },
    { code: 'inv', name: 'SVG Invoice & Parcel Slip', category: 'Orders & Fulfillment', desc: 'Printable branded invoice & courier parcel slip.', scope: 'Both' },
    { code: 'trk', name: 'Order & Courier Tracking', category: 'Orders & Fulfillment', desc: 'Public order tracking page with courier name & tracking URL.', scope: 'Both' },
    { code: 'frd', name: 'Fraud Checker Tool', category: 'Orders & Fulfillment', desc: 'Courier success/return ratio fraud check tool.', scope: 'Admin' },

    // 8. Analytics & SEO (5)
    { code: 'kpi', name: 'Dashboard KPIs', category: 'Analytics & SEO', desc: 'Overview revenue, orders, charts & pending alerts.', scope: 'Admin' },
    { code: 'ins', name: 'Business Insights Lab', category: 'Analytics & SEO', desc: '90+ deep analytics metrics & product/cohort insights.', scope: 'Admin' },
    { code: 'crm', name: 'Customer CRM & Segments', category: 'Analytics & SEO', desc: 'VIP, Loyal, Regular & At-Risk customer segmentation.', scope: 'Admin' },
    { code: 'pxl', name: 'Meta Pixel / GA4 / GTM / Clarity', category: 'Analytics & SEO', desc: 'Conversion tracking scripts & event firing.', scope: 'Both' },
    { code: 'seo', name: 'SEO Suite & XML Sitemap', category: 'Analytics & SEO', desc: 'Meta tags, OG images, GSC verification & sitemap export.', scope: 'Both' },

    // 9. Notifications & Team (3)
    { code: 'tg', name: 'Telegram Order/Draft/Pickup Bots', category: 'Notifications & Team', desc: 'Instant Telegram alerts for new orders, drafts & pickups.', scope: 'Admin' },
    { code: 't2f', name: 'Telegram 2FA Master Login', category: 'Notifications & Team', desc: 'OTP verification via Telegram for Master Admin login.', scope: 'Admin' },
    { code: 'stf', name: 'Staff Accounts & RBAC', category: 'Notifications & Team', desc: 'Manage staff roles, granular module permissions & logs.', scope: 'Admin' },

    // 10. Tools & Developer (4)
    { code: 'dev', name: 'Developer Tools & Audit Logs', category: 'Tools & Developer', desc: 'API debug log, D1 SQL tools, Env guide & audit trail.', scope: 'Admin' },
    { code: 'tsal', name: 'Salary Slip Generator', category: 'Tools & Developer', desc: 'Employee salary slip builder tool in System & Tools.', scope: 'Admin' },
    { code: 'tid', name: 'Demo ID Card Tool', category: 'Tools & Developer', desc: 'Employee ID card generator tool in System & Tools.', scope: 'Admin' },
    { code: 'wrk', name: 'Worker Auth Portal', category: 'Tools & Developer', desc: 'Worker verification portal link in System & Tools.', scope: 'Both' }
  ];

  var ALL_CODES = FEATURE_CATALOG.map(function (f) { return f.code; });
  var CODE_SET = {};
  ALL_CODES.forEach(function (c) { CODE_SET[c] = true; });

  var PKG_8K = ['prd', 'var', 'cat', 'bnr', 'hsec', 'dz', 'wa', 'cod', 'mfs', 'prm', 'ord', 'inv', 'kpi', 'seo', 'tg'];
  var PKG_12K = PKG_8K.concat(['fls', 'thm', 'acc', 'adn', 'ado', 'fun', 'adv', 'cpm', 'ptg', 'rep', 'rev', 'trk', 'pxl']);
  var PKG_16K = PKG_12K.concat(['low', 'tv2', 'mnt', 'pkp', 'msg', 'ogw', 'aic', 'aig', 'frd', 'ins', 'crm', 't2f', 'stf']);
  var PKG_20K = ALL_CODES.slice();

  var PACKAGES = {
    'pkg-8k': { id: 'pkg-8k', label: 'Starter (8k)', price: '8,000 BDT', codes: PKG_8K },
    'pkg-12k': { id: 'pkg-12k', label: 'Growth (12k)', price: '12,000 BDT', codes: PKG_12K },
    'pkg-16k': { id: 'pkg-16k', label: 'Pro (16k)', price: '16,000 BDT', codes: PKG_16K },
    'pkg-20k': { id: 'pkg-20k', label: 'Flagship (20k)', price: '20,000 BDT', codes: PKG_20K }
  };

  function makeMap(defaultVal) {
    var m = {};
    for (var i = 0; i < ALL_CODES.length; i++) m[ALL_CODES[i]] = !!defaultVal;
    return m;
  }

  function splitCodeList(str) {
    return String(str || '')
      .toLowerCase()
      .split(/[\s,;+|]+/)
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }

  function parseFeatureExpression(rawExpr) {
    var expr = String(rawExpr || '').trim().toLowerCase();
    var includes = [];
    var excludes = [];
    var unknownCodes = [];

    if (!expr || expr === 'all') {
      return {
        flags: makeMap(true),
        baseMode: 'all',
        includes: [],
        excludes: [],
        unknownCodes: []
      };
    }

    var remainder = expr;
    var inMatches = expr.match(/\bin-?\(([^)]*)\)/g) || [];
    inMatches.forEach(function (grp) {
      var inner = grp.replace(/^in-?\(|\)$/g, '');
      splitCodeList(inner).forEach(function (c) {
        if (CODE_SET[c]) {
          if (includes.indexOf(c) === -1) includes.push(c);
        } else {
          if (unknownCodes.indexOf(c) === -1) unknownCodes.push(c);
        }
      });
      remainder = remainder.replace(grp, ' ');
    });

    var exMatches = expr.match(/\bex-?\(([^)]*)\)/g) || [];
    exMatches.forEach(function (grp) {
      var inner = grp.replace(/^ex-?\(|\)$/g, '');
      splitCodeList(inner).forEach(function (c) {
        if (CODE_SET[c]) {
          if (excludes.indexOf(c) === -1) excludes.push(c);
        } else {
          if (unknownCodes.indexOf(c) === -1) unknownCodes.push(c);
        }
      });
      remainder = remainder.replace(grp, ' ');
    });

    var tokens = splitCodeList(remainder);
    var baseMode = null;
    tokens.forEach(function (tok) {
      if (tok === 'all' || PACKAGES[tok]) {
        baseMode = tok;
      } else if (CODE_SET[tok]) {
        if (includes.indexOf(tok) === -1) includes.push(tok);
      } else {
        if (unknownCodes.indexOf(tok) === -1) unknownCodes.push(tok);
      }
    });

    var flags;
    if (baseMode === 'all') {
      flags = makeMap(true);
    } else if (baseMode && PACKAGES[baseMode]) {
      flags = makeMap(false);
      PACKAGES[baseMode].codes.forEach(function (c) { flags[c] = true; });
    } else if (inMatches.length > 0 || includes.length > 0) {
      flags = makeMap(false);
      baseMode = 'custom';
    } else {
      // Only ex-(...) provided without in-() or pkg-* -> start from all enabled
      flags = makeMap(true);
      baseMode = 'all';
    }

    includes.forEach(function (c) { flags[c] = true; });
    excludes.forEach(function (c) { flags[c] = false; });

    return {
      flags: flags,
      baseMode: baseMode || 'custom',
      includes: includes,
      excludes: excludes,
      unknownCodes: unknownCodes
    };
  }

  function generateFeatureExpression(flags, baseMode) {
    var mode = (baseMode || 'custom').toLowerCase();
    var f = flags || makeMap(true);

    if (mode === 'custom') {
      var onList = ALL_CODES.filter(function (c) { return !!f[c]; });
      return 'in-(' + onList.join(',') + ')';
    }

    if (mode === 'all') {
      var offList = ALL_CODES.filter(function (c) { return !f[c]; });
      return offList.length ? ('all ex-(' + offList.join(',') + ')') : 'all';
    }

    var pkg = PACKAGES[mode];
    if (!pkg) {
      var fallbackOn = ALL_CODES.filter(function (c) { return !!f[c]; });
      return 'in-(' + fallbackOn.join(',') + ')';
    }

    var pkgSet = {};
    pkg.codes.forEach(function (c) { pkgSet[c] = true; });

    var extraIn = ALL_CODES.filter(function (c) { return !!f[c] && !pkgSet[c]; });
    var extraEx = ALL_CODES.filter(function (c) { return !f[c] && !!pkgSet[c]; });

    var parts = [mode];
    if (extraIn.length) parts.push('in-(' + extraIn.join(',') + ')');
    if (extraEx.length) parts.push('ex-(' + extraEx.join(',') + ')');
    return parts.join(' ');
  }

  return {
    FEATURE_CATALOG: FEATURE_CATALOG,
    ALL_CODES: ALL_CODES,
    PACKAGES: PACKAGES,
    makeMap: makeMap,
    parseFeatureExpression: parseFeatureExpression,
    generateFeatureExpression: generateFeatureExpression
  };
}));
