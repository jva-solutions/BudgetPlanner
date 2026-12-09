import { slug, toCsv } from './download';

describe('toCsv', () => {
    it('quotes commas, quotes and new lines and rounds numbers', () => {
        expect(toCsv([['a,b', 'say "hi"', 1.005, null], ['x\ny', 2, undefined, 3]]))
            .toBe('"a,b","say ""hi""",1,\r\n"x\ny",2,,3\r\n');
    });

    it('neutralises spreadsheet formulas', () => {
        expect(toCsv([['=SUM(A1)', '-5']])).toBe("'=SUM(A1),'-5\r\n");
    });

    it('makes file-safe names', () => {
        expect(slug('My Budget #2!')).toBe('my-budget-2');
        expect(slug('***')).toBe('export');
    });
});
