import { Component, HostListener, computed, input, output, signal } from '@angular/core';
import { urlDeFoto } from '../../services/api';

/** Fotos del lookbook en una grilla pareja, en el orden en que se subieron. Al tocar una se abre en grande */
@Component({
  selector: 'app-lookbook-grid',
  standalone: true,
  templateUrl: './lookbook-grid.html',
  styleUrl: './lookbook-grid.scss'
})
export class LookbookGridComponent {
  readonly fotos = input<string[]>([]);
  /** En el editor: cada foto tiene su botón para quitarla */
  readonly editable = input(false);
  /** En las tarjetas del listado: las primeras cuatro, sin visor */
  readonly miniatura = input(false);

  readonly quitar = output<number>();

  readonly mostradas = computed(() => this.miniatura() ? this.fotos().slice(0, 4) : this.fotos());
  readonly abierta = signal<number | null>(null);   // la foto que se ve en grande, o null si ninguna

  readonly urlDeFoto = urlDeFoto;

  abrir(indice: number): void {
    if (!this.editable() && !this.miniatura()) this.abierta.set(indice);
  }

  navegar(paso: number, evento: Event): void {
    evento.stopPropagation();
    const total = this.fotos().length;
    // Con % al pasar la última vuelve a la primera, y al revés
    this.abierta.update(i => i === null ? null : (i + paso + total) % total);
  }

  @HostListener('document:keydown', ['$event'])
  alTeclear(evento: KeyboardEvent): void {
    if (this.abierta() === null) return;
    if (evento.key === 'Escape') this.abierta.set(null);
    else if (evento.key === 'ArrowRight') this.navegar(1, evento);
    else if (evento.key === 'ArrowLeft') this.navegar(-1, evento);
  }
}
