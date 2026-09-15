export interface TaxBracket {
    id: number
    jurisdiction: string
    minIncome: number
    maxIncome: number | null
    rate: number
}
