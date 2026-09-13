import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { providePrimeNG } from 'primeng/config';
import Lara from '@primeuix/themes/lara'

export const appConfig: ApplicationConfig = {
  providers: [
    providePrimeNG({
      theme: {
        preset: Lara,
        options: {
          darkModeSelector: '.my-app-dark', // Your chosen class name
          cssLayer: {
            name: 'primeng',
            order: 'theme, base, primeng' // Tailwind v4 order
          }

        }
      },

      license: 'eyJpZCI6ImMwMWQ0MmIxLWFhMTctNDZjOC1iNmQyLTNiYTI5MWM4ZjkzMCIsInByb2R1Y3QiOiJwcmltZXVpIiwidGllciI6ImNvbW11bml0eSIsInR5cGUiOiJkZXYiLCJpYXQiOjE3ODg3OTM2NDcsImV4cCI6MTgyMDMyOTY0N30.Ew1hcS8RzLv20cJ8Yqo3lJbiv1jrn1Jx059K5WOpocJaKlwg2jlXdheIoRTUBf5uJIfgywNYCp0Zuk9Md_wuBg'

    }),
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes)
  ]
};
