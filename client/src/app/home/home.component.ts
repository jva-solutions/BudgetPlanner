import { Component, OnInit, signal, WritableSignal } from '@angular/core';
import { CardModule } from 'primeng/card';
import { RouterLink } from "@angular/router";

interface ICards {
    title: string;
    detail: string;
    link: string;
}

@Component({
    standalone: true,
    imports: [CardModule, RouterLink],
    selector: 'app-home',
    templateUrl: 'home.component.html'
})

export class HomeComponent implements OnInit {
    cards: WritableSignal<ICards[]> = signal<ICards[]>([
        {
            title: 'Amortization Calculator',
            detail: 'Amortization Calculator',
            link: 'amortization-calculator'
        },
        {
            title: 'Budget Calculator',
            detail: 'Budget Calculator',
            link: 'budget-calculator'
        },
        {
            title: 'Tax Brackets',
            detail: 'Tax Brackets',
            link: 'tax-brackets'
        },
    ]);


    constructor() {

     }

    ngOnInit() { }
}