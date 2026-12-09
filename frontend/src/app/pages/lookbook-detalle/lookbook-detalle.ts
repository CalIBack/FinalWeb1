import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Lookbook, LookbookService } from '../../services/lookbook';
import { LookbookGridComponent } from '../../shared/lookbook-grid/lookbook-grid';
import { Title } from '@angular/platform-browser';
import { tituloPagina } from '../../services/titulo';

@Component({
  selector: 'app-lookbook-detalle',
  standalone: true,
  imports: [RouterLink, LookbookGridComponent],
  templateUrl: './lookbook-detalle.html',
  styleUrl: './lookbook-detalle.scss'
})
export class LookbookDetalleComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private lookbookService = inject(LookbookService);
  private title = inject(Title);

  readonly lookbook = signal<Lookbook | null>(null);
  readonly cargando = signal(true);
  readonly noEncontrado = signal(false);

  readonly puedeEditar = computed(() => this.lookbook()?.acceso === 'duenio');

  readonly fecha = computed(() => {
    const lb = this.lookbook();
    if (!lb) return '';
    const fecha = new Date(lb.fecha_actualizacion.replace(' ', 'T'));
    return isNaN(fecha.getTime())
      ? ''
      : fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  });

  private suscripcion?: Subscription;

  ngOnInit(): void {
    this.suscripcion = this.route.paramMap.subscribe(params => {
      const id = Number(params.get('id'));
      this.cargar(id);
    });
  }

  ngOnDestroy(): void {
    this.suscripcion?.unsubscribe();
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.noEncontrado.set(false);

    if (!id) {
      this.cargando.set(false);
      this.noEncontrado.set(true);
      return;
    }

    this.lookbookService.obtener(id).subscribe({
      next: lookbook => {
        this.lookbook.set(lookbook);
        this.title.setTitle(tituloPagina(lookbook.titulo));
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.noEncontrado.set(true);
      }
    });
  }
}
