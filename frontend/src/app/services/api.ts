// Dónde está el backend
// En la PC, con ng serve en el puerto 4201, el backend corre en XAMPP, en htdocs/FinalWeb1
// Publicado, la carpeta backend está en el mismo sitio que la web
export const RAIZ_SERVIDOR = location.port === '4201'
  ? 'http://localhost/FinalWeb1'
  : new URL('.', document.baseURI).href.replace(/\/$/, '');

export const API_URL = `${RAIZ_SERVIDOR}/backend`;

// Dirección completa de una foto para usar en un <img>
// Las que subieron los usuarios (uploads/...) están en el servidor PHP, las del catálogo (assets/...) junto a Angular
export function urlDeFoto(ruta: string | null | undefined): string {
  if (!ruta) return '';
  if (ruta.startsWith('uploads/')) return `${RAIZ_SERVIDOR}/${ruta}`;
  return ruta;
}
