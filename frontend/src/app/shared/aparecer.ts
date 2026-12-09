import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

// Solo estética, como el CSS
// Hace que un elemento aparezca con una animación la primera vez que entra en la pantalla al bajar
// IntersectionObserver es una herramienta del navegador que avisa cuando un elemento se vuelve visible

export type Aparicion = 'subir' | 'fundido' | 'cortina' | 'sello' | 'izquierda' | 'derecha';

let observador: IntersectionObserver | null = null;
const pendientes = new WeakMap<Element, () => void>();

function observar(el: Element, mostrar: () => void): void {
  if (!observador) {
    observador = new IntersectionObserver(entradas => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        observador!.unobserve(e.target);
        pendientes.get(e.target)?.();
        pendientes.delete(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  }
  pendientes.set(el, mostrar);
  observador.observe(el);
}

const sinMovimiento = () => typeof IntersectionObserver === 'undefined';

/**
 * El elemento entra en escena la primera vez que se ve al bajar.
 * appAparecer="cortina" | "sello" | ... y [retraso] en ms para escalonar listas.
 */
@Directive({ selector: '[appAparecer]', standalone: true })
export class Aparecer implements OnInit, OnDestroy {
  readonly appAparecer = input<Aparicion | ''>('');
  readonly retraso = input(0);

  private el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

  ngOnInit(): void {
    if (sinMovimiento()) return;
    const tipo = this.appAparecer() || 'subir';
    this.el.classList.add('ap', 'ap-' + tipo);
    if (this.retraso()) this.el.style.setProperty('--ap-retraso', Math.min(this.retraso(), 1500) + 'ms');
    // Con la cortina cerrada el elemento no ocupa nada visible: se mira el bloque que lo contiene
    this.vigilado = tipo === 'cortina' && this.el.parentElement ? this.el.parentElement : this.el;
    const otros = pendientes.get(this.vigilado);
    observar(this.vigilado, () => { otros?.(); this.el.classList.add('ap-visible'); });
  }

  private vigilado?: Element;

  ngOnDestroy(): void {
    if (!this.vigilado) return;
    observador?.unobserve(this.vigilado);
    pendientes.delete(this.vigilado);
  }
}
