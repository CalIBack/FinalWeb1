import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api';

export type AccesoLookbook = 'duenio' | 'admin' | 'compartido' | 'publico';
export type VistaLookbooks = 'publicos' | 'mios' | 'compartidos';

export interface Lookbook {
  id: number;
  usuario_creador_id: number;
  titulo: string;
  imagen_inspiracion: string | null;
  descripcion: string | null;
  fotos: string[];                  // rutas, en el orden en que se subieron
  publico: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
  autor_nombre: string;
  autor_foto: string | null;
  autor_marca?: boolean;            // lo hizo el admin: se firma "Somos Gentleman"
  compartido_id?: number;           // solo en la vista "compartidos conmigo"
  acceso?: AccesoLookbook;
}

export interface LookbookGuardar {
  titulo: string;
  descripcion: string;
  fotos: string[];
  publico: boolean;
}

export interface UsuarioDirectorio {
  id: number;
  nombre_completo: string;
  foto_perfil: string | null;
}

export interface Compartido {
  id: number;
  usuario_receptor_id: number;
  nombre_completo: string;
  foto_perfil: string | null;
  fecha_compartido: string;
}

export interface ImagenSubida {
  ruta: string;
}

@Injectable({
  providedIn: 'root'
})
export class LookbookService {
  private http = inject(HttpClient);
  private api = API_URL;

  // La galería es /lookbooks sin nada, las otras vistas van como ?vista=mios o ?vista=compartidos
  listar(vista: VistaLookbooks): Observable<Lookbook[]> {
    if (vista === 'publicos') return this.http.get<Lookbook[]>(`${this.api}/lookbooks`);
    return this.http.get<Lookbook[]>(`${this.api}/lookbooks`, { params: { vista } });
  }

  obtener(id: number): Observable<Lookbook> {
    return this.http.get<Lookbook>(`${this.api}/lookbooks/${id}`);
  }

  crear(datos: LookbookGuardar): Observable<{ id: number; mensaje: string }> {
    return this.http.post<{ id: number; mensaje: string }>(`${this.api}/lookbooks`, datos);
  }

  actualizar(id: number, datos: Partial<LookbookGuardar>): Observable<{ id: number; mensaje: string }> {
    return this.http.patch<{ id: number; mensaje: string }>(`${this.api}/lookbooks/${id}`, datos);
  }

  eliminar(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.api}/lookbooks/${id}`);
  }

  subirImagen(archivo: File): Observable<ImagenSubida> {
    const formulario = new FormData();
    formulario.append('imagen', archivo);
    return this.http.post<ImagenSubida>(`${this.api}/upload`, formulario);
  }

  buscarUsuarios(texto: string): Observable<UsuarioDirectorio[]> {
    return this.http.get<UsuarioDirectorio[]>(`${this.api}/directorio`, { params: { q: texto } });
  }

  listarCompartidos(lookbookId: number): Observable<Compartido[]> {
    return this.http.get<Compartido[]>(`${this.api}/compartidos`, { params: { lookbook_id: lookbookId } });
  }

  compartir(lookbookId: number, usuarioId: number): Observable<{ id: number; mensaje: string }> {
    return this.http.post<{ id: number; mensaje: string }>(`${this.api}/compartidos`, {
      lookbook_id: lookbookId,
      usuario_receptor_id: usuarioId
    });
  }

  dejarDeCompartir(compartidoId: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.api}/compartidos/${compartidoId}`);
  }
}
