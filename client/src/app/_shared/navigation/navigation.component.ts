import { Component, computed, inject } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LayoutService } from '../../_core/_services/layout.service';
import { AppDataService } from '../../_core/_services/appData.service';

interface NavItem {
    icon: string;
    label: string;
    link: string;
}

@Component({
    selector: 'app-navigation',
    imports: [RouterLink, RouterLinkActive, MatToolbarModule, MatIconModule, MatButtonModule, MatSidenavModule, MatListModule, MatTooltipModule],
    templateUrl: './navigation.component.html',
    styleUrl: './navigation.component.scss',
})
export class NavigationComponent {
    layout = inject(LayoutService);
    data = inject(AppDataService);
    isWide = toSignal(inject(BreakpointObserver).observe('(min-width: 1024px)').pipe(map(r => r.matches)), { initialValue: true });

    themeIcon = computed(() => ({ system: 'brightness_auto', light: 'light_mode', dark: 'dark_mode' })[this.layout.theme()]);
    themeLabel = computed(() => ({ system: 'Theme: follows device', light: 'Theme: light', dark: 'Theme: dark' })[this.layout.theme()]);

    items: NavItem[] = [
        { icon: 'home', label: 'Home', link: '/' },
        { icon: 'account_balance_wallet', label: 'Salary', link: '/salary-calculator' },
        { icon: 'payments', label: 'Budget', link: '/budget-calculator' },
        { icon: 'calculate', label: 'Loans', link: '/amortization-calculator' },
        { icon: 'account_balance', label: 'Tax brackets', link: '/tax-brackets' },
        { icon: 'shield', label: 'Your data & privacy', link: '/data' },
    ];

    /**
     * With `<base href>` set, a plain "#main" link resolves against the base and loads the home
     * page, so move focus to the main content here instead.
     */
    skipToMain(event: Event) {
        event.preventDefault();
        document.getElementById('main')?.focus();
    }

    navigated() {
        if (!this.isWide()) {
            this.layout.isSidenavOpen.set(false);
        }
    }
}
