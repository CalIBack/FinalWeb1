import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { Navbar } from './shared/navbar/navbar';
import { CarritoPanelComponent } from './shared/carrito-panel/carrito-panel';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, CarritoPanelComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private router = inject(Router);

  // En el panel de administración no se muestran el navbar ni el carrito de la tienda
  readonly enPanel = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url.startsWith('/panel'))
    ),
    { initialValue: location.pathname.startsWith('/panel') }
  );

  // Barra fina arriba mientras se descarga una página que tarda, solo aparece si pasan más de 150 ms
  readonly cargandoPagina = signal(false);
  private demora?: ReturnType<typeof setTimeout>;

  constructor() {
    this.router.events.subscribe(e => {
      if (e instanceof NavigationStart) {
        clearTimeout(this.demora);
        this.demora = setTimeout(() => this.cargandoPagina.set(true), 150);
      } else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) {
        clearTimeout(this.demora);
        this.cargandoPagina.set(false);
      }
    });
  }
}
