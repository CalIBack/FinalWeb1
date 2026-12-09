import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from './api';
import { AuthService, UsuarioSesion } from './auth/auth';

export interface Perfil {
  id: number;
  nombre_completo: string;
  email: string;
  rol: 'cliente' | 'admin';
  foto_perfil: string | null;
  telefono: string | null;
  fecha_registro: string;
}

export interface CambiosPerfil {
  nombre_completo?: string;
  foto_perfil?: string;          // '' = quitar la foto
  telefono?: string;
  password_nueva?: string;       // requiere password_actual
  password_actual?: string;
}

interface RespuestaPerfil {
  mensaje: string;
  usuario: Perfil;
  sesion: UsuarioSesion;
}

@Injectable({
  providedIn: 'root'
})
export class PerfilService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  private api = API_URL;

  obtener(): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.api}/perfil`);
  }

  actualizar(cambios: CambiosPerfil): Observable<RespuestaPerfil> {
    return this.http.patch<RespuestaPerfil>(`${this.api}/perfil`, cambios).pipe(
      tap(res => this.auth.actualizarSesion(res.sesion))
    );
  }

  eliminarCuenta(password: string): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.api}/perfil`, { body: { password } }).pipe(
      tap(() => this.auth.olvidarSesion())
    );
  }

  subirFoto(archivo: File): Observable<{ ruta: string }> {
    const formulario = new FormData();
    formulario.append('imagen', archivo);
    return this.http.post<{ ruta: string }>(`${this.api}/upload`, formulario);
  }
}

// Las iniciales para el círculo cuando no hay foto, 'Cliente Elegante' queda 'CE'
export function iniciales(nombre: string | null | undefined): string {
  const palabras = (nombre ?? '').split(' ').filter(palabra => palabra !== '');
  let resultado = '';
  for (const palabra of palabras.slice(0, 2)) resultado += palabra[0].toUpperCase();
  return resultado;
}
