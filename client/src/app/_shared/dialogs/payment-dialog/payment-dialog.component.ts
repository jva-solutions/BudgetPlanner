import { Component, inject, signal } from '@angular/core';
import { DateFieldComponent } from '../../date-field/date-field.component';
import { form, FormField, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface PaymentDialogData {
    /** "Rent · due Feb 1". */
    title: string;
    amount: number;
    paidOn: string;
    /** Already marked paid: the dialog can also undo it. */
    isPaid: boolean;
}

/** Closes with the amount and date paid, 'unpaid' to undo a payment, or undefined when cancelled. */
export type PaymentDialogResult = { amount: number; paidOn: string } | 'unpaid' | undefined;

/** Marks a bill paid, with the amount actually paid (a utility bill can differ from the plan). */
@Component({
    selector: 'app-payment-dialog',
    imports: [DateFieldComponent, FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
    templateUrl: './payment-dialog.component.html',
})
export class PaymentDialogComponent {
    dialogRef = inject(MatDialogRef<PaymentDialogComponent, PaymentDialogResult>);
    data = inject<PaymentDialogData>(MAT_DIALOG_DATA);

    model = signal({ amount: this.data.amount, paidOn: this.data.paidOn });
    paymentForm = form(this.model, path => {
        min(path.amount, 0);
        required(path.paidOn);
    });

    save() {
        if (this.paymentForm().invalid()) {
            return;
        }
        const v = this.model();
        this.dialogRef.close({ amount: Math.max(0, v.amount || 0), paidOn: v.paidOn });
    }
}
