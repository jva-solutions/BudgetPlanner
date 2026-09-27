import { Component, inject, signal } from '@angular/core';
import { form, FormField, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface EditBudgetItemDialogData {
    description: string;
    monthlyAmount: number;
}

/**
 * Edits one budget item. Validation mirrors the add-item form so an item cannot be edited into a
 * state it could not have been created in.
 */
@Component({
    standalone: true,
    imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
    selector: 'app-edit-budget-item-dialog',
    templateUrl: 'edit-budget-item-dialog.component.html'
})

export class EditBudgetItemDialogComponent {
    dialogRef = inject(MatDialogRef<EditBudgetItemDialogComponent, EditBudgetItemDialogData>);
    data = inject<EditBudgetItemDialogData>(MAT_DIALOG_DATA);

    budgetItemFormValue = signal<EditBudgetItemDialogData>({
        description: this.data.description,
        monthlyAmount: this.data.monthlyAmount
    });
    budgetItemForm = form(this.budgetItemFormValue, path => {
        required(path.description);
        min(path.monthlyAmount, 0);
    });

    save() {
        if (this.budgetItemForm().invalid()) {
            return;
        }

        const value = this.budgetItemForm().value();
        this.dialogRef.close({ description: value.description.trim(), monthlyAmount: value.monthlyAmount });
    }
}
