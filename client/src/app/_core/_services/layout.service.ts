import { effect, Injectable, signal, WritableSignal } from '@angular/core';

@Injectable({providedIn: 'root'})
export class LayoutService {
    isDarkTheme: WritableSignal<boolean> = signal(false);
    isSidenavOpen: WritableSignal<boolean> = signal(false);

    constructor() {
        effect(() => {
            document.documentElement.classList.toggle('my-app-dark', this.isDarkTheme());
        });
    }

    toggleDarkTheme(): void {
        this.isDarkTheme.update(isDark => !isDark);
    }

    toggleSidenav(): void {
        this.isSidenavOpen.update(isOpen => !isOpen);
    }
}