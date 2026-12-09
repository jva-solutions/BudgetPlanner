import { Component, inject, signal } from '@angular/core';
import { form, FormField, max, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { BudgetItem } from '../../../_core/_calc/budget';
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
    /** 0 means "no due day". */
    dueDay: number;
}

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

    model = signal<ItemForm>({
        name: this.data.item.name,
        amount: this.data.item.amount,
        frequency: this.data.item.frequency,
        category: this.data.item.category,
        dueDay: this.data.item.dueDay ?? 0,
    });
    itemForm = form(this.model, path => {
        required(path.name, { message: 'Give it a name' });
        required(path.category, { message: 'Pick or type a category' });
        min(path.amount, 0);
        min(path.dueDay, 0);
        max(path.dueDay, 31);
    });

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
        this.dialogRef.close({
            ...this.data.item,
            name: v.name.trim(),
            amount: Math.max(0, v.amount || 0),
            frequency: v.frequency,
            category: v.category.trim(),
            dueDay: v.frequency === 'Monthly' && dueDay >= 1 && dueDay <= 31 ? dueDay : null,
        });
    }
}
