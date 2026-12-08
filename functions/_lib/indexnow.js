// IndexNow notification helper.
// Tells participating search engines (Bing, Yandex, Naver, Seznam) about
// new/changed/deleted URLs so they crawl within minutes instead of waiting
// for the next sitemap fetch. Google is not an IndexNow participant — it
// discovers new products from the auto-generated /sitemap.xml, which is
// rebuilt from the database on every request and cache-purged on save.
//
// Key verification file: https://<host>/d231328b4318665e496596ca3250e3b5.txt
const INDEXNOW_KEY = 'd231328b4318665e496596ca3250e3b5';

export function notifyIndexNow(context, urls) {
    try {
        const list = (urls || []).filter(u => typeof u === 'string' && u.startsWith('http'));
        if (!list.length) return;

        const host = new URL(list[0]).host;
        const payload = {
            host,
            key: INDEXNOW_KEY,
            keyLocation: `https://${host}/${INDEXNOW_KEY}.txt`,
            urlList: list
        };

        const ping = fetch('https://api.indexnow.org/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify(payload)
        }).catch(() => {});

        if (context && typeof context.waitUntil === 'function') {
            context.waitUntil(ping);
        }
    } catch (e) {
        // Never break a product save because of a search-engine ping.
    }
}
