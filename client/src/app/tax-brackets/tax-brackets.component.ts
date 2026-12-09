import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TaxDataService } from '../_core/_services/taxData.service';
import { Bracket, FILING_STATUS_LABELS, FilingStatus, stateStatus } from '../_core/_calc/taxData';

interface BracketView {
    from: number;
    to: number | null;
    rate: number;
}

function toRows(brackets: Bracket[]): BracketView[] {
    const sorted = [...brackets].sort((a, b) => a.over - b.over);
    const rows = sorted.map((b, i) => ({ from: b.over, to: sorted[i + 1]?.over ?? null, rate: b.rate }));
    // Make the untaxed band explicit when a table starts above $0.
    if (sorted.length && sorted[0].over > 0) {
        rows.unshift({ from: 0, to: sorted[0].over, rate: 0 });
    }
    return rows;
}

@Component({
    selector: 'app-tax-brackets',
    imports: [FormsModule, MatCardModule, MatFormFieldModule, MatSelectModule, CurrencyPipe, DecimalPipe],
    templateUrl: './tax-brackets.component.html',
})
export class TaxBracketsComponent {
    tax = inject(TaxDataService);

    filingStatuses = Object.entries(FILING_STATUS_LABELS).map(([value, label]) => ({ value: value as FilingStatus, label }));
    year = signal(this.tax.years[0]);
    status = signal<FilingStatus>('single');
    state = signal('FL');

    data = computed(() => this.tax.get(this.year()));
    jurisdictions = computed(() => this.tax.jurisdictions(this.year()));
    jurisdiction = computed(() => this.data().jurisdictions[this.state()]);
    sStatus = computed(() => stateStatus(this.status()));
    federalRows = computed(() => toRows(this.data().federal.brackets[this.status()]));
    stateRows = computed(() => toRows(this.jurisdiction().brackets[this.sStatus()]));
    statusLabel = computed(() => FILING_STATUS_LABELS[this.status()]);
}
