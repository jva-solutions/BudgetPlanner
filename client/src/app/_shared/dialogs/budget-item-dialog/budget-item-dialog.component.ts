import { Component, inject, signal } from '@angular/core';
import { form, FormField, max, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { BudgetItem, dueMonths, paycheckLabel, takesDueMonth } from '../../../_core/_calc/budget';
import { FREQUENCY_LABELS, ITEM_FREQUENCIES } from '../../../_core/_calc/frequencies';

export interface BudgetItemDialogData {
    item: BudgetItem;
    categories: string[];
    isNew: boolean;
}

interface ItemForm {
    name: string;
    amount: number;
    frequency: BudgetItem['frequency'];
    category: string;
    /** How a bill is placed in the paycheck plan. */
    timing: 'none' | 'dueDay' | 'paycheck';
    dueDay: number;
    /** 1-4, or -1 for the last paycheck of the month. */
    paycheck: number;
    /** 1-12 for bills paid every 3 months, twice a year or yearly; 0 when not set. */
    dueMonth: number;
    payEarly: number;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Adds or edits one budget item. Closes with the updated item, or undefined when cancelled. */
@Component({
    selector: 'app-budget-item-dialog',
    imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatAutocompleteModule],
    templateUrl: './budget-item-dialog.component.html',
})
export class BudgetItemDialogComponent {
    dialogRef = inject(MatDialogRef<BudgetItemDialogComponent, BudgetItem>);
    data = inject<BudgetItemDialogData>(MAT_DIALOG_DATA);
    frequencies = ITEM_FREQUENCIES.map(value => ({ value, label: FREQUENCY_LABELS[value] }));
    paychecks = [1, 2, 3, 4, -1].map(value => ({ value, label: paycheckLabel(value) }));
    months = MONTHS.map((label, i) => ({ value: i + 1, label }));
    takesDueMonth = takesDueMonth;

    model = signal<ItemForm>({
        name: this.data.item.name,
        amount: this.data.item.amount,
        frequency: this.data.item.frequency,
        category: this.data.item.category,
        timing: this.data.item.dueDay ? 'dueDay' : this.data.item.paycheck ? 'paycheck' : 'none',
        dueDay: this.data.item.dueDay ?? 1,
        paycheck: this.data.item.paycheck ?? 1,
        dueMonth: this.data.item.dueMonth ?? 0,
        payEarly: this.data.item.payEarly ?? 0,
    });
    itemForm = form(this.model, path => {
        required(path.name, { message: 'Give it a name' });
        required(path.category, { message: 'Pick or type a category' });
        min(path.amount, 0);
        min(path.dueDay, 1);
        max(path.dueDay, 31);
    });

    /** A monthly bill, or one with a due month: it can be given a day or a paycheck. */
    scheduled(): boolean {
        const v = this.model();
        return v.frequency === 'Monthly' || (takesDueMonth(v.frequency) && v.dueMonth > 0);
    }

    /** Paying early applies to bills with a date, a paycheck, or a month (not to a monthly bill with no date). */
    canPayEarly(): boolean {
        const v = this.model();
        return this.scheduled() && (v.frequency !== 'Monthly' || v.timing !== 'none');
    }

    /** "Also due in May, August and November." for bills paid more than once a year. */
    otherMonths(): string {
        const v = this.model();
        const others = dueMonths(v).filter(m => m !== v.dueMonth).map(m => MONTHS[m - 1]);
        return others.length ? `Also due in ${others.length > 1 ? others.slice(0, -1).join(', ') + ' and ' : ''}${others.at(-1)}.` : '';
    }

    filteredCategories() {
        const typed = this.model().category.toLowerCase();
        return this.data.categories.filter(c => c.toLowerCase().includes(typed));
    }

    save() {
        if (this.itemForm().invalid()) {
            return;
        }
        const v = this.model();
        const dueDay = Math.round(v.dueDay);
        const scheduled = this.scheduled();
        this.dialogRef.close({
            ...this.data.item,
            name: v.name.trim(),
            amount: Math.max(0, v.amount || 0),
            frequency: v.frequency,
            category: v.category.trim(),
            dueDay: scheduled && v.timing === 'dueDay' && dueDay >= 1 && dueDay <= 31 ? dueDay : null,
            paycheck: scheduled && v.timing === 'paycheck' ? v.paycheck : null,
            dueMonth: takesDueMonth(v.frequency) && v.dueMonth > 0 ? v.dueMonth : null,
            payEarly: this.canPayEarly() ? v.payEarly : 0,
        });
    }
}
