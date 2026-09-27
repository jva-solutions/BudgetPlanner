/** A partial update - send only the fields being changed; anything omitted is left as it is. */
export interface BudgetItemUpdateParams {
    isIncluded?: boolean;
    description?: string;
    monthlyAmount?: number;
}
