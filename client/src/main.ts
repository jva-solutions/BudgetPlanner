import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { startCounter } from './app/_core/counter';

bootstrapApplication(App, appConfig)
  .then(() => startCounter())
  .catch((err) => console.error(err));
