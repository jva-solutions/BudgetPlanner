import { Injectable, signal } from '@angular/core';
import tax2026 from '../../../../public/tax/2026.json';
import { Jurisdiction, TaxYearData } from '../_calc/taxData';

/** Tax tables bundled with the app, so every calculation works offline. Add a year by adding its JSON file here. */
const YEARS: TaxYearData[] = [tax2026 as unknown as TaxYearData];

@Injectable({ providedIn: 'root' })
export class TaxDataService {
    readonly years = YEARS.map(y => y.year).sort((a, b) => b - a);
    readonly selectedYear = signal(this.years[0]);

    get(year = this.selectedYear()): TaxYearData {
        return YEARS.find(y => y.year === year) ?? YEARS[0];
    }

    /** Jurisdictions sorted by name, for pickers. */
    jurisdictions(year?: number): Jurisdiction[] {
        return Object.values(this.get(year).jurisdictions).sort((a, b) => a.name.localeCompare(b.name));
    }
}
