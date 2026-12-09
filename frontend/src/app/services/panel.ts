import { Injectable, WritableSignal, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api';
import { Producto, TalleStock } from './producto';
import { Lookbook } from './lookbook';
import { EstadoPedido, Pedido } from './pedido';

export interface ProductoPanel extends Producto {
  visible: boolean;
  variaciones_stock: TalleStock[];
}

export interface ProductoGuardar {
  nombre: string;
  referencia: string;
  descripcion: string;
  precio: number;
  descuento: string;
  categoria: string;
  subcategoria: string;
  modelo: string;
  detalle: string;
  variante_destacada: boolean;
  visible: boolean;
  imagenes: string[];
  imagen_portada: string;
  variaciones_stock?: { talle: string; stock: number }[];   // solo al crear
}

export interface LookbookPanel extends Lookbook {
  autor_marca: boolean;
  veces_compartido?: number;
}

export interface ClienteResumen {
  id: number;
  nombre_completo: string;
  email: string;
  rol: 'cliente' | 'admin';
  foto_perfil: string | null;
  telefono: string | null;
  suspendido: boolean;
  motivo_suspension: string | null;
  fecha_registro: string;
  pedidos: number;
  total_gastado: number;
  ultimo_pedido: string | null;
  lookbooks_visibles: number;
}

export interface ClienteDetalle extends ClienteResumen {
  historial_pedidos: Pedido[];
  historial_lookbooks: { id: number; titulo: string; imagen_inspiracion: string | null; publico: boolean; fecha_actualizacion: string; veces_compartido: number }[];
}

// Los pedidos al backend que hace el panel de administración
// Ocultar el panel en Angular es solo comodidad, la seguridad es que el backend verifica el rol en cada endpoint
@Injectable({ providedIn: 'root' })
export class PanelService {
  private http = inject(HttpClient);
  private api = API_URL;

  pedidos(): Observable<Pedido[]> {
    return this.http.get<Pedido[]>(`${this.api}/pedidos?vista=todos`);
  }

  cambiarEstadoPedido(id: number, estado: EstadoPedido): Observable<unknown> {
    return this.http.patch(`${this.api}/pedidos/${id}`, { estado });
  }

  verComprobante(id: number): Observable<Blob> {
    return this.http.get(`${this.api}/comprobantes/${id}`, { responseType: 'blob' });
  }

  revisarComprobante(id: number, accion: 'aprobar' | 'rechazar', motivo = ''): Observable<{ mensaje: string }> {
    return this.http.patch<{ mensaje: string }>(`${this.api}/comprobantes/${id}`, { accion, motivo });
  }

  productos(): Observable<ProductoPanel[]> {
    return this.http.get<ProductoPanel[]>(`${this.api}/productos?vista=todos`);
  }

  producto(id: number): Observable<ProductoPanel> {
    return this.http.get<ProductoPanel>(`${this.api}/productos/${id}`);
  }

  crearProducto(datos: ProductoGuardar): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.api}/productos`, datos);
  }

  actualizarProducto(id: number, datos: Partial<ProductoGuardar>): Observable<unknown> {
    return this.http.patch(`${this.api}/productos/${id}`, datos);
  }

  eliminarProducto(id: number): Observable<unknown> {
    return this.http.delete(`${this.api}/productos/${id}`);
  }

  crearTalle(productoId: number, talle: string, stock: number): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.api}/stock`, { producto_id: productoId, talle, stock });
  }

  actualizarTalle(id: number, talle: string, stock: number): Observable<unknown> {
    return this.http.patch(`${this.api}/stock/${id}`, { talle, stock });
  }

  eliminarTalle(id: number): Observable<unknown> {
    return this.http.delete(`${this.api}/stock/${id}`);
  }

  imagenesCarpeta(categoria: string, modelo: string, detalle: string): Observable<{ carpeta: string; archivos: string[] }> {
    const params = { categoria, modelo, detalle };
    return this.http.get<{ carpeta: string; archivos: string[] }>(`${this.api}/imagenes`, { params });
  }

  subirImagenProducto(archivo: File, categoria: string, modelo: string, detalle: string): Observable<{ archivo: string; ruta: string }> {
    const datos = new FormData();
    datos.append('imagen', archivo);
    datos.append('categoria', categoria);
    datos.append('modelo', modelo);
    datos.append('detalle', detalle);
    return this.http.post<{ archivo: string; ruta: string }>(`${this.api}/imagenes`, datos);
  }

  lookbooksPropios(): Observable<LookbookPanel[]> {
    return this.http.get<LookbookPanel[]>(`${this.api}/lookbooks?vista=mios`);
  }

  lookbooksComunidad(): Observable<LookbookPanel[]> {
    return this.http.get<LookbookPanel[]>(`${this.api}/lookbooks?vista=todos`);
  }

  publicarLookbook(id: number, publico: boolean): Observable<unknown> {
    return this.http.patch(`${this.api}/lookbooks/${id}`, { publico });
  }

  eliminarLookbook(id: number): Observable<unknown> {
    return this.http.delete(`${this.api}/lookbooks/${id}`);
  }

  clientes(): Observable<ClienteResumen[]> {
    return this.http.get<ClienteResumen[]>(`${this.api}/clientes`);
  }

  cliente(id: number): Observable<ClienteDetalle> {
    return this.http.get<ClienteDetalle>(`${this.api}/clientes/${id}`);
  }

  actualizarUsuario(id: number, cambios: { rol?: 'cliente' | 'admin'; suspendido?: boolean; motivo_suspension?: string }): Observable<unknown> {
    return this.http.patch(`${this.api}/usuarios/${id}`, cambios);
  }

  eliminarUsuario(id: number): Observable<unknown> {
    return this.http.delete(`${this.api}/usuarios/${id}`);
  }
}

// Un aviso arriba de las pantallas del panel, en verde si salió bien y en rojo si es un error
export interface AvisoPanel {
  texto: string;
  error?: boolean;
}

// Crea el aviso de una pantalla, los de éxito se borran solos a los 5 segundos y los de error quedan
// effect vuelve a correr cada vez que cambia el aviso, si llega otro antes se cancela el temporizador anterior
export function crearAviso(): WritableSignal<AvisoPanel | null> {
  const aviso = signal<AvisoPanel | null>(null);
  effect(onCleanup => {
    const actual = aviso();
    if (!actual || actual.error) return;
    const temporizador = setTimeout(() => aviso.set(null), 5000);
    onCleanup(() => clearTimeout(temporizador));
  });
  return aviso;
}

// '2026-12-08 21:30:00' queda '8 dic 2026'
export function fechaCorta(texto: string | null | undefined): string {
  if (!texto) return '—';
  const fecha = new Date(texto.replace(' ', 'T'));
  if (isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
}
