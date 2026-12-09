/**
 * Optional, cookie-free visit counter using GoatCounter (https://www.goatcounter.com).
 * Off while empty. To turn it on, create a free GoatCounter site and set this to
 * 'https://<your-code>.goatcounter.com/count'. It records page views only: no cookies,
 * no personal data, and never any numbers you type into the app.
 */
export const COUNTER_ENDPOINT = '';

export function startCounter(): void {
    if (!COUNTER_ENDPOINT || typeof document === 'undefined') {
        return;
    }
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://gc.zgo.at/count.js';
    script.dataset['goatcounter'] = COUNTER_ENDPOINT;
    document.head.append(script);
}
