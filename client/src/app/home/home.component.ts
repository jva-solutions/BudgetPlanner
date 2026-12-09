import { Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { AppDataService } from '../_core/_services/appData.service';

interface Tool {
    title: string;
    detail: string;
    link: string;
    icon: string;
}

@Component({
    selector: 'app-home',
    imports: [RouterLink, MatCardModule, MatIconModule, CurrencyPipe],
    templateUrl: './home.component.html',
})
export class HomeComponent {
    data = inject(AppDataService);

    tools: Tool[] = [
        { title: 'Salary calculator', detail: 'Start here: taxes, deductions and take-home pay for every paycheck.', link: '/salary-calculator', icon: 'account_balance_wallet' },
        { title: 'Budget', detail: 'Plan bills and goals from a saved salary, per paycheck.', link: '/budget-calculator', icon: 'payments' },
        { title: 'Loan calculator', detail: 'Payments, interest and payoff date, and whether a loan fits your budget.', link: '/amortization-calculator', icon: 'calculate' },
        { title: 'Tax brackets', detail: 'Federal and state rates for all 50 states, DC and Puerto Rico.', link: '/tax-brackets', icon: 'account_balance' },
        { title: 'Your data & privacy', detail: 'Back up, restore or delete what is saved on this device.', link: '/data', icon: 'shield' },
    ];
}
