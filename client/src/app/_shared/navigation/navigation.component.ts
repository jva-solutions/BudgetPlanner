import { Component, inject, OnInit, signal } from '@angular/core';
import { SidebarCollapsible, SidebarModule, SidebarSide, SidebarVariant } from 'primeng/sidebar';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SelectModule } from 'primeng/select';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { AvatarModule } from 'primeng/avatar';
import { AvatarGroupModule } from 'primeng/avatargroup';
import { PIcon } from '@primeicons/angular/p-icon';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Sidebar } from '@primeicons/angular/sidebar';
import { ChevronDown } from '@primeicons/angular/chevron-down';
import { EllipsisV } from '@primeicons/angular/ellipsis-v';
import { Calculator } from '@primeicons/angular/calculator';
import { MoneyBill } from '@primeicons/angular/money-bill';
import { Briefcase } from '@primeicons/angular/briefcase';
import { Wallet } from '@primeicons/angular/wallet';
import { RouterLink, RouterLinkActive } from "@angular/router";
import { MenuItem } from 'primeng/api';
import { LayoutService } from '../../_core/_services/layout.service';
import { Moon } from '@primeicons/angular/moon';
import { Sun } from '@primeicons/angular/sun';
import {MatToolbarModule} from '@angular/material/toolbar';
import {MatIconModule} from '@angular/material/icon';
import {MatButtonModule} from '@angular/material/button';
import {MatSidenavModule} from '@angular/material/sidenav';
@Component({
    standalone: true,
    imports: [Briefcase,Wallet,Sun, Moon, MoneyBill, Calculator, Sidebar, ChevronDown, EllipsisV, SidebarModule, ButtonModule, SelectButtonModule, SelectModule, ReactiveFormsModule, AvatarModule, AvatarGroupModule, FormsModule, PIcon, ToggleSwitchModule, RouterLink, RouterLinkActive, MatToolbarModule, MatIconModule, MatButtonModule, MatSidenavModule],
    selector: 'app-navigation',
    templateUrl: './navigation.component.html',
    styleUrls: ['./navigation.component.css']
})

export class NavigationComponent implements OnInit {
    layoutService = inject(LayoutService)
    constructor() { }

    ngOnInit() { }

    sidebarSettings = signal(false);

    variant: SidebarVariant = 'sidebar';
    collapsible: SidebarCollapsible = 'icon';
    side: SidebarSide = 'left';
    overlay: boolean = false;
    openOnHover: boolean = false;
    backdrop: boolean = false;
    variantOptions = [
        { label: 'Sidebar', value: 'sidebar' },
        { label: 'Floating', value: 'floating' },
        { label: 'Inset', value: 'inset' }
    ];
    collapsibleOptions = [
        { label: 'Icon', value: 'icon' },
        { label: 'Offcanvas', value: 'offcanvas' },
        { label: 'None', value: 'none' }
    ];
    sideOptions = [
        { label: 'Left', value: 'left' },
        { label: 'Right', value: 'right' }
    ];
    navGroups: MenuItem[] = [
        {
            label: 'Navigation',
            items: [
                { icon: 'home', label: 'Home', routerLink: '/' },
                { icon: 'calculator', label: 'Amortization Calculator', routerLink: '/amortization-calculator' },
                { icon: 'money-bill', label: 'Budget Calculator', routerLink: '/budget-calculator' },
                { icon: 'wallet', label: 'Salary Calculator', routerLink: '/salary-calculator' },
                { icon: 'briefcase', label: 'Tax Brackets', routerLink: '/tax-brackets' }
            ]
        },
    ];
}