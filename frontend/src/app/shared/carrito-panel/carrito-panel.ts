import { Component, DestroyRef, HostListener, effect, inject } from '@angular/core';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';
import { CarritoService } from '../../services/carrito';
import { formatearPrecio } from '../../services/precio';

/** Va en app.html: el backdrop-filter del navbar rompe el position: fixed */

@Component({
  selector: 'app-carrito-panel',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './carrito-panel.html',
  styleUrl: './carrito-panel.scss'
})
export class CarritoPanelComponent {
  readonly carrito = inject(CarritoService);
  private router = inject(Router);

  readonly precio = formatearPrecio;

  constructor() {
    this.router.events.pipe(
      filter(evento => evento instanceof NavigationStart),
      takeUntilDestroyed(inject(DestroyRef))
    ).subscribe(() => this.carrito.panelAbierto.set(false));

    effect(() => {
      document.body.style.overflow = this.carrito.panelAbierto() ? 'hidden' : '';
    });
  }

  cerrar(): void {
    this.carrito.panelAbierto.set(false);
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.carrito.panelAbierto()) this.cerrar();
  }
}
