import { Component, inject, signal } from '@angular/core';
import { DateFieldComponent } from '../../date-field/date-field.component';
import { form, FormField, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { SavingsGoal } from '../../../_core/_calc/budget';

export interface GoalDialogData {
    goal: SavingsGoal;
    isNew: boolean;
}

/** Adds or edits a savings goal. Closes with the updated goal, or undefined when cancelled. */
@Component({
    selector: 'app-goal-dialog',
    imports: [DateFieldComponent, FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
    templateUrl: './goal-dialog.component.html',
})
export class GoalDialogComponent {
    dialogRef = inject(MatDialogRef<GoalDialogComponent, SavingsGoal>);
    data = inject<GoalDialogData>(MAT_DIALOG_DATA);

    model = signal({
        name: this.data.goal.name,
        target: this.data.goal.target,
        saved: this.data.goal.saved,
        targetDate: this.data.goal.targetDate,
    });
    goalForm = form(this.model, path => {
        required(path.name);
        required(path.targetDate);
        min(path.target, 0);
        min(path.saved, 0);
    });

    save() {
        if (this.goalForm().invalid()) {
            return;
        }
        const v = this.model();
        this.dialogRef.close({
            ...this.data.goal,
            name: v.name.trim(),
            target: Math.max(0, v.target || 0),
            saved: Math.max(0, v.saved || 0),
            targetDate: v.targetDate,
        });
    }
}
