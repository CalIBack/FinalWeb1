import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Producto, ProductoService, tieneStock } from '../../services/producto';
import { tieneDescuento } from '../../services/precio';
import { TarjetaProductoComponent } from '../../shared/tarjeta-producto/tarjeta-producto';
import { Aparecer } from '../../shared/aparecer';

// Una fila del inicio, con su título y los productos de su carrusel
interface Seccion {
  titulo: string;
  subtitulo: string;
  productos: Producto[];
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, TarjetaProductoComponent, Aparecer],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class HomeComponent implements OnInit {
  private productoService = inject(ProductoService);

  // Arrancan vacías, así los títulos se ven mientras cargan los productos
  readonly secciones = signal<Seccion[]>([
    { titulo: 'Seleccionados', subtitulo: 'Elegidos para tu impronta.', productos: [] },
    { titulo: 'Calzado', subtitulo: 'Pisada firme, huella inborrable.', productos: [] },
    { titulo: 'Piezas Únicas', subtitulo: 'No aptas para el estándar.', productos: [] }
  ]);

  ngOnInit(): void {
    this.productoService.listar().subscribe({
      next: todos => {
        const conStock = todos.filter(tieneStock);
        const zapatos = conStock.filter(p => p.categoria === 'zapatos');
        const piezas = conStock.filter(p => p.categoria === 'sacos' || p.categoria === 'camisas');

        this.secciones.set([
          // Los que tienen descuento van sueltos, cada color por separado
          { titulo: 'Seleccionados', subtitulo: 'Elegidos para tu impronta.', productos: conStock.filter(p => tieneDescuento(p.descuento)) },
          // Zapatos y piezas van agrupados, un modelo con varios colores es una sola tarjeta
          { titulo: 'Calzado', subtitulo: 'Pisada firme, huella inborrable.', productos: this.productoService.agruparPorModelo(zapatos) },
          { titulo: 'Piezas Únicas', subtitulo: 'No aptas para el estándar.', productos: this.productoService.agruparPorModelo(piezas) }
        ]);
      },
      error: err => console.error('Error al cargar el catálogo de productos', err)
    });
  }

  // Las flechas del carrusel corren la fila un ancho de pantalla para un lado o el otro
  desplazar(fila: HTMLElement, direccion: number): void {
    fila.scrollBy({ left: fila.clientWidth * direccion, behavior: 'smooth' });
  }
}
