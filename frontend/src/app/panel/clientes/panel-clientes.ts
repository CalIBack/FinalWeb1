import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatearPrecio } from '../../services/precio';
import { urlDeFoto } from '../../services/api';
import { ClienteResumen, PanelService, fechaCorta } from '../../services/panel';
import { iniciales } from '../../services/perfil';

type Filtro = 'todos' | 'compradores' | 'admins' | 'suspendidos';

@Component({
  selector: 'app-panel-clientes',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-clientes.html',
  styleUrl: './panel-clientes.scss'
})
export class PanelClientesComponent implements OnInit {
  private panel = inject(PanelService);

  readonly precio = formatearPrecio;
  readonly fechaCorta = fechaCorta;
  readonly iniciales = iniciales;
  readonly urlDeFoto = urlDeFoto;

  readonly clientes = signal<ClienteResumen[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly buscar = signal('');
  readonly filtro = signal<Filtro>('todos');

  readonly visibles = computed(() => {
    const texto = this.buscar().trim().toLowerCase();
    return this.clientes().filter(c => {
      if (this.filtro() === 'compradores' && c.pedidos === 0) return false;
      if (this.filtro() === 'admins' && c.rol !== 'admin') return false;
      if (this.filtro() === 'suspendidos' && !c.suspendido) return false;
      return !texto || `${c.nombre_completo} ${c.email} ${c.telefono ?? ''}`.toLowerCase().includes(texto);
    });
  });

  readonly totales = computed(() => ({
    cuentas: this.clientes().length,
    compradores: this.clientes().filter(c => c.pedidos > 0).length,
    suspendidos: this.clientes().filter(c => c.suspendido).length
  }));

  ngOnInit(): void {
    this.panel.clientes().subscribe({
      next: lista => { this.clientes.set(lista); this.cargando.set(false); },
      error: () => { this.cargando.set(false); this.errorCarga.set('No se pudieron cargar los clientes.'); }
    });
  }
}
