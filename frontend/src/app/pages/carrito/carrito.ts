import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth/auth';
import { CarritoService } from '../../services/carrito';
import { DatosEntrega, DatosTransferencia, MediosPago, MetodoEntrega, MetodoPago, PedidoService, entregaDesde, validarEntrega } from '../../services/pedido';
import { formatearPrecio } from '../../services/precio';
import { PagoTransferenciaComponent } from '../../shared/pago-transferencia/pago-transferencia';

interface PedidoConfirmado {
  id: number;
  total: number;
  metodo: 'envio' | 'retiro';
  datosTransferencia?: DatosTransferencia;
  errorPago?: string;          // Mercado Pago no abrió, se puede pagar desde Mis pedidos
}

// El carrito y la compra, con los productos, los datos de entrega y la forma de pago

@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [FormsModule, RouterLink, PagoTransferenciaComponent],
  templateUrl: './carrito.html',
  styleUrl: './carrito.scss'
})
export class CarritoComponent implements OnInit {
  readonly carrito = inject(CarritoService);
  readonly auth = inject(AuthService);
  private pedidoService = inject(PedidoService);

  readonly precio = formatearPrecio;
  // Los datos de entrega arrancan con el nombre del usuario como destinatario
  readonly entrega = signal<DatosEntrega>(entregaDesde({ nombre_destinatario: this.auth.usuario()?.nombre ?? '' }));
  readonly medios = signal<MediosPago | null>(null);
  readonly metodoPago = signal<MetodoPago>('mercadopago');

  readonly avisos = signal<string[]>([]);          // 'El precio de X cambió', etc
  readonly revisando = signal(true);               // mientras se revalidan precios y stock
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly confirmado = signal<PedidoConfirmado | null>(null);
  readonly comprobanteEnviado = signal(false);

  // Mismo cálculo que el backend al crear el pedido, el retiro en el local no paga envío
  readonly costoEnvio = computed(() => {
    if (this.entrega().metodo_entrega !== 'envio') return 0;
    return this.medios()?.envio_costo ?? 0;
  });
  readonly totalFinal = computed(() => this.carrito.subtotal() + this.costoEnvio());

  readonly errorEntrega = computed(() => validarEntrega(this.entrega()));

  readonly puedeConfirmar = computed(() => {
    if (!this.auth.estaLogueado()) return false;
    if (this.carrito.items().length === 0) return false;
    if (this.errorEntrega()) return false;                 // faltan datos de entrega
    if (this.enviando() || this.revisando()) return false;
    const medios = this.medios();
    if (!medios) return false;                             // todavía no llegaron las formas de pago
    if (this.metodoPago() === 'mercadopago' && !medios.mercadopago_disponible) return false;
    return true;
  });

  ngOnInit(): void {
    // Precio y stock pueden haber cambiado desde que se agregó al carrito
    this.carrito.revalidar().subscribe({
      next: avisos => { this.avisos.set(avisos); this.revisando.set(false); },
      error: () => this.revisando.set(false)
    });
    this.pedidoService.mediosPago().subscribe(medios => {
      this.medios.set(medios);
      if (!medios.mercadopago_disponible) this.metodoPago.set('transferencia');
    });
  }

  cambiarMetodoEntrega(metodo: MetodoEntrega): void {
    this.entrega.update(datos => ({ ...datos, metodo_entrega: metodo }));
  }

  // Cambia un campo de la entrega, como cambiarEntrega('ciudad', 'CABA')
  cambiarEntrega(campo: keyof DatosEntrega, valor: string): void {
    this.entrega.update(datos => ({ ...datos, [campo]: valor }));
  }

  confirmar(): void {
    if (!this.puedeConfirmar()) return;
    this.error.set('');
    this.enviando.set(true);

    const metodo = this.entrega().metodo_entrega;
    const nuevoPedido = {
      ...this.entrega(),
      detalles: this.carrito.detallesParaPedido(),
      metodo_pago: this.metodoPago()
    };

    this.pedidoService.crear(nuevoPedido).subscribe({
      next: respuesta => {
        this.carrito.vaciar();
        const pedido: PedidoConfirmado = {
          id: respuesta.id,
          total: respuesta.total_cobrado,
          metodo,
          datosTransferencia: respuesta.datos_transferencia
        };
        // Con Mercado Pago se va a pagar a su página, con transferencia se muestran los datos de la cuenta
        if (respuesta.metodo_pago === 'mercadopago') {
          this.irAMercadoPago(pedido);
        } else {
          this.enviando.set(false);
          this.confirmado.set(pedido);
          window.scrollTo({ top: 0 });
        }
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err?.error?.message || 'No pudimos registrar el pedido. Intentá de nuevo.');
        // 409, alguien compró lo último mientras tanto, se revalida para mostrar qué cambió
        if (err?.status === 409) this.carrito.revalidar().subscribe(avisos => this.avisos.set(avisos));
      }
    });
  }

  // Si Mercado Pago no abre, el pedido ya quedó creado y se puede pagar después desde Mis pedidos
  irAMercadoPago(pedido: PedidoConfirmado): void {
    this.pedidoService.linkMercadoPago(pedido.id).subscribe({
      next: ({ url }) => window.location.href = url,
      error: err => {
        this.enviando.set(false);
        this.confirmado.set({ ...pedido, errorPago: err?.error?.message || 'No pudimos abrir Mercado Pago.' });
        window.scrollTo({ top: 0 });
      }
    });
  }
}
