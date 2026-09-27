import { Component, OnInit, signal, WritableSignal } from '@angular/core';
import { RouterLink } from "@angular/router";
import {MatCardModule} from '@angular/material/card';
import {MatIconModule} from '@angular/material/icon';

interface ICards {
    title: string;
    detail: string;
    link: string;
    icon?: string;
}

@Component({
    standalone: true,
    imports: [RouterLink, MatCardModule, MatIconModule],
    selector: 'app-home',
    templateUrl: 'home.component.html',
    styleUrls: ['./home.component.scss']
})

export class HomeComponent implements OnInit {
    cards: WritableSignal<ICards[]> = signal<ICards[]>([
        {
            title: 'Amortization Calculator',
            detail: 'Calculate your loan payments and interest over time.',
            link: 'amortization-calculator',
            icon: 'calculate'
        },
        {
            title: 'Budget Calculator',
            detail: 'Manage your budget and track your expenses.',
            link: 'budget-calculator',
            icon: 'payments'
        },
        {
            title: 'Tax Brackets',
            detail: 'View and understand your tax brackets.',
            link: 'tax-brackets',
            icon: 'business_center'
        },
    ]);


    constructor() {

     }

    ngOnInit() { }
}