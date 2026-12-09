import { Directive, ElementRef, OnDestroy, OnInit, Renderer2, inject } from '@angular/core';

// Agrega a un input de contraseña un botón para mostrarla u ocultarla
@Directive({ selector: 'input[type=password]', standalone: true })
export class VerClave implements OnInit, OnDestroy {
  private input = inject(ElementRef<HTMLInputElement>).nativeElement as HTMLInputElement;
  private r = inject(Renderer2);
  private boton?: HTMLButtonElement;
  private quitar?: () => void;

  private readonly ojo = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  private readonly ojoTachado = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12s3.6-7 10-7c2 0 3.8.7 5.2 1.6M22 12s-3.6 7-10 7c-2 0-3.8-.7-5.2-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';

  ngOnInit(): void {
    const padre = this.input.parentElement;
    if (!padre) return;
    const envoltorio = this.r.createElement('span') as HTMLSpanElement;
    this.r.addClass(envoltorio, 'ver-clave');
    this.r.insertBefore(padre, envoltorio, this.input);
    this.r.appendChild(envoltorio, this.input);

    this.boton = this.r.createElement('button') as HTMLButtonElement;
    this.boton.type = 'button';
    this.boton.tabIndex = -1;
    this.r.addClass(this.boton, 'ver-clave-btn');
    this.actualizar(false);
    this.r.appendChild(envoltorio, this.boton);
    this.quitar = this.r.listen(this.boton, 'click', () => {
      const visible = this.input.type === 'password';
      this.input.type = visible ? 'text' : 'password';
      this.actualizar(visible);
      this.input.focus();
    });
  }

  private actualizar(visible: boolean): void {
    if (!this.boton) return;
    this.boton.innerHTML = visible ? this.ojoTachado : this.ojo;
    this.boton.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
  }

  ngOnDestroy(): void {
    this.quitar?.();
  }
}
