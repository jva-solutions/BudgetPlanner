import { Component, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface EditDescriptionDialogData {
    title: string;
    label: string;
    value: string | null;
}

/** Renames a single thing. Closes with the trimmed text, or undefined when cancelled. */
@Component({
    standalone: true,
    imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
    selector: 'app-edit-description-dialog',
    templateUrl: 'edit-description-dialog.component.html'
})

export class EditDescriptionDialogComponent {
    dialogRef = inject(MatDialogRef<EditDescriptionDialogComponent, string>);
    data = inject<EditDescriptionDialogData>(MAT_DIALOG_DATA);

    descriptionFormValue = signal({ description: this.data.value ?? '' });
    descriptionForm = form(this.descriptionFormValue);

    save() {
        this.dialogRef.close(this.descriptionForm().value().description.trim());
    }
}
