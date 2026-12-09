import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { urlDeFoto } from '../../services/api';
import { LookbookPanel, PanelService, fechaCorta, crearAviso } from '../../services/panel';

type Pestania = 'marca' | 'comunidad';

@Component({
  selector: 'app-panel-lookbooks',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './panel-lookbooks.html',
  styleUrl: './panel-lookbooks.scss'
})
export class PanelLookbooksComponent implements OnInit {
  private panel = inject(PanelService);

  readonly fechaCorta = fechaCorta;

  readonly pestania = signal<Pestania>('marca');
  readonly propios = signal<LookbookPanel[]>([]);
  readonly comunidad = signal<LookbookPanel[]>([]);
  readonly cargando = signal(true);
  readonly aviso = crearAviso();
  readonly procesando = signal<number | null>(null);

  ngOnInit(): void {
    this.cargar();
  }

  // Pide las dos listas a la vez, forkJoin espera a que lleguen las dos
  private cargar(): void {
    forkJoin({
      propios: this.panel.lookbooksPropios(),
      comunidad: this.panel.lookbooksComunidad()
    }).subscribe({
      next: listas => {
        this.propios.set(listas.propios);
        this.comunidad.set(listas.comunidad);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });
  }

  readonly urlDeFoto = urlDeFoto;

  publicar(lb: LookbookPanel, publico: boolean): void {
    this.accion(lb, this.panel.publicarLookbook(lb.id, publico),
      publico ? `"${lb.titulo}" ya está en la galería.` : `"${lb.titulo}" se ocultó de la galería.`);
  }

  eliminar(lb: LookbookPanel, ajeno: boolean): void {
    const texto = ajeno
      ? `¿Eliminar "${lb.titulo}" de ${lb.autor_nombre}? Se borra también para su autor y para quienes lo tenían compartido. No se puede deshacer.`
      : `¿Eliminar "${lb.titulo}"? No se puede deshacer.`;
    if (!confirm(texto)) return;
    this.accion(lb, this.panel.eliminarLookbook(lb.id), `"${lb.titulo}" eliminado.`);
  }

  private accion(lb: LookbookPanel, pedido: ReturnType<PanelService['eliminarLookbook']>, texto: string): void {
    this.procesando.set(lb.id);
    pedido.subscribe({
      next: () => {
        this.procesando.set(null);
        this.aviso.set({ texto });
        this.cargar();
      },
      error: err => {
        this.procesando.set(null);
        this.aviso.set({ texto: err?.error?.message || 'No se pudo completar la acción.', error: true });
      }
    });
  }
}
