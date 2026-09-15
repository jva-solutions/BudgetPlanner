import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class HttpParamsService {

    toHttpParams(params: Record<string, unknown>): HttpParams {
        let httpParams = new HttpParams();

        Object.entries(params).forEach(([key, value]) => {
            if (value === null || value === undefined) {
                return;
            }

            if (value instanceof Date) {
                httpParams = httpParams.set(key, value.toISOString());
                return;
            }

            if (Array.isArray(value)) {
                value.forEach(item => httpParams = httpParams.append(key, String(item)));
                return;
            }

            httpParams = httpParams.set(key, String(value));
        });

        return httpParams;
    }
}
