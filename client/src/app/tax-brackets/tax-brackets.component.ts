import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatTableModule } from '@angular/material/table';
import { MatCardModule } from '@angular/material/card';
import { TaxBracketService } from '../_core/_services/taxBracket.service';
import { TaxBracket } from '../_core/_models/ApiResponse/taxBracket';

interface TaxBracketGroup {
    jurisdiction: string;
    brackets: TaxBracket[];
}

const JURISDICTION_DISPLAY_NAMES: Record<string, string> = {
    Federal: 'Federal',
    PuertoRico: 'Puerto Rico',
    Florida: 'Florida',
    Texas: 'Texas'
};

@Component({
    standalone: true,
    imports: [MatTableModule, MatCardModule, CurrencyPipe],
    selector: 'app-tax-brackets',
    templateUrl: 'tax-brackets.component.html'
})

export class TaxBracketsComponent implements OnInit {
    taxBracketService = inject(TaxBracketService);

    groupedBrackets: WritableSignal<TaxBracketGroup[]> = signal([]);

    bracketColumns = ['minIncome', 'maxIncome', 'rate'];

    constructor() { }

    ngOnInit() {
        this.loadTaxBrackets();
    }

    private loadTaxBrackets() {
        this.taxBracketService.getAllTaxBrackets().subscribe(brackets => {
            const groups = new Map<string, TaxBracket[]>();
            for (const bracket of brackets) {
                if (!groups.has(bracket.jurisdiction)) {
                    groups.set(bracket.jurisdiction, []);
                }
                groups.get(bracket.jurisdiction)!.push(bracket);
            }
            this.groupedBrackets.set(
                Array.from(groups.entries()).map(([jurisdiction, brackets]) => ({
                    jurisdiction: JURISDICTION_DISPLAY_NAMES[jurisdiction] ?? jurisdiction,
                    brackets
                }))
            );
        });
    }
}
