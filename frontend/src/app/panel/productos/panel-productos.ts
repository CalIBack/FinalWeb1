import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { formatearPrecio, precioConDescuento } from '../../services/precio';
import { PanelService, ProductoPanel } from '../../services/panel';
import { fotoPortada } from '../../services/producto';

type Filtro = 'todos' | 'tienda' | 'ocultos' | 'sin-stock' | 'stock-bajo';

const STOCK_BAJO = 3;
@Component({
  selector: 'app-panel-productos',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-productos.html',
  styleUrl: './panel-productos.scss'
})
export class PanelProductosComponent implements OnInit {
  private panel = inject(PanelService);
  private router = inject(Router);

  readonly precio = formatearPrecio;
  readonly stockBajo = STOCK_BAJO;

  readonly productos = signal<ProductoPanel[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly buscar = signal('');
  readonly categoria = signal('');
  readonly filtro = signal<Filtro>('todos');

  readonly categorias = computed(() => [...new Set(this.productos().map(p => p.categoria))].sort());

  readonly visibles = computed(() => {
    const texto = this.buscar().trim().toLowerCase();
    return this.productos().filter(p => {
      if (this.categoria() && p.categoria !== this.categoria()) return false;
      const stock = this.stockTotal(p);
      const filtro = this.filtro();
      if (filtro === 'tienda' && !p.visible) return false;
      if (filtro === 'ocultos' && p.visible) return false;
      if (filtro === 'sin-stock' && stock > 0) return false;
      if (filtro === 'stock-bajo' && (stock === 0 || stock > STOCK_BAJO)) return false;

      // La búsqueda mira el id, el nombre y la carpeta, todo junto en un texto
      if (!texto) return true;
      const todo = `${p.id} ${p.nombre} ${p.categoria} ${p.subcategoria} ${p.modelo} ${p.detalle}`;
      return todo.toLowerCase().includes(texto);
    });
  });

  ngOnInit(): void {
    this.panel.productos().subscribe({
      next: lista => {
        this.productos.set(lista);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar los productos.');
      }
    });
  }

  imagen(producto: ProductoPanel): string {
    return fotoPortada(producto);
  }

  carpeta(p: ProductoPanel): string {
    return [p.categoria, p.modelo, p.detalle].filter(Boolean).join(' / ');
  }

  stockTotal(producto: ProductoPanel): number {
    let total = 0;
    for (const talle of producto.variaciones_stock ?? []) total += talle.stock;
    return total;
  }

  precioFinal(p: ProductoPanel): number {
    return precioConDescuento(p.precio, p.descuento);
  }

  abrir(p: ProductoPanel): void {
    this.router.navigate(['/panel/productos', p.id]);
  }

  sinFoto(evento: Event): void {
    (evento.target as HTMLImageElement).style.visibility = 'hidden';
  }
}
