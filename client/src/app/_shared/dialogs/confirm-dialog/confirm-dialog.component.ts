import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface ConfirmDialogData {
    title: string;
    message: string;
    confirmLabel: string;
}

/**
 * Generic yes/no prompt. Closes with `true` only when the confirm button is pressed - a cancel,
 * a backdrop click or Escape all resolve to undefined, which callers treat as "do nothing".
 */
@Component({
    standalone: true,
    imports: [MatButtonModule, MatDialogModule],
    selector: 'app-confirm-dialog',
    templateUrl: 'confirm-dialog.component.html'
})

export class ConfirmDialogComponent {
    dialogRef = inject(MatDialogRef<ConfirmDialogComponent, boolean>);
    data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
