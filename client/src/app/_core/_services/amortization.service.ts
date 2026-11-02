import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AmortizationGroupedResults } from '../_models/ApiResponse/amortizationTableResults';
import { AmortizationCalculationSummary } from '../_models/ApiResponse/amortizationCalculationSummary';
import { AmortizationCalculatorParams } from '../_models/Params/amortizationCalculatorParams';
import { ENVIRONMENT } from '../../../environments/environment';
import { HttpParamsService } from './httpParams.service';

const BASE_URL = ENVIRONMENT.apiUrl + '/api/amortization';
const GET_AMORTIZATION_TABLE = BASE_URL + '/get-amortization-table'
const GET_HISTORY = BASE_URL + '/history'
@Injectable({ providedIn: 'root' })
export class AmortizationService {
    httpParamsService = inject(HttpParamsService)
    constructor(private httpClient: HttpClient) { }


    getAmortizationTable(amortizationCalculatorParams: AmortizationCalculatorParams): Observable<AmortizationGroupedResults[]> {
        const params = this.httpParamsService.toHttpParams({ ...amortizationCalculatorParams });

        return this.httpClient.get<AmortizationGroupedResults[]>(GET_AMORTIZATION_TABLE, { params }).pipe();
    }

    getHistory(): Observable<AmortizationCalculationSummary[]> {
        return this.httpClient.get<AmortizationCalculationSummary[]>(GET_HISTORY).pipe();
    }

}