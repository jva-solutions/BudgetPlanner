import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SalaryCalculationResult } from '../_models/ApiResponse/salaryCalculationResult';
import { SalaryCalculationSummary } from '../_models/ApiResponse/salaryCalculationSummary';
import { SalaryCalculatorParams } from '../_models/Params/salaryCalculatorParams';
import { ENVIRONMENT } from '../../../environments/environment';
import { HttpParamsService } from './httpParams.service';

const BASE_URL = ENVIRONMENT.apiUrl + '/api/salarycalculator';
const GET_SALARY_CALCULATION = BASE_URL + '/get-salary-calculation'
const GET_HISTORY = BASE_URL + '/history'

@Injectable({ providedIn: 'root' })
export class SalaryCalculatorService {
    constructor(private httpClient: HttpClient, private httpParamsService: HttpParamsService) { }

    calculateSalary(salaryCalculatorParams: SalaryCalculatorParams): Observable<SalaryCalculationResult> {
        const params = this.httpParamsService.toHttpParams({ ...salaryCalculatorParams });

        return this.httpClient.get<SalaryCalculationResult>(GET_SALARY_CALCULATION, { params }).pipe();
    }

    getHistory(): Observable<SalaryCalculationSummary[]> {
        return this.httpClient.get<SalaryCalculationSummary[]>(GET_HISTORY).pipe();
    }

    updateDescription(id: number, description: string): Observable<SalaryCalculationSummary> {
        return this.httpClient.patch<SalaryCalculationSummary>(`${BASE_URL}/${id}`, { description }).pipe();
    }

    /**
     * Overwrites a saved entry with the figures for these inputs. The API recalculates the taxes
     * itself, so what is stored always matches the inputs it is labelled with.
     */
    updateCalculation(id: number, salaryCalculatorParams: SalaryCalculatorParams): Observable<SalaryCalculationSummary> {
        return this.httpClient.put<SalaryCalculationSummary>(`${BASE_URL}/${id}`, salaryCalculatorParams).pipe();
    }

    deleteCalculation(id: number): Observable<void> {
        return this.httpClient.delete<void>(`${BASE_URL}/${id}`).pipe();
    }
}
