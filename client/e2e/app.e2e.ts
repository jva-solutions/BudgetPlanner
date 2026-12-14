import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { choose, fill, nameDialog, saveSalary } from './helpers';

test('salary: $60,000 in Florida paid every two weeks', async ({ page }) => {
    await page.goto('/salary-calculator');
    await fill(page, 'Yearly salary', 60000);
    await choose(page, 'State or territory', 'Florida');
    // 60,000 − 5,020 federal − 3,720 Social Security − 870 Medicare = 50,390 a year, ÷ 26
    await expect(page.getByLabel('Summary')).toContainText('$1,938.08');
    await expect(page.getByRole('row', { name: /Federal income tax/ })).toContainText('$5,020.00');
});

test('number fields select their value on focus, so typing replaces the 0', async ({ page }) => {
    await page.goto('/salary-calculator');
    const salary = page.getByRole('spinbutton', { name: 'Yearly salary' });
    await salary.click();
    // The 0 is selected right after the tap, so the first key replaces it.
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('0');
    await page.keyboard.type('60000');
    await expect(salary).toHaveValue('60000');
});

test('skip to content stays on the page and focuses the main content', async ({ page }) => {
    await page.goto('/salary-calculator');
    await page.getByRole('link', { name: 'Skip to content' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/salary-calculator$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Salary calculator');
    await expect(page.locator('#main')).toBeFocused();
});

// Issue #2: Cancel in the name dialog used to save anyway.
test('cancel in the name dialog saves nothing', async ({ page }) => {
    const cancel = async () => {
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toHaveCount(0);
    };

    await page.goto('/salary-calculator');
    await fill(page, 'Yearly salary', 60000);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await cancel();
    await page.reload();
    await expect(page.getByText('Nothing saved yet.')).toBeVisible();

    await saveSalary(page, 'Main job', 60000, 'Florida');
    await page.goto('/budget-calculator');
    await page.getByRole('button', { name: 'Create a budget' }).click();
    await cancel();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Create a budget' })).toBeVisible();

    await page.goto('/amortization-calculator');
    await fill(page, 'Loan amount', 12000);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await cancel();
    await page.reload();
    await expect(page.getByText('Nothing saved yet.')).toBeVisible();
});

test('salary: hourly pay with overtime, Puerto Rico toggle', async ({ page }) => {
    await page.goto('/salary-calculator');
    await choose(page, "How you're paid", 'Hourly');
    await fill(page, 'Hourly rate', 20);
    await fill(page, 'Overtime hours / week', 5);
    await choose(page, 'State or territory', 'Puerto Rico');
    await expect(page.getByText('Includes $7,800.00 a year of overtime.')).toBeVisible();
    await expect(page.getByRole('row', { name: /Federal income tax/ })).toContainText('$0.00');
    await page.getByRole('switch', { name: /US-source income/ }).click();
    await expect(page.getByRole('row', { name: /Federal income tax/ })).not.toContainText('$0.00');
});

test('salaries are saved, survive a reload and can be compared', async ({ page }) => {
    await saveSalary(page, 'Job A', 50000, 'Texas');
    await page.getByRole('button', { name: 'Start over' }).click();
    await saveSalary(page, 'Job B', 70000, 'New York');
    await page.reload();
    await page.getByRole('checkbox', { name: 'Compare Job A' }).check();
    await page.getByRole('checkbox', { name: 'Compare Job B' }).check();
    await expect(page.getByRole('table', { name: /Comparison/ })).toContainText('Take-home (year)');
});

test('budget: items, per paycheck totals and paycheck plan', async ({ page }) => {
    await saveSalary(page, 'Main job', 60000, 'Florida');
    await page.goto('/budget-calculator');
    await page.getByRole('button', { name: 'Create a budget' }).click();
    await nameDialog(page, 'Home');

    await page.getByRole('button', { name: 'Add item' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Rent');
    await dialog.getByRole('spinbutton', { name: 'Amount' }).fill('1300');
    await choose(page, "When it's paid", 'By a due date');
    await dialog.getByRole('spinbutton', { name: 'Due day of the month' }).fill('1');
    await dialog.getByRole('button', { name: 'Save' }).click();

    // 1,300 × 12 ÷ 26 = 600 per paycheck; 1,938.08 − 600 = 1,338.08 left
    await expect(page.getByLabel('Budget summary')).toContainText('$600.00');
    await expect(page.getByLabel('Budget summary')).toContainText('$1,338.08');

    await page.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Car');
    await dialog.getByRole('spinbutton', { name: 'Amount' }).fill('250');
    await choose(page, "When it's paid", 'From a paycheck');
    await choose(page, 'Paycheck of the month', '2nd paycheck');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('row', { name: /Car/ })).toContainText('2nd paycheck');

    // The payday is saved on the salary; every two weeks from Jan 8 -> Jan 22 is January's 2nd.
    await page.getByLabel('Next payday').fill('2027-01-08');
    await page.getByLabel('Next payday').press('Tab');
    await expect(page.getByText('Rent · due Feb 1')).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Fri, Jan 22' }).getByText('Car · 2nd paycheck')).toBeVisible();
    await expect(page.getByText(/Extra paycheck months/)).toBeVisible();

    await page.getByRole('button', { name: 'Add goal' }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'Goal' }).fill('Trip');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Trip')).toBeVisible();
});

test('budget: half each paycheck, a yearly bill, money set aside and marking a bill paid', async ({ page }) => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    const payday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
    const nextMonth = new Date(payday.getFullYear(), payday.getMonth() + 1, 1).toLocaleDateString('en-US', { month: 'long' });

    await saveSalary(page, 'Main job', 60000, 'Florida');
    await page.goto('/budget-calculator');
    await page.getByRole('button', { name: 'Create a budget' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Half');
    await dialog.getByRole('radio', { name: /Half each paycheck/ }).check();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Rent');
    await dialog.getByRole('spinbutton', { name: 'Amount' }).fill('1300');
    await choose(page, "When it's paid", 'By a due date');
    await dialog.getByRole('spinbutton', { name: 'Due day of the month' }).fill('10');
    await dialog.getByRole('button', { name: 'Save' }).click();

    // 1,300 ÷ 2 = 650 from each paycheck (not 1,300 × 12 ÷ 26 = 600).
    await expect(page.getByLabel('Budget summary')).toContainText('Set aside each paycheck');
    await expect(page.getByLabel('Budget summary')).toContainText('$650.00');

    await page.getByRole('button', { name: 'Add item' }).click();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Registration');
    await dialog.getByRole('spinbutton', { name: 'Amount' }).fill('120');
    await choose(page, 'How often', 'Yearly');
    await choose(page, 'Due month', nextMonth);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('row', { name: /Registration/ })).toContainText(`Sometime in ${nextMonth}`);

    await page.getByLabel('Next payday').fill(iso(payday));
    await page.getByLabel('Next payday').press('Tab');
    await expect(page.getByText(/Registration · possibly this paycheck/)).toBeVisible();

    await page.getByRole('spinbutton', { name: 'Money already set aside' }).fill('5000');
    await page.getByRole('spinbutton', { name: 'Money already set aside' }).press('Tab');
    await expect(page.getByText(/Your \$5,000\.00 covers every bill/)).toBeVisible();

    // Marking bills paid is off until the budget turns it on.
    await expect(page.getByRole('button', { name: /^Mark paid: Rent/ })).toHaveCount(0);
    await page.getByRole('switch', { name: "Track bills I've paid" }).click();
    await page.getByRole('button', { name: /^Mark paid: Rent/ }).first().click();
    await dialog.getByRole('spinbutton', { name: 'Amount paid' }).fill('1290');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Payment for Rent/ }).first()).toBeVisible();
    await expect(page.locator('.paycheck-list').getByText('$1,290.00')).toBeVisible();

    // The full plan (mode switch, notices, mark-paid buttons) passes the same checks as the empty pages.
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);

    // Switching to "by due date" brings back the average and the per-paycheck bills.
    await page.getByRole('radio', { name: 'By due date' }).or(page.getByRole('button', { name: 'By due date' })).first().click();
    await expect(page.getByLabel('Budget summary')).toContainText('Set aside per paycheck (average)');
});

test('budget: an even-it-out suggestion can be hidden for good and shown again', async ({ page }) => {
    await saveSalary(page, 'Main job', 60000, 'Florida');
    await page.goto('/budget-calculator');
    await page.getByRole('button', { name: 'Create a budget' }).click();
    await nameDialog(page, 'Home');
    const dialog = page.getByRole('dialog');
    for (const [name, amount, day] of [['Phone', 100, 20], ['Rent', 1200, 1], ['Car', 300, 30]] as const) {
        await page.getByRole('button', { name: 'Add item' }).click();
        await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
        await dialog.getByRole('spinbutton', { name: 'Amount' }).fill(String(amount));
        await choose(page, "When it's paid", 'By a due date');
        await dialog.getByRole('spinbutton', { name: 'Due day of the month' }).fill(String(day));
        await dialog.getByRole('button', { name: 'Save' }).click();
    }
    // A payday a few days out, so the plan does not depend on today's date running past it.
    const now = new Date();
    const payday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
    await page.getByLabel('Next payday').fill(`${payday.getFullYear()}-${String(payday.getMonth() + 1).padStart(2, '0')}-${String(payday.getDate()).padStart(2, '0')}`);
    await page.getByLabel('Next payday').press('Tab');

    const stop = page.getByRole('button', { name: /^Stop suggesting / }).first();
    await expect(stop).toBeVisible();
    const name = (await stop.getAttribute('aria-label'))!.replace('Stop suggesting ', '');
    await stop.click();
    await expect(page.getByRole('button', { name: `Stop suggesting ${name}` })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Show \d+ hidden suggestions?$/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: `Stop suggesting ${name}` })).toHaveCount(0);
    await page.getByRole('button', { name: /^Show \d+ hidden suggestions?$/ }).click();
    await expect(page.getByRole('button', { name: `Stop suggesting ${name}` })).toBeVisible();
});

test('loan: 0% APR, extra payments and add to budget', async ({ page }) => {
    await saveSalary(page, 'Main job', 60000, 'Florida');
    await page.goto('/budget-calculator');
    await page.getByRole('button', { name: 'Create a budget' }).click();
    await nameDialog(page, 'Home');

    await page.goto('/amortization-calculator');
    await fill(page, 'Loan amount', 12000);
    await fill(page, 'Term', 12);
    await choose(page, 'Unit', 'Months');
    await expect(page.getByLabel('Loan summary')).toContainText('$1,000.00');
    await expect(page.getByLabel('Loan summary')).toContainText('12 payments');

    await fill(page, 'Interest rate (APR)', 6);
    await fill(page, 'Extra payment each month', 500);
    await expect(page.getByText(/finishes \d+ months early/)).toBeVisible();

    await choose(page, 'Compare with budget', /Home/);
    await page.getByRole('button', { name: 'Add to budget' }).click();
    await expect(page.getByText('Added "Loan payment" in Home')).toBeVisible();
    await page.goto('/budget-calculator');
    await expect(page.getByRole('row', { name: /Loan payment/ })).toBeVisible();
});

test('tax brackets: state switch and sources', async ({ page }) => {
    await page.goto('/tax-brackets');
    await choose(page, 'State or territory', 'California');
    await expect(page.getByRole('cell', { name: '13.3%' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Tax Foundation/ })).toBeVisible();
    await choose(page, 'Filing status', 'Married filing jointly');
    await expect(page.getByText('$32,200')).toBeVisible();
});

test('data: backup download and delete all', async ({ page }) => {
    await saveSalary(page, 'Backup me', 40000, 'Ohio');
    await page.goto('/data');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download backup/ }).click();
    expect((await download).suggestedFilename()).toMatch(/^budget-planner-backup-\d{4}-\d{2}-\d{2}\.json$/);
    await page.getByRole('button', { name: /Delete all data/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click();
    await expect(page.getByText('0 salaries, 0 budgets, 0 loans')).toBeVisible();
});

for (const path of ['/', '/salary-calculator', '/budget-calculator', '/amortization-calculator', '/tax-brackets', '/data']) {
    test(`no WCAG A/AA violations on ${path}`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
}
