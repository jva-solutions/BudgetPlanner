import { expect, Page } from '@playwright/test';

/** Picks an option in an Angular Material select found by its label. */
export async function choose(page: Page, label: string | RegExp, option: string | RegExp) {
    await page.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
}

export async function fill(page: Page, label: string | RegExp, value: string | number) {
    const input = page.getByRole('spinbutton', { name: label }).or(page.getByRole('textbox', { name: label })).first();
    await input.fill(String(value));
}

/** Names the thing in the dialog that is open, then confirms. */
export async function nameDialog(page: Page, name: string) {
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
}

export async function openMenu(page: Page) {
    if (await page.getByRole('button', { name: 'Open menu' }).isVisible()) {
        await page.getByRole('button', { name: 'Open menu' }).click();
    }
}

export async function saveSalary(page: Page, name: string, salary: number, state: string) {
    await page.goto('/salary-calculator');
    await fill(page, 'Yearly salary', salary);
    await choose(page, 'State or territory', state);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await nameDialog(page, name);
    await expect(page.getByRole('button', { name: new RegExp(name) }).first()).toBeVisible();
}
