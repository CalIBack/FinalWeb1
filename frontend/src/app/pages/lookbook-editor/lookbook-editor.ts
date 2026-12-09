import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, Subscription, concat, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { Compartido, LookbookGuardar, LookbookService, UsuarioDirectorio } from '../../services/lookbook';
import { iniciales } from '../../services/perfil';
import { LookbookGridComponent } from '../../shared/lookbook-grid/lookbook-grid';

const MAX_FOTOS = 40; // igual que el backend

@Component({
  selector: 'app-lookbook-editor',
  standalone: true,
  imports: [FormsModule, RouterLink, LookbookGridComponent],
  templateUrl: './lookbook-editor.html',
  styleUrl: './lookbook-editor.scss'
})
export class LookbookEditorComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private lookbookService = inject(LookbookService);

  readonly enPanel = this.route.snapshot.data['enPanel'] === true;
  private readonly base = this.enPanel ? '/panel/lookbooks' : '/lookbooks';
  readonly maxFotos = MAX_FOTOS;

  readonly id = signal<number | null>(null);
  readonly titulo = signal('');
  readonly descripcion = signal('');
  readonly publico = signal(false);
  readonly fotos = signal<string[]>([]);

  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly subiendo = signal(0);
  readonly error = signal('');
  readonly aviso = signal('');

  readonly puedeGuardar = computed(() =>
    !this.guardando() && this.subiendo() === 0 && this.titulo().trim().length > 0 && this.fotos().length > 0
  );

  readonly busqueda = signal('');
  readonly resultados = signal<UsuarioDirectorio[]>([]);
  readonly compartidos = signal<Compartido[]>([]);
  private busqueda$ = new Subject<string>();   // cada letra que escribe en el buscador de personas
  private suscripciones = new Subscription();

  readonly resultadosFiltrados = computed(() => {
    const yaCompartidos = new Set(this.compartidos().map(c => c.usuario_receptor_id));
    return this.resultados().filter(u => !yaCompartidos.has(u.id));
  });

  ngOnInit(): void {
    const avisoPrevio = history.state?.aviso;
    if (avisoPrevio) this.aviso.set(avisoPrevio);

    this.suscripciones.add(
      this.route.paramMap.subscribe(params => {
        const id = Number(params.get('id'));
        if (id > 0) {
          this.id.set(id);
          this.cargar(id);
        }
      })
    );

    // El buscador de personas espera 300 ms sin escribir antes de preguntarle al backend
    // switchMap descarta la búsqueda anterior si todavía no volvió, así no llegan resultados viejos
    this.suscripciones.add(
      this.busqueda$.pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(texto => texto.trim().length < 2
          ? of([])
          : this.lookbookService.buscarUsuarios(texto.trim()).pipe(catchError(() => of([]))))
      ).subscribe(usuarios => this.resultados.set(usuarios))
    );
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.lookbookService.obtener(id).subscribe({
      next: lookbook => {
        // Solo el dueño edita; el admin modera desde el panel
        if (lookbook.acceso !== 'duenio') {
          this.router.navigate(this.enPanel ? [this.base] : ['/lookbooks', id]);
          return;
        }
        this.titulo.set(lookbook.titulo);
        this.publico.set(lookbook.publico);
        this.descripcion.set(lookbook.descripcion ?? '');
        this.fotos.set(lookbook.fotos);
        this.cargando.set(false);
        this.cargarCompartidos();
      },
      error: () => {
        this.cargando.set(false);
        this.error.set('No encontramos ese lookbook.');
      }
    });
  }

  // Se suben de a una con concat, así quedan en el orden en que se eligieron, el backend valida tipo y tamaño
  subirFotos(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const lugar = MAX_FOTOS - this.fotos().length;
    const archivos = Array.from(input.files ?? []).slice(0, lugar);
    input.value = '';
    this.error.set(lugar > 0 ? '' : `Un lookbook admite hasta ${MAX_FOTOS} fotos.`);

    this.subiendo.set(archivos.length);
    concat(...archivos.map(archivo => this.lookbookService.subirImagen(archivo).pipe(
      catchError(err => {
        this.error.set(err?.error?.message || `No se pudo subir "${archivo.name}".`);
        return of(null);
      })
    ))).subscribe(respuesta => {
      this.subiendo.update(n => n - 1);
      if (respuesta) this.fotos.update(lista => [...lista, respuesta.ruta]);
    });
  }

  quitarFoto(indice: number): void {
    this.fotos.update(lista => lista.filter((_, i) => i !== indice));
  }

  guardar(): void {
    if (!this.puedeGuardar()) return;
    this.error.set('');
    this.aviso.set('');
    this.guardando.set(true);

    const datos: LookbookGuardar = {
      titulo: this.titulo().trim(),
      descripcion: this.descripcion().trim(),
      publico: this.publico(),
      fotos: this.fotos()
    };
    const id = this.id();
    const pedido = id ? this.lookbookService.actualizar(id, datos) : this.lookbookService.crear(datos);

    pedido.subscribe({
      next: respuesta => {
        this.guardando.set(false);
        if (!id) {
          this.router.navigate([this.base, respuesta.id, 'editar'], {
            replaceUrl: true,
            state: { aviso: 'Lookbook creado. Ya podés compartirlo.' }
          });
        } else {
          this.aviso.set('Cambios guardados.');
        }
      },
      error: err => {
        this.guardando.set(false);
        this.error.set(err?.error?.message || 'No se pudo guardar. Intentá de nuevo.');
      }
    });
  }

  eliminar(): void {
    const id = this.id();
    if (!id || !confirm(`¿Eliminar "${this.titulo()}"? No se puede deshacer.`)) return;

    this.lookbookService.eliminar(id).subscribe({
      next: () => this.enPanel
        ? this.router.navigate([this.base])
        : this.router.navigate(['/lookbooks'], { queryParams: { vista: 'mios' } }),
      error: err => this.error.set(err?.error?.message || 'No se pudo eliminar.')
    });
  }

  buscar(texto: string): void {
    this.busqueda.set(texto);
    this.busqueda$.next(texto);
  }

  private cargarCompartidos(): void {
    const id = this.id();
    if (!id) return;
    this.lookbookService.listarCompartidos(id).subscribe({
      next: lista => this.compartidos.set(lista),
      error: () => this.compartidos.set([])
    });
  }

  compartirCon(usuario: UsuarioDirectorio): void {
    const id = this.id();
    if (!id) return;
    this.error.set('');
    this.lookbookService.compartir(id, usuario.id).subscribe({
      next: () => {
        this.aviso.set(`Compartido con ${usuario.nombre_completo}.`);
        this.buscar('');
        this.resultados.set([]);
        this.cargarCompartidos();
      },
      error: err => this.error.set(err?.error?.message || 'No se pudo compartir.')
    });
  }

  dejarDeCompartir(compartido: Compartido): void {
    this.lookbookService.dejarDeCompartir(compartido.id).subscribe({
      next: () => this.compartidos.update(lista => lista.filter(c => c.id !== compartido.id)),
      error: err => this.error.set(err?.error?.message || 'No se pudo quitar.')
    });
  }

  readonly iniciales = iniciales;
}
