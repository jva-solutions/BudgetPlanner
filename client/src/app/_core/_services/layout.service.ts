import { effect, Injectable, signal } from '@angular/core';

export type ThemeChoice = 'system' | 'light' | 'dark';
const THEME_KEY = 'budget-planner.theme';

/** Theme follows the device by default; a manual choice is remembered in localStorage (not a cookie). */
@Injectable({ providedIn: 'root' })
export class LayoutService {
    theme = signal<ThemeChoice>(this.readTheme());
    isSidenavOpen = signal(false);

    constructor() {
        effect(() => {
            const theme = this.theme();
            document.documentElement.style.colorScheme = theme === 'system' ? 'light dark' : theme;
            try {
                localStorage.setItem(THEME_KEY, theme);
            } catch {
                // Storage can be blocked; the choice then lasts for this visit only.
            }
        });
    }

    cycleTheme(): void {
        const order: ThemeChoice[] = ['system', 'light', 'dark'];
        this.theme.update(t => order[(order.indexOf(t) + 1) % order.length]);
    }

    toggleSidenav(): void {
        this.isSidenavOpen.update(open => !open);
    }

    private readTheme(): ThemeChoice {
        try {
            const saved = localStorage.getItem(THEME_KEY);
            return saved === 'light' || saved === 'dark' ? saved : 'system';
        } catch {
            return 'system';
        }
    }
}
