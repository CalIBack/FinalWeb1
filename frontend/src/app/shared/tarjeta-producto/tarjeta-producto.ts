import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Producto, fotoPortada } from '../../services/producto';
import { etiquetaDescuento, formatearPrecio, precioConDescuento, tieneDescuento } from '../../services/precio';

// La tarjeta de un producto en el catálogo y en los carruseles del inicio
// Si agrupa varios colores de un modelo muestra 'Desde' y el precio más bajo
@Component({
  selector: 'app-tarjeta-producto',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './tarjeta-producto.html',
  styleUrl: './tarjeta-producto.scss',
  host: { '[class.is-compact]': 'compacta()' }
})
export class TarjetaProductoComponent {
  readonly producto = input.required<Producto>();
  readonly compacta = input(false);

  readonly precio = formatearPrecio;
  readonly fotoCargada = signal(false);

  readonly foto = computed(() => fotoPortada(this.producto()));
  readonly esGrupo = computed(() => (this.producto()._cantidadVariantes ?? 1) > 1);

  // La etiqueta '-15%' va solo en un producto suelto, en un grupo cada color puede tener otro descuento
  readonly etiqueta = computed(() => {
    if (this.esGrupo()) return '';
    return etiquetaDescuento(this.producto().descuento);
  });

  // El precio grande, con descuento
  readonly precioFinal = computed(() => {
    const p = this.producto();
    if (this.esGrupo()) return p._precioDesde ?? Number(p.precio);
    return precioConDescuento(p.precio, p.descuento);
  });

  // El precio tachado, sin descuento, solo si hay descuento
  readonly precioTachado = computed(() => {
    const p = this.producto();
    if (this.esGrupo()) {
      if (!p._tieneDescuentoDesde) return null;
      return p._precioDesdeOriginal ?? Number(p.precio);
    }
    if (!tieneDescuento(p.descuento)) return null;
    return Number(p.precio);
  });
}
