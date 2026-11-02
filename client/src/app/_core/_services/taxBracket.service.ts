import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TaxBracket } from '../_models/ApiResponse/taxBracket';
import { ENVIRONMENT } from '../../../environments/environment';

const BASE_URL = ENVIRONMENT.apiUrl + '/api/taxbrackets';
const GET_TAX_BRACKETS = BASE_URL + '/get-tax-brackets'

@Injectable({ providedIn: 'root' })
export class TaxBracketService {
    constructor(private httpClient: HttpClient) { }

    getAllTaxBrackets(): Observable<TaxBracket[]> {
        return this.httpClient.get<TaxBracket[]>(GET_TAX_BRACKETS).pipe();
    }
}
