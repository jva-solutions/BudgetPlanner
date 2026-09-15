import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SalaryCalculationResult } from '../_models/ApiResponse/salaryCalculationResult';
import { SalaryCalculationSummary } from '../_models/ApiResponse/salaryCalculationSummary';
import { SalaryCalculatorParams } from '../_models/Params/salaryCalculatorParams';
import { ENVIRONMENT } from '../../../environment';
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
}
