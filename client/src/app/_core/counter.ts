/**
 * Optional, cookie-free visit counter using GoatCounter (https://www.goatcounter.com).
 * Off while empty. It records page views only: no cookies, no personal data, and never any
 * numbers you type into the app.
 *
 * Left empty in the repository on purpose, so local builds, tests and forks never count. The
 * Pages workflow fills it in from the `GOATCOUNTER_ENDPOINT` repository variable
 * ('https://<your-code>.goatcounter.com/count') just before the production build.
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
