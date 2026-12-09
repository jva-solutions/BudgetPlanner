import { progressiveTax } from './progressiveTax';

const brackets = [{ rate: 10, over: 0 }, { rate: 20, over: 10000 }, { rate: 30, over: 50000 }];

describe('progressiveTax', () => {
    it('taxes nothing at zero income', () => {
        const r = progressiveTax(0, brackets, 'X');
        expect(r.tax).toBe(0);
        expect(r.rows).toEqual([]);
        expect(r.marginalRate).toBe(10);
    });

    it('fills brackets in order', () => {
        const r = progressiveTax(60000, brackets, 'X');
        expect(r.tax).toBeCloseTo(1000 + 8000 + 3000, 6);
        expect(r.rows.map(x => x.amountInBracket)).toEqual([10000, 40000, 10000]);
        expect(r.rows.at(-1)!.to).toBeNull();
        expect(r.marginalRate).toBe(30);
    });

    it('uses the higher rate for the next dollar at an exact threshold', () => {
        const r = progressiveTax(10000, brackets, 'X');
        expect(r.tax).toBeCloseTo(1000, 6);
        expect(r.marginalRate).toBe(20);
    });

    it('treats income below a table that starts above $0 as untaxed', () => {
        const r = progressiveTax(30000, [{ rate: 2.75, over: 26050 }], 'OH');
        expect(r.tax).toBeCloseTo(3950 * 0.0275, 6);
        expect(progressiveTax(1000, [{ rate: 2.75, over: 26050 }], 'OH').marginalRate).toBe(0);
    });

    it('ignores negative income and unsorted input', () => {
        expect(progressiveTax(-5, brackets, 'X').tax).toBe(0);
        expect(progressiveTax(60000, [...brackets].reverse(), 'X').tax).toBeCloseTo(12000, 6);
    });
});
