import { BudgetPlan, PlanLine, toIsoDate } from '../_core/_calc/budget';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Text escaped for an iCalendar value (RFC 5545 3.3.11). */
function text(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Long lines are folded at 75 characters, continuing with a space (RFC 5545 3.1). */
function fold(line: string): string {
    const parts: string[] = [];
    for (let rest = line; rest.length; rest = rest.slice(parts.length === 1 ? 75 : 74)) {
        parts.push((parts.length ? ' ' : '') + rest.slice(0, parts.length ? 74 : 75));
    }
    return parts.join('\r\n');
}

const day = (d: Date) => toIsoDate(d).replace(/-/g, '');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function event(uid: string, date: Date, summary: string, description: string, alarm: string, now: Date): string[] {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    return [
        'BEGIN:VEVENT',
        `UID:${uid}@budget-planner`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART;VALUE=DATE:${day(date)}`,
        `DTEND;VALUE=DATE:${day(next)}`,
        `SUMMARY:${text(summary)}`,
        `DESCRIPTION:${text(description)}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${text(summary)}`,
        `TRIGGER:${alarm}`,
        'END:VALARM',
        'END:VEVENT',
    ];
}

const billLine = (l: PlanLine) => `${l.name}: ${money.format(l.amount)}`;

/**
 * An .ics calendar of the plan's paydays (what to set aside, with a reminder that morning) and
 * bills not marked paid (a reminder the morning before). Bills due sometime in a month go on the
 * first paycheck that could pay them. Made on the device and saved as a file; nothing is sent.
 */
export function planCalendar(plan: BudgetPlan, budgetName: string, now = new Date()): string {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Budget Planner//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${text(budgetName)}`];
    for (const p of plan.paychecks) {
        const bills = p.lines.filter(l => !l.payment && l.occurrence);
        const summary = plan.mode === 'split' && p.extra
            ? 'Payday: extra paycheck, nothing to set aside'
            : `Payday: set aside ${money.format(p.setAside)}`;
        const description = bills.length ? `Bills from this paycheck:\n${bills.map(billLine).join('\n')}` : 'No bills due from this paycheck.';
        lines.push(...event(`payday-${day(p.payday)}`, p.payday, summary, description, 'PT9H', now));
        for (const b of bills) {
            const window = b.kind === 'window';
            const date = window ? b.options[0] : b.dueDate!;
            const summary = window ? `${b.name} is due this month (${money.format(b.amount)})` : `${b.name} due (${money.format(b.amount)})`;
            const description = window ? `Due sometime in the month. Planned from the ${toIsoDate(p.payday)} paycheck.` : `Paid from the ${toIsoDate(p.payday)} paycheck.`;
            lines.push(...event(`bill-${b.item!.id}-${b.occurrence}`, date, summary, description, '-PT15H', now));
        }
    }
    for (const b of plan.unpaid.filter(u => !u.overdue)) {
        lines.push(...event(`bill-${b.item!.id}-${b.occurrence}`, b.dueDate!, `${b.name} due (${money.format(b.amount)})`, 'Due before your next payday.', '-PT15H', now));
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
}
