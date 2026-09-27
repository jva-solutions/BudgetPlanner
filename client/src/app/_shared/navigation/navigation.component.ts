import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive } from "@angular/router";
import { LayoutService } from '../../_core/_services/layout.service';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';

interface NavItem {
    icon: string;
    label: string;
    routerLink: string;
}

interface NavGroup {
    label: string;
    items: NavItem[];
}

@Component({
    standalone: true,
    imports: [RouterLink, RouterLinkActive, MatToolbarModule, MatIconModule, MatButtonModule, MatSidenavModule, MatListModule],
    selector: 'app-navigation',
    templateUrl: './navigation.component.html',
    styleUrls: ['./navigation.component.scss']
})

export class NavigationComponent implements OnInit {
    layoutService = inject(LayoutService)
    constructor() { }

    ngOnInit() { }

    navGroups: NavGroup[] = [
        {
            label: 'Navigation',
            items: [
                { icon: 'home', label: 'Home', routerLink: '/' },
                { icon: 'calculate', label: 'Amortization Calculator', routerLink: '/amortization-calculator' },
                { icon: 'payments', label: 'Budget Calculator', routerLink: '/budget-calculator' },
                { icon: 'account_balance_wallet', label: 'Salary Calculator', routerLink: '/salary-calculator' },
                { icon: 'business_center', label: 'Tax Brackets', routerLink: '/tax-brackets' }
            ]
        },
    ];
}
