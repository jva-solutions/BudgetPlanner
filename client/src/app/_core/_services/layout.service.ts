import { effect, Injectable, signal } from '@angular/core';

export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = typeof THEME_CHOICES[number];
const THEME_KEY = 'budget-planner.theme';

const isThemeChoice = (v: unknown): v is ThemeChoice => THEME_CHOICES.includes(v as ThemeChoice);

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
        this.theme.update(t => THEME_CHOICES[(THEME_CHOICES.indexOf(t) + 1) % THEME_CHOICES.length]);
    }

    toggleSidenav(): void {
        this.isSidenavOpen.update(open => !open);
    }

    private readTheme(): ThemeChoice {
        try {
            const saved = localStorage.getItem(THEME_KEY);
            return isThemeChoice(saved) ? saved : 'system';
        } catch {
            return 'system';
        }
    }
}
