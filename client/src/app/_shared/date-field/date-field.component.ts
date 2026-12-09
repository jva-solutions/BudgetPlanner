import { Component, computed, input, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { parseIsoDate, toIsoDate } from '../../_core/_calc/budget';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A date field with a calendar popup. The value is a calendar date as 'yyyy-mm-dd' ('' when
 * empty), the same as everywhere else in the app, so it works with `[formField]` or
 * `[value]`/`(valueChange)`. The value updates when the user picks a day, or leaves the field
 * after typing one.
 */
@Component({
    selector: 'app-date-field',
    imports: [MatDatepickerModule, MatFormFieldModule, MatInputModule],
    host: { class: 'block' },
    template: `
        <mat-form-field class="w-full" subscriptSizing="dynamic">
            <mat-label>{{ label() }}</mat-label>
            <input matInput [matDatepicker]="picker" [value]="date()" (dateChange)="pick($event.value)" [min]="minDate"
                [disabled]="disabled()" [attr.aria-describedby]="describedBy() || null" autocomplete="off">
            <mat-datepicker-toggle matIconSuffix [for]="picker" />
            <mat-datepicker #picker [startAt]="date() ?? today" />
            <!-- Dynamic sizing lets a long hint wrap without running into what's below. -->
            @if (hint()) { <mat-hint>{{ hint() }}</mat-hint> }
        </mat-form-field>
    `,
})
export class DateFieldComponent implements FormValueControl<string> {
    value = model('');
    disabled = input(false);
    label = input.required<string>();
    hint = input('');
    describedBy = input('');

    readonly today = new Date();
    date = computed(() => ISO_DATE.test(this.value()) ? parseIsoDate(this.value()) : null);
    /** Earliest selectable day. */
    readonly minDate = new Date(2000, 0, 1);

    pick(date: Date | null) {
        this.value.set(date ? toIsoDate(date) : '');
    }
}
