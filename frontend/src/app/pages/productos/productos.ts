import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Producto, ProductoService, tieneStock } from '../../services/producto';
import { tieneDescuento } from '../../services/precio';
import { TarjetaProductoComponent } from '../../shared/tarjeta-producto/tarjeta-producto';
import { Aparecer } from '../../shared/aparecer';

// Orden fijo de las categorías conocidas, una nueva aparece sola al final
const ORDEN_CATEGORIAS = ['ZAPATOS', 'SACOS', 'CAMISAS'];

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [FormsModule, TarjetaProductoComponent, Aparecer],
  templateUrl: './productos.html',
  styleUrl: './productos.scss'
})
export class ProductosComponent implements OnInit {
  private productoService = inject(ProductoService);
  private route = inject(ActivatedRoute);

  readonly productos = signal<Producto[]>([]);
  readonly busqueda = signal('');
  readonly categoriaActiva = signal('TODOS');
  readonly subcategoriaActiva = signal('TODAS');
  readonly menuAbierto = signal(false);

  // Las categorías salen de los productos con stock, más SELECCIONADOS si alguno tiene descuento
  readonly categorias = computed(() => {
    const conStock = this.productos().filter(tieneStock);
    const presentes = [...new Set(conStock.map(p => p.categoria.toUpperCase()))];

    presentes.sort((a, b) => {
      const posicionA = ORDEN_CATEGORIAS.includes(a) ? ORDEN_CATEGORIAS.indexOf(a) : ORDEN_CATEGORIAS.length;
      const posicionB = ORDEN_CATEGORIAS.includes(b) ? ORDEN_CATEGORIAS.indexOf(b) : ORDEN_CATEGORIAS.length;
      if (posicionA !== posicionB) return posicionA - posicionB;
      return a.localeCompare(b);
    });

    const lista = ['TODOS', ...presentes];
    if (conStock.some(p => tieneDescuento(p.descuento))) lista.push('SELECCIONADOS');
    return lista;
  });

  // Las subcategorías de la categoría elegida, como BORCEGO o MOCASIN dentro de ZAPATOS
  readonly subcategorias = computed(() => {
    const categoria = this.categoriaActiva();
    if (categoria === 'TODOS' || categoria === 'SELECCIONADOS') return [];

    const nombres = this.productos()
      .filter(p => p.categoria.toUpperCase() === categoria)
      .map(p => (p.subcategoria ?? '').toUpperCase())
      .filter(nombre => nombre.trim() !== '');

    if (nombres.length === 0) return [];
    return ['TODAS', ...new Set(nombres)];
  });

  // Los productos que pasan la búsqueda y los filtros, se recalcula solo cuando cambia cualquiera de ellos
  readonly productosFiltrados = computed(() => {
    const texto = this.busqueda().toLowerCase();
    const categoria = this.categoriaActiva();
    const subcategoria = this.subcategoriaActiva();

    return this.productos().filter(p => {
      if (!tieneStock(p)) return false;

      const coincide = p.nombre.toLowerCase().includes(texto)
        || p.subcategoria.toLowerCase().includes(texto)
        || p.modelo.toLowerCase().includes(texto);
      if (!coincide) return false;

      if (categoria === 'SELECCIONADOS' && !tieneDescuento(p.descuento)) return false;
      if (categoria !== 'TODOS' && categoria !== 'SELECCIONADOS' && p.categoria.toUpperCase() !== categoria) return false;
      if (subcategoria !== 'TODAS' && p.subcategoria.toUpperCase() !== subcategoria) return false;
      return true;
    });
  });

  ngOnInit(): void {
    // Los filtros pueden venir en la URL, como /productos?categoria=camisas desde el inicio
    this.route.queryParamMap.subscribe(params => {
      const categoria = (params.get('categoria') ?? 'TODOS').toUpperCase();
      this.categoriaActiva.set(categoria === 'SALE' ? 'SELECCIONADOS' : categoria);
      this.subcategoriaActiva.set((params.get('subcategoria') ?? 'TODAS').toUpperCase());
      this.busqueda.set(params.get('buscar') ?? '');
    });

    this.productoService.listar().subscribe({
      next: productos => this.productos.set(productos),
      error: err => console.error('Error al cargar el catálogo de productos', err)
    });
  }

  abrirCerrarMenu(): void {
    this.menuAbierto.set(!this.menuAbierto());
  }

  elegirCategoria(categoria: string): void {
    this.categoriaActiva.set(categoria);
    this.subcategoriaActiva.set('TODAS');
  }
}
