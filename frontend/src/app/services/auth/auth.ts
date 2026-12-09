import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../api';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rol: 'cliente' | 'admin';
  foto: string | null;
  vence: number;   // segundos, como el exp del token
}

// La sesión real es una cookie httpOnly que maneja el backend: el JavaScript no la ve.
// Acá solo se guarda lo que muestra la interfaz (nombre, rol, foto) y cuándo vence
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly CLAVE_SESION = 'sg_sesion';

  private _usuario = signal<UsuarioSesion | null>(null);

  readonly usuario = this._usuario.asReadonly();
  readonly estaLogueado = computed(() => this._usuario() !== null);
  readonly esAdmin = computed(() => this._usuario()?.rol === 'admin');

  private http = inject(HttpClient);

  // Al abrir la página recupera del localStorage quién estaba logueado
  constructor() {
    this.restaurarSesion();

    // Si en otra pestaña se inicia o se cierra sesión, el navegador avisa con el evento storage
    // y esta pestaña se pone al día, así el menú y el acceso al panel cambian sin recargar
    window.addEventListener('storage', evento => {
      if (evento.key === this.CLAVE_SESION) this.restaurarSesion();
    });
  }

  login(email: string, password: string): Observable<{ usuario: UsuarioSesion }> {
    return this.http.post<{ usuario: UsuarioSesion }>(`${API_URL}/login`, { email, password }).pipe(
      tap(res => this.actualizarSesion(res.usuario))
    );
  }

  registrar(nombre_completo: string, email: string, password: string): Observable<{ id: number; mensaje: string }> {
    return this.http.post<{ id: number; mensaje: string }>(`${API_URL}/usuarios`, { nombre_completo, email, password });
  }

  // El backend borra la cookie; la interfaz se limpia aunque no responda
  logout(): void {
    this.http.post(`${API_URL}/logout`, {}).subscribe({ error: () => {} });
    this.olvidarSesion();
  }

  olvidarSesion(): void {
    try { localStorage.removeItem(this.CLAVE_SESION); } catch { }
    this._usuario.set(null);
  }

  actualizarSesion(usuario: UsuarioSesion): void {
    try { localStorage.setItem(this.CLAVE_SESION, JSON.stringify(usuario)); } catch { }
    this._usuario.set(usuario);
  }

  private restaurarSesion(): void {
    try {
      const guardada = JSON.parse(localStorage.getItem(this.CLAVE_SESION) ?? 'null') as UsuarioSesion | null;
      if (guardada?.id && guardada.vence * 1000 > Date.now()) {
        this._usuario.set(guardada);
      } else {
        this._usuario.set(null);
        localStorage.removeItem(this.CLAVE_SESION);
      }
    } catch {
      this._usuario.set(null);
    }
  }
}
