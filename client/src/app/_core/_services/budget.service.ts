import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BudgetItem } from '../_models/ApiResponse/budgetItem';
import { BudgetSummary } from '../_models/ApiResponse/budgetSummary';
import { BudgetItemParams } from '../_models/Params/budgetItemParams';
import { BudgetItemUpdateParams } from '../_models/Params/budgetItemUpdateParams';
import { ENVIRONMENT } from '../../../environments/environment';
import { HttpParamsService } from './httpParams.service';

const BASE_URL = ENVIRONMENT.apiUrl + '/api/budget';
const ITEMS = BASE_URL + '/items'
const GET_SUMMARY = BASE_URL + '/summary'

@Injectable({ providedIn: 'root' })
export class BudgetService {
    constructor(private httpClient: HttpClient, private httpParamsService: HttpParamsService) { }

    getItems(salaryCalculationId: number): Observable<BudgetItem[]> {
        const params = this.httpParamsService.toHttpParams({ salaryCalculationId });

        return this.httpClient.get<BudgetItem[]>(ITEMS, { params }).pipe();
    }

    addItem(budgetItemParams: BudgetItemParams): Observable<BudgetItem> {
        return this.httpClient.post<BudgetItem>(ITEMS, budgetItemParams).pipe();
    }

    updateItem(id: number, changes: BudgetItemUpdateParams): Observable<BudgetItem> {
        return this.httpClient.patch<BudgetItem>(`${ITEMS}/${id}`, changes).pipe();
    }

    deleteItem(id: number): Observable<void> {
        return this.httpClient.delete<void>(`${ITEMS}/${id}`).pipe();
    }

    getSummary(salaryCalculationId: number): Observable<BudgetSummary> {
        const params = this.httpParamsService.toHttpParams({ salaryCalculationId });

        return this.httpClient.get<BudgetSummary>(GET_SUMMARY, { params }).pipe();
    }
}
