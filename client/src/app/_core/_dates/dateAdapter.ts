import { Injectable, Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_NATIVE_DATE_FORMATS, NativeDateAdapter } from '@angular/material/core';
import { parseIsoDate } from '../_calc/budget';

/**
 * The browser's date adapter, except that a typed "2027-01-08" means that calendar day here.
 * (JavaScript reads it as midnight UTC, which is the day before in the Americas.)
 */
@Injectable()
export class LocalDateAdapter extends NativeDateAdapter {
    override parse(value: unknown, parseFormat?: unknown): Date | null {
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
            return parseIsoDate(value.trim());
        }
        return super.parse(value, parseFormat);
    }
}

export function provideLocalDateAdapter(): Provider[] {
    return [
        { provide: DateAdapter, useClass: LocalDateAdapter },
        { provide: MAT_DATE_FORMATS, useValue: MAT_NATIVE_DATE_FORMATS },
    ];
}
