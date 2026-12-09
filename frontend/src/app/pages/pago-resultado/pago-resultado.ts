import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PedidoService } from '../../services/pedido';

type Resultado = 'verificando' | 'aprobado' | 'pendiente' | 'rechazado' | 'sin_pago' | 'error';

/** No se confía en el status de la URL: el backend consulta el pago a Mercado Pago */
@Component({
  selector: 'app-pago-resultado',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './pago-resultado.html',
  styleUrl: './pago-resultado.scss'
})
export class PagoResultadoComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private pedidoService = inject(PedidoService);

  readonly resultado = signal<Resultado>('verificando');
  readonly pedidoId = signal<number | null>(null);
  readonly mensajeError = signal('');
  readonly reintentando = signal(false);

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const pedidoId = Number(q.get('external_reference') || q.get('pedido'));
    const ordenId = q.get('order_id') || (pedidoId ? this.pedidoService.ordenGuardada(pedidoId) : '');

    if (!pedidoId) {
      this.resultado.set('error');
      this.mensajeError.set('No encontramos a qué pedido corresponde este pago.');
      return;
    }
    this.pedidoId.set(pedidoId);

    // Si volvió sin pagar, Mercado Pago manda payment_id=null y no hay orden que consultar
    if (!/^ORD\w+$/.test(ordenId)) {
      this.resultado.set('sin_pago');
      return;
    }

    this.pedidoService.confirmarMercadoPago(pedidoId, ordenId).subscribe({
      next: r => {
        if (r.estado_pedido === 'en proceso' || r.estado_pago === 'approved') this.resultado.set('aprobado');
        else if (r.estado_pago === 'pending') this.resultado.set('pendiente');
        else if (r.estado_pago === 'sin_pago') this.resultado.set('sin_pago');
        else this.resultado.set('rechazado');
      },
      error: err => {
        this.resultado.set('error');
        this.mensajeError.set(err?.error?.message || 'No pudimos verificar el pago.');
      }
    });
  }

  reintentar(): void {
    const id = this.pedidoId();
    if (!id) return;
    this.reintentando.set(true);
    this.pedidoService.linkMercadoPago(id).subscribe({
      next: ({ url }) => window.location.href = url,
      error: err => {
        this.reintentando.set(false);
        this.resultado.set('error');
        this.mensajeError.set(err?.error?.message || 'No pudimos abrir Mercado Pago.');
      }
    });
  }
}
