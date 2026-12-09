/** Saves text as a file through the browser. Nothing leaves the device. */
export function downloadFile(filename: string, content: string, type = 'text/plain'): void {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** RFC 4180 CSV. Numbers are written as-is so spreadsheets can sum them. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
    const cell = (value: string | number | null | undefined) => {
        if (value === null || value === undefined) {
            return '';
        }
        if (typeof value === 'number') {
            return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : '';
        }
        // Guard against spreadsheet formula injection from user-typed names.
        const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]): void {
    downloadFile(filename, toCsv(rows), 'text/csv;charset=utf-8');
}

export function slug(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export';
}
