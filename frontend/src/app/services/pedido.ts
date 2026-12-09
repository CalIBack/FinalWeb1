import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from './api';

export type EstadoPedido = 'pendiente' | 'en proceso' | 'listo' | 'enviado' | 'entregado' | 'cancelado';

export type MetodoEntrega = 'envio' | 'retiro';

export type MetodoPago = 'mercadopago' | 'transferencia';

export interface DatosTransferencia {
  titular: string;
  cuit: string;
  banco: string;
  alias: string;
  cbu: string;
}

export interface MediosPago {
  mercadopago_disponible: boolean;
  envio_costo: number;
  datos_transferencia: DatosTransferencia;
}

export interface DatosEntrega {
  metodo_entrega: MetodoEntrega;
  nombre_destinatario: string;
  telefono_contacto: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  codigo_postal: string;
  notas_entrega: string;
}

export interface ItemPedido {
  stock_id: number;
  producto_id: number;
  nombre: string;
  talle: string;
  cantidad: number;
  precio_unitario: number;
  stock_disponible: number;
  imagen: string;
}

export interface PermisosPedido {
  cancelar: boolean;          // mientras está pendiente o en preparación
  pagar: boolean;             // Mercado Pago pendiente
  subir_comprobante: boolean; // transferencia pendiente sin comprobante
}

export interface Pedido {
  id: number;
  usuario_id: number;
  detalles: string;
  total: number;
  estado: EstadoPedido;
  metodo_entrega: MetodoEntrega;
  nombre_destinatario: string | null;
  telefono_contacto: string | null;
  direccion: string | null;
  ciudad: string | null;
  provincia: string | null;
  codigo_postal: string | null;
  notas_entrega: string | null;
  fecha_pedido: string;
  fecha_actualizacion: string;
  metodo_pago: MetodoPago;
  tiene_comprobante: boolean;
  observacion_pago: string | null;     // por qué se rechazó el comprobante
  mp_orden_id: string | null;
  envio_costo: number | null;          // incluido en total
  datos_transferencia?: DatosTransferencia;
  cliente_nombre?: string;
  cliente_email?: string;
  items: ItemPedido[];
  permisos: PermisosPedido;
}

export interface PedidoCreado {
  id: number;
  mensaje: string;
  total_cobrado: number;
  metodo_pago: MetodoPago;
  envio_costo: number;
  datos_transferencia?: DatosTransferencia;
}

export interface NuevoPedido extends DatosEntrega {
  detalles: string;          // "idStock####idStock####..."
  metodo_pago: MetodoPago;
}

export function pedidoFinalizado(p: Pick<Pedido, 'estado'>): boolean {
  return p.estado === 'entregado' || p.estado === 'cancelado';
}

export function etapasPedido(p: Pick<Pedido, 'metodo_entrega'>): { estado: EstadoPedido; nombre: string }[] {
  const inicio: { estado: EstadoPedido; nombre: string }[] = [
    { estado: 'pendiente', nombre: 'Pago' },
    { estado: 'en proceso', nombre: 'En preparación' }
  ];
  if (p.metodo_entrega === 'retiro') {
    return [...inicio, { estado: 'listo', nombre: 'Listo para retirar' }, { estado: 'entregado', nombre: 'Retirado' }];
  }
  return [...inicio, { estado: 'enviado', nombre: 'Enviado' }, { estado: 'entregado', nombre: 'Entregado' }];
}

@Injectable({
  providedIn: 'root'
})
export class PedidoService {
  private http = inject(HttpClient);
  private api = `${API_URL}/pedidos`;

  listar(): Observable<Pedido[]> {
    return this.http.get<Pedido[]>(this.api);
  }

  obtener(id: number): Observable<Pedido> {
    return this.http.get<Pedido>(`${this.api}/${id}`);
  }

  crear(datos: NuevoPedido): Observable<PedidoCreado> {
    return this.http.post<PedidoCreado>(this.api, datos);
  }

  cambiarEstado(id: number, estado: EstadoPedido): Observable<{ id: number; mensaje: string; estado: EstadoPedido }> {
    return this.http.patch<{ id: number; mensaje: string; estado: EstadoPedido }>(`${this.api}/${id}`, { estado });
  }

  mediosPago(): Observable<MediosPago> {
    return this.http.get<MediosPago>(`${API_URL}/pagos`);
  }

  // Pide el link de pago, y guarda el número de orden por si Mercado Pago no lo manda al volver
  linkMercadoPago(id: number): Observable<{ url: string; orden_id: string }> {
    return this.http.post<{ url: string; orden_id: string }>(`${API_URL}/pagos/${id}`, {}).pipe(
      tap(respuesta => {
        try {
          sessionStorage.setItem(`sg_orden_${id}`, respuesta.orden_id);
        } catch {
          // Si el navegador no deja guardar, se sigue igual
        }
      })
    );
  }

  ordenGuardada(id: number): string {
    try {
      return sessionStorage.getItem(`sg_orden_${id}`) ?? '';
    } catch {
      return '';
    }
  }

  confirmarMercadoPago(id: number, orderId: string): Observable<{ estado_pago: string; estado_pedido: EstadoPedido }> {
    return this.http.patch<{ estado_pago: string; estado_pedido: EstadoPedido }>(`${API_URL}/pagos/${id}`, { order_id: orderId });
  }

  subirComprobante(id: number, archivo: File): Observable<{ mensaje: string }> {
    const datos = new FormData();
    datos.append('comprobante', archivo);
    return this.http.post<{ mensaje: string }>(`${API_URL}/comprobantes/${id}`, datos);
  }

  verComprobante(id: number): Observable<Blob> {
    return this.http.get(`${API_URL}/comprobantes/${id}`, { responseType: 'blob' });
  }

}

export function fechaHora(texto: string | null): string {
  if (!texto) return '';
  const d = new Date(texto.replace(' ', 'T'));
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) + ', ' +
    d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function entregaDesde(origen?: Partial<Record<keyof DatosEntrega, string | null>>): DatosEntrega {
  return {
    metodo_entrega: origen?.metodo_entrega === 'retiro' ? 'retiro' : 'envio',
    nombre_destinatario: origen?.nombre_destinatario ?? '',
    telefono_contacto: origen?.telefono_contacto ?? '',
    direccion: origen?.direccion ?? '',
    ciudad: origen?.ciudad ?? '',
    provincia: origen?.provincia ?? '',
    codigo_postal: origen?.codigo_postal ?? '',
    notas_entrega: origen?.notas_entrega ?? ''
  };
}

/** Misma validación de entrega que hace postPedidos en el backend */
export function validarEntrega(d: DatosEntrega): string | null {
  if (d.nombre_destinatario.trim().length < 2) return 'Indicá el nombre de quien recibe el pedido.';
  if (d.telefono_contacto.replace(/\D/g, '').length < 8) return 'Indicá un teléfono de contacto válido (mínimo 8 dígitos).';
  if (d.metodo_entrega === 'envio') {
    if (d.direccion.trim().length < 4) return 'Indicá la dirección de envío (calle, número, piso/depto).';
    if (d.ciudad.trim().length < 2) return 'Indicá la ciudad.';
    if (d.provincia.trim().length < 2) return 'Indicá la provincia.';
    if (!/^[A-Za-z0-9 ]{4,10}$/.test(d.codigo_postal.trim())) return 'El código postal no es válido.';
  }
  return null;
}
