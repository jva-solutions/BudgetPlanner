import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavigationComponent } from './_shared/navigation/navigation.component';

@Component({
  imports: [RouterOutlet, NavigationComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
  host: { '(document:focusin)': 'selectNumber($event)' },
})
export class App {
  /**
   * Number fields start at 0. Selecting the whole value on focus means typing replaces it,
   * instead of having to place the cursor and delete the 0 (fiddly on a phone).
   */
  selectNumber(event: FocusEvent) {
    const input = event.target;
    if (input instanceof HTMLInputElement && input.type === 'number') {
      // After the tap's own mouseup, which would otherwise clear the selection on phones.
      setTimeout(() => { if (document.activeElement === input) { input.select(); } });
    }
  }
}
