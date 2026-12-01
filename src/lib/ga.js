// GA4 events via the gtag already loaded in index.html (G-F8HPY3Q777).
// One delegated listener catches every WhatsApp / phone / Maps link on the
// site, so new links are tracked without touching their components.
export function gaEvent(name, params = {}) {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
    window.gtag('event', name, { page_path: window.location.pathname, ...params });
}

const LINK_EVENTS = [
    [/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i, 'whatsapp_click'],
    [/^tel:/i, 'phone_click'],
    [/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i, 'directions_click'],
];

let listening = false;
export function initLinkTracking() {
    if (listening || typeof document === 'undefined') return;
    listening = true;
    document.addEventListener('click', (e) => {
        const a = e.target.closest?.('a[href]');
        if (!a) return;
        const hit = LINK_EVENTS.find(([re]) => re.test(a.href));
        if (!hit) return;
        gaEvent(hit[1], {
            link_text: (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 100),
            link_location: a.closest('section[id], footer, header')?.id || a.closest('footer, header')?.tagName.toLowerCase() || 'page',
        });
    }, true);
}
