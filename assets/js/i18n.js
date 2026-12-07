// Shared EN / BN Storefront UI Translation & Toggle Engine
// Only translates hardcoded storefront UI labels; database product/category/brand names stay untouched.
(function() {
    var STORAGE_KEY = 'rx_site_lang';
    var DICT = {
        search_placeholder: { en: 'Search products...', bn: 'প্রোডাক্ট খুঁজুন...' },
        search_btn: { en: 'Search', bn: 'খুঁজুন' },
        home: { en: 'Home', bn: 'হোম' },
        shop: { en: 'Shop', bn: 'শপ' },
        categories: { en: 'Categories', bn: 'ক্যাটাগরি' },
        categories_sub: { en: 'Browse what you need in one tap', bn: 'যা খুঁজছেন, এক চাপে' },
        all: { en: 'All', bn: 'সব' },
        all_products: { en: 'All Products', bn: 'সব প্রোডাক্ট' },
        view_all: { en: 'View All', bn: 'সব দেখুন' },
        flash_deals: { en: 'Flash Deals', bn: 'ফ্ল্যাশ ডিল' },
        mega_sale_live: { en: 'Mega Sale Live', bn: 'মেগা সেল চলছে' },
        mega_sale_sub: { en: 'Limited-time savings on top picks', bn: 'সেরা প্রোডাক্টে বিশেষ ছাড় চলছে' },
        mega_deal: { en: 'Mega Deal', bn: 'মেগা ডিল' },
        hot_deal: { en: 'Hot Deal', bn: 'হট ডিল' },
        ends_in: { en: 'Ends', bn: 'শেষ হবে' },
        ended: { en: 'Ended!', bn: 'সময় শেষ!' },
        add_to_cart: { en: '+ Add to Cart', bn: '+ কার্টে যোগ করুন' },
        buy_now: { en: 'Order Now', bn: 'অর্ডার করুন' },
        added_toast: { en: 'added to cart!', bn: 'কার্টে যোগ হয়েছে!' },
        view_cart: { en: 'View Cart', bn: 'কার্ট দেখুন' },
        cart: { en: 'Cart', bn: 'কার্ট' },
        track_order: { en: 'Track Order', bn: 'অর্ডার ট্র্যাক' },
        account: { en: 'Account', bn: 'অ্যাকাউন্ট' },
        menu: { en: 'Menu', bn: 'মেনু' },
        offers: { en: 'Offers', bn: 'অফার' },
        live_badge: { en: 'LIVE', bn: 'লাইভ' },
        new_badge: { en: 'NEW', bn: 'নতুন' },
        off_label: { en: 'OFF', bn: 'ছাড়' },
        live_coupon_vault: { en: 'Live Coupon Vault', bn: 'লাইভ কুপন ভল্ট' },
        vip_perks: { en: 'VIP Store Perks', bn: 'ভিআইপি স্টোর সুবিধা' },
        copy_code: { en: 'Copy Code', bn: 'কোড কপি' },
        copied: { en: '✓ Copied!', bn: '✓ কপি হয়েছে!' },
        shop_now: { en: 'Shop Now', bn: 'শপ করুন' },
        quick_tracker: { en: 'Quick Order Tracker', bn: 'দ্রুত অর্ডার ট্র্যাক' },
        live_status: { en: 'Live status', bn: 'লাইভ স্ট্যাটাস' },
        order_id_ph: { en: 'Order ID', bn: 'অর্ডার আইডি' },
        phone_ph: { en: 'Phone (01...)', bn: 'ফোন (01...)' },
        track_btn: { en: 'Track', bn: 'ট্র্যাক' },
        cod: { en: 'Cash on Delivery', bn: 'ক্যাশ অন ডেলিভারি' },
        cod_sub: { en: 'Pay when you receive', bn: 'পণ্য হাতে পেয়ে টাকা দিন' },
        fast_delivery: { en: 'Fast Delivery', bn: 'দ্রুত ডেলিভারি' },
        fast_delivery_sub: { en: 'Nationwide parcel service', bn: 'সারা দেশে দ্রুত পৌঁছে যায়' },
        easy_return: { en: 'Easy Return', bn: 'সহজ রিটার্ন' },
        easy_exchange: { en: 'Easy Exchange', bn: 'সহজ এক্সচেঞ্জ' },
        easy_exchange_sub: { en: 'Keep unboxing video ready', bn: 'আনবক্সিং ভিডিও রাখুন' },
        secure_payment: { en: 'Secure Payment', bn: 'নিরাপদ পেমেন্ট' },
        chat_support: { en: 'Chat Support', bn: 'চ্যাটে সাপোর্ট' },
        chat_support_sub: { en: 'Message anytime for help', bn: 'যেকোনো সময় মেসেজ দিন' },
        for_you: { en: 'For You', bn: 'আপনার জন্য' },
        best_price: { en: 'Best Price', bn: 'বেস্ট প্রাইস' },
        new_arrivals: { en: 'New Arrivals', bn: 'নতুন এসেছে' },
        deals: { en: 'Deals', bn: 'ডিলস' },
        vouchers: { en: 'Vouchers', bn: 'ভাউচার' },
        free_delivery_chip: { en: 'Free Delivery', bn: 'ফ্রি ডেলিভারি' },
        explore_brands: { en: 'Explore Our Brands', bn: 'আমাদের ব্র্যান্ডসমূহ' },
        no_products: { en: 'No products found.', bn: 'কোনো প্রোডাক্ট পাওয়া যায়নি।' },
        pages: { en: 'Pages', bn: 'পেজসমূহ' },
        social: { en: 'Social', bn: 'সোশ্যাল' },
        support: { en: 'Support', bn: 'সাপোর্ট' },
        policies: { en: 'Policies & Terms', bn: 'নীতিমালা ও শর্তাবলী' },
        store_location: { en: 'Store Location', bn: 'দোকানের ঠিকানা' },
        visit_store: { en: 'Visit Our Store', bn: 'আমাদের শোরুম দেখুন' },
        hero_fallback_title: { en: 'Best Quality Products at Best Prices!', bn: 'সেরা মানের পণ্য, সবচেয়ে সাশ্রয়ী দামে!' },
        hero_fallback_sub: { en: 'Order directly with trusted nationwide Cash on Delivery.', bn: 'সারা দেশে বিশ্বস্ত ক্যাশ অন ডেলিভারিতে সরাসরি অর্ডার করুন।' },
        items_showing: { en: 'items', bn: 'টি পণ্য' },
        clear_filter: { en: 'Show All', bn: 'সব দেখান' },
        load_more: { en: 'Load More Products', bn: 'আরো প্রোডাক্ট দেখুন' },
        remaining: { en: 'remaining', bn: 'টি বাকি' },
        return_policy: { en: 'Return Policy', bn: 'রিটার্ন পলিসি' },
        mega_sale_badge: { en: 'MEGA SALE', bn: 'মেগা সেল' },
        save_badge: { en: 'OFF', bn: 'ছাড়' },
        flash_sale: { en: 'Flash Sale', bn: 'ফ্ল্যাশ সেল' },
        secure_payment_sub: { en: 'COD & verified checkout', bn: 'ক্যাশ অন ডেলিভারি ও নিরাপদ পেমেন্ট' },
        easy_return_sub: { en: 'Hassle-free return & exchange', bn: 'সহজ রিটার্ন ও এক্সচেঞ্জ সুবিধা' },
        full_bd_delivery: { en: 'Full Bangladesh Delivery', bn: 'সারা বাংলাদেশে ডেলিভারি' },
        full_bd_delivery_sub: { en: '64 districts doorstep parcel', bn: '৬৪ জেলায় হোম ডেলিভারি' },
        explore_categories: { en: 'Explore Categories', bn: 'ক্যাটাগরি অনুযায়ী দেখুন' },
        on_sale: { en: 'On Sale', bn: 'ছাড়ের পণ্য' },
        under_500: { en: 'Under ৳500', bn: '৳৫০০ এর নিচে' },
        price_500_1500: { en: '৳500 – ৳1500', bn: '৳৫০০ – ৳১৫০০' },
        above_1500: { en: '৳1500+', bn: '৳১৫০০+' },
        reset: { en: 'Reset', bn: 'রিসেট' }
    };

    function normalizeLang(raw) {
        return String(raw || '').toLowerCase() === 'bn' ? 'bn' : 'en';
    }

    function getLang() {
        try {
            var stored = localStorage.getItem(STORAGE_KEY);
            if (stored === 'bn' || stored === 'en') return stored;
            var cfgDefault = (typeof CONFIG !== 'undefined' && CONFIG.DEFAULT_LANG) ? CONFIG.DEFAULT_LANG : 'en';
            return normalizeLang(cfgDefault);
        } catch(e) {
            return 'en';
        }
    }

    function syncToggleButtons(lang) {
        document.querySelectorAll('.lsw').forEach(function(btn) {
            var isEn = (lang === 'en');
            btn.classList.toggle('en', isEn);
            btn.setAttribute('aria-pressed', isEn ? 'true' : 'false');
            btn.setAttribute('aria-label', isEn ? 'Switch to Bangla' : 'Switch to English');
            btn.title = isEn ? 'বাংলা ভাষায় দেখুন' : 'View in English';
            var l = btn.querySelector('.l');
            var r = btn.querySelector('.r');
            var knob = btn.querySelector('i');
            if (l) l.style.opacity = isEn ? '1' : '0';
            if (r) r.style.opacity = isEn ? '0' : '1';
            if (knob) knob.textContent = isEn ? 'EN' : 'বাং';
        });
    }

    function setLang(next) {
        var lang = normalizeLang(next);
        try { localStorage.setItem(STORAGE_KEY, lang); } catch(e) {}
        document.documentElement.setAttribute('data-rx-lang', lang);
        syncToggleButtons(lang);
        applyV1Translations();
        try {
            window.dispatchEvent(new CustomEvent('rx:langchange', { detail: { lang: lang } }));
        } catch(e) {}
        return lang;
    }

    function toggleLang() {
        return setLang(getLang() === 'en' ? 'bn' : 'en');
    }

    function t(key, fallback) {
        var lang = getLang();
        var entry = DICT[key];
        if (entry && entry[lang]) return entry[lang];
        return fallback !== undefined ? fallback : key;
    }

    function renderToggleButtonHtml(extraClass) {
        var lang = getLang();
        var isEn = (lang === 'en');
        return '<button type="button" class="lsw notranslate' + (isEn ? ' en' : '') + (extraClass ? ' ' + extraClass : '') + '" translate="no" onclick="window.RX_I18N && window.RX_I18N.toggleLang()" aria-pressed="' + (isEn ? 'true' : 'false') + '" aria-label="' + (isEn ? 'Switch to Bangla' : 'Switch to English') + '" title="' + (isEn ? 'বাংলা ভাষায় দেখুন' : 'View in English') + '">' +
            '<span class="l" style="opacity:' + (isEn ? '1' : '0') + '">বাং</span>' +
            '<span class="r" style="opacity:' + (isEn ? '0' : '1') + '">EN</span>' +
            '<i>' + (isEn ? 'EN' : 'বাং') + '</i>' +
        '</button>';
    }

    function applyV1Translations() {
        var lang = getLang();
        syncToggleButtons(lang);

        var si = document.getElementById('searchInput');
        if (si) si.placeholder = t('search_placeholder');

        var mBrand = document.getElementById('mMenuBrand');
        if (mBrand) mBrand.textContent = t('menu');

        var allCatLabel = document.querySelector('#catRow a[href="/shop"] span');
        if (allCatLabel) allCatLabel.textContent = t('all');

        var mmAll = document.querySelector('#mMenuCats a[href="/shop"]');
        if (mmAll) mmAll.textContent = '🌟 ' + t('all_products');

        var pt = document.getElementById('productsTitle');
        if (pt && !(si && si.value.trim())) {
            pt.innerHTML = '<i data-lucide="shopping-bag" class="lucide-icon icon-pulse"></i> ' + t('all_products') +
                ' <span><a href="/shop" style="color:var(--primary);">' + t('view_all') + ' →</a></span>';
        }

        var flashH2 = document.querySelector('#flashSection .section-title');
        if (flashH2) {
            var timerEl = document.getElementById('flashTimer');
            var timerTxt = timerEl ? timerEl.textContent : (t('ends_in') + ': --:--:--');
            flashH2.innerHTML = '⚡ ' + t('flash_deals') + ' <span id="flashTimer" class="flash-timer">' + timerTxt + '</span>';
        }

        document.querySelectorAll('#homeSectionsWrap .section-title span a').forEach(function(a) {
            a.textContent = t('view_all') + ' →';
        });

        document.querySelectorAll('.product-add-btn').forEach(function(btn) {
            btn.textContent = t('add_to_cart');
        });

        // Coupon Vault + Quick Tracker in V1
        var vBadge = document.querySelector('#couponVaultCard .vault-live-badge');
        if (vBadge) {
            var isPerks = vBadge.textContent.toLowerCase().includes('perk') || vBadge.textContent.includes('ভিআইপি');
            vBadge.innerHTML = '<span class="vault-live-dot"></span> ' + (isPerks ? t('vip_perks') : t('live_coupon_vault'));
        }
        var copyBtn = document.getElementById('vaultCopyBtn');
        if (copyBtn && !copyBtn.classList.contains('copied')) {
            copyBtn.textContent = t('copy_code');
        }
        var qtTitle = document.querySelector('.quick-track-title');
        if (qtTitle) {
            var svg = qtTitle.querySelector('svg');
            qtTitle.innerHTML = (svg ? svg.outerHTML : '') + ' ' + t('quick_tracker');
        }
        var qtSub = document.querySelector('.quick-track-sub');
        if (qtSub) qtSub.textContent = t('live_status');
        var qtId = document.getElementById('quickTrackId');
        if (qtId) qtId.placeholder = t('order_id_ph');
        var qtPh = document.getElementById('quickTrackPhone');
        if (qtPh) qtPh.placeholder = t('phone_ph');
        var qtBtn = document.querySelector('.quick-track-form .quick-track-btn');
        if (qtBtn) qtBtn.innerHTML = t('track_btn') + ' <span class="qt-arrow">→</span>';

        var trustItems = document.querySelectorAll('.quick-trust-strip .quick-trust-item');
        if (trustItems.length === 3) {
            var keys = ['cod', 'fast_delivery', 'easy_return'];
            trustItems.forEach(function(el, i) {
                var svg = el.querySelector('svg');
                el.innerHTML = (svg ? svg.outerHTML : '') + ' ' + t(keys[i]);
            });
        }

        // Footer headings
        var fTitles = document.querySelectorAll('#mainFooter .footer-title');
        if (fTitles.length >= 3) {
            fTitles[0].textContent = t('pages');
            fTitles[1].textContent = t('social');
            fTitles[2].textContent = t('support');
        }
        var fTrack = document.querySelector('#mainFooter a[href="/track"]');
        if (fTrack) fTrack.textContent = t('track_order');
        var fPol = document.querySelector('#mainFooter a[href="/policies"]');
        if (fPol) fPol.textContent = t('policies');
        var fRet = document.querySelector('#mainFooter a[href="/return-policy"]');
        if (fRet) fRet.textContent = t('return_policy');
        var sideCatSpan = document.querySelector('.v1-side-cats-head span');
        if (sideCatSpan) sideCatSpan.textContent = '🧭 ' + t('categories');
        var sideCatLink = document.querySelector('.v1-side-cats-head a');
        if (sideCatLink) sideCatLink.textContent = t('view_all') + ' →';
        var fHome = document.querySelector('#mainFooter a[href="/"]');
        if (fHome) fHome.textContent = t('home');
        var fShop = document.querySelector('#mainFooter a[href="/shop"]');
        if (fShop) fShop.textContent = t('shop');
        var fCart = document.querySelector('#mainFooter a[href="/cart"]');
        if (fCart) fCart.textContent = t('cart');
        var toastBtn = document.querySelector('#cartToast a[href="/cart"]');
        if (toastBtn) toastBtn.textContent = t('view_cart');

        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    window.RX_I18N = {
        getLang: getLang,
        setLang: setLang,
        toggleLang: toggleLang,
        t: t,
        renderToggleButtonHtml: renderToggleButtonHtml,
        applyV1Translations: applyV1Translations
    };

    document.addEventListener('DOMContentLoaded', function() {
        document.documentElement.setAttribute('data-rx-lang', getLang());
        syncToggleButtons(getLang());
    });
})();
