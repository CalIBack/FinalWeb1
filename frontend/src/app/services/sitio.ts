import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api';

// El nombre del sitio y el tema de diseño, los eligió quien instaló el sitio con instalar.php
// Arrancan con estos valores y cargarSitio los reemplaza por los del backend
export const sitio = {
  nombre: 'Somos Gentleman',
  tema: 'clasico'
};

// Se llama una sola vez al arrancar la app, antes de mostrar la primera página
export async function cargarSitio(http: HttpClient): Promise<void> {
  try {
    const datos = await firstValueFrom(http.get<{ nombre: string; tema: string }>(`${API_URL}/sitio`));
    sitio.nombre = datos.nombre;
    sitio.tema = datos.tema;
  } catch {
    // Si el backend no responde se quedan los valores de arriba
  }

  // El tema va como atributo de <html>, styles.scss cambia los colores según su valor
  document.documentElement.dataset['tema'] = sitio.tema;
}
