import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatRadioModule } from '@angular/material/radio';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { AppDataService } from '../_core/_services/appData.service';
import { downloadFile } from '../_shared/download';
import { toIsoDate } from '../_core/_calc/budget';
import { COUNTER_ENDPOINT } from '../_core/counter';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-data',
    imports: [FormsModule, MatButtonModule, MatCardModule, MatIconModule, MatRadioModule],
    templateUrl: './data.component.html',
})
export class DataComponent {
    private dialog = inject(MatDialog);
    data = inject(AppDataService);

    counterEnabled = !!COUNTER_ENDPOINT;
    importMode = signal<'merge' | 'replace'>('merge');
    message = signal<{ text: string; error: boolean } | null>(null);

    exportJson() {
        const date = toIsoDate(new Date());
        downloadFile(`budget-planner-backup-${date}.json`, JSON.stringify(this.data.exportData(), null, 2), 'application/json');
    }

    async importFile(event: Event) {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) {
            return;
        }
        if (this.importMode() === 'replace' && !(await this.confirm('Replace everything?', 'All salaries, budgets and loans on this device will be replaced by the file.', 'Replace'))) {
            return;
        }
        try {
            const counts = await this.data.importData(await file.text(), this.importMode());
            this.message.set({ text: `Imported ${counts.salaries} salaries, ${counts.budgets} budgets and ${counts.loans} loans.`, error: false });
        } catch (e) {
            this.message.set({ text: e instanceof Error ? e.message : 'The file could not be imported.', error: true });
        }
    }

    async deleteAll() {
        if (await this.confirm('Delete all your data?', 'Every salary, budget and loan saved on this device will be deleted. Download a backup first if you might want it back.', 'Delete everything')) {
            await this.data.clearAll();
            this.message.set({ text: 'All data deleted from this device.', error: false });
        }
    }

    private confirm(title: string, message: string, confirmLabel: string): Promise<boolean> {
        const data: ConfirmDialogData = { title, message, confirmLabel };
        return new Promise(resolve => this.dialog.open(ConfirmDialogComponent, { data, width: '420px' }).afterClosed().subscribe(ok => resolve(!!ok)));
    }
}
