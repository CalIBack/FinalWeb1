import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth/auth';
import { Lookbook, LookbookService, VistaLookbooks } from '../../services/lookbook';
import { LookbookGridComponent } from '../../shared/lookbook-grid/lookbook-grid';
import { Aparecer } from '../../shared/aparecer';

@Component({
  selector: 'app-lookbooks',
  standalone: true,
  imports: [RouterLink, LookbookGridComponent, Aparecer],
  templateUrl: './lookbooks.html',
  styleUrl: './lookbooks.scss'
})
export class LookbooksComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private lookbookService = inject(LookbookService);
  readonly auth = inject(AuthService);

  readonly vista = signal<VistaLookbooks>('publicos');
  readonly tarjetas = signal<Lookbook[]>([]);
  readonly cargando = signal(false);
  readonly error = signal('');

  private suscripcion?: Subscription;

  ngOnInit(): void {
    // La pestaña va en la URL (?vista=mios) para que funcione 'atrás'
    this.suscripcion = this.route.queryParamMap.subscribe(params => {
      const pedida = params.get('vista');
      const vista: VistaLookbooks = pedida === 'mios' || pedida === 'compartidos' ? pedida : 'publicos';

      if (vista !== 'publicos' && !this.auth.estaLogueado()) {
        this.router.navigate(['/login'], { queryParams: { volverA: `/lookbooks?vista=${vista}` } });
        return;
      }

      this.vista.set(vista);
      this.cargar();
    });
  }

  ngOnDestroy(): void {
    this.suscripcion?.unsubscribe();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.tarjetas.set([]);

    this.lookbookService.listar(this.vista()).subscribe({
      next: lista => {
        this.tarjetas.set(lista);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.error.set('No pudimos cargar los lookbooks. Intentá de nuevo en un momento.');
      }
    });
  }

  cambiarVista(vista: VistaLookbooks): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { vista: vista === 'publicos' ? null : vista }
    });
  }

  crear(): void {
    if (this.auth.estaLogueado()) {
      this.router.navigate(['/lookbooks', 'nuevo']);
    } else {
      this.router.navigate(['/login'], { queryParams: { volverA: '/lookbooks/nuevo' } });
    }
  }

  quitarDeMiLista(lookbook: Lookbook, evento: Event): void {
    // El botón está dentro del enlace de la tarjeta
    evento.preventDefault();
    evento.stopPropagation();

    const compartidoId = lookbook.compartido_id;
    if (!compartidoId || !confirm(`¿Quitar "${lookbook.titulo}" de tu lista?`)) return;

    this.lookbookService.dejarDeCompartir(compartidoId).subscribe({
      next: () => this.tarjetas.update(lista => lista.filter(l => l !== lookbook)),
      error: () => this.error.set('No se pudo quitar el lookbook de tu lista.')
    });
  }

  mensajeVacio(): string {
    switch (this.vista()) {
      case 'mios': return 'Todavía no armaste ningún lookbook.';
      case 'compartidos': return 'Nadie te compartió un lookbook todavía.';
      default: return 'La comunidad todavía no publicó lookbooks. ¿Querés ser el primero?';
    }
  }
}
