import { Component, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { BudgetMode, modeLabel, paychecksPerMonth } from '../../../_core/_calc/budget';
import { PayFrequency } from '../../../_core/_calc/frequencies';

export interface NewBudgetDialogData {
    name: string;
    payFrequency: PayFrequency;
}

export interface NewBudgetDialogResult {
    name: string;
    mode: BudgetMode;
}

/**
 * Names a new budget and picks how paychecks cover it. Paid once a month or less, both ways
 * come out the same, so only the name is asked. Closes with the result, or undefined when cancelled.
 */
@Component({
    selector: 'app-new-budget-dialog',
    imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatRadioModule],
    templateUrl: './new-budget-dialog.component.html',
})
export class NewBudgetDialogComponent {
    dialogRef = inject(MatDialogRef<NewBudgetDialogComponent, NewBudgetDialogResult>);
    data = inject<NewBudgetDialogData>(MAT_DIALOG_DATA);

    canSplit = paychecksPerMonth(this.data.payFrequency) > 1;
    splitLabel = modeLabel('split', this.data.payFrequency);
    share = this.data.payFrequency === 'Weekly' ? 'a quarter' : 'half';
    extra = this.data.payFrequency === 'Weekly' ? '5th' : '3rd';

    nameValue = signal({ name: this.data.name });
    nameForm = form(this.nameValue);
    mode = signal<BudgetMode>('dueDate');

    save() {
        this.dialogRef.close({ name: this.nameForm().value().name.trim() || this.data.name, mode: this.canSplit ? this.mode() : 'dueDate' });
    }
}
