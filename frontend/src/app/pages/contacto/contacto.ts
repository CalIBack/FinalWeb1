import { Component } from '@angular/core';
import { Aparecer } from '../../shared/aparecer';

@Component({
  selector: 'app-contacto',
  standalone: true,
  imports: [Aparecer],
  templateUrl: './contacto.html',
  styleUrl: './contacto.scss'
})
export class ContactoComponent {
  readonly bloques = [
    {
      titulo: 'Visitá el showroom',
      texto: 'Te recibimos en Viamonte 1866 para que veas las piezas en persona, las pruebes sin apuro y encuentres el calce exacto. Sin vendedores encima: solo vos, la prenda y el espejo.',
      puntos: ['Atención personalizada', 'Probador privado', 'Café de por medio'],
      imagenes: ['assets/images/pages/contacto/visita-1.webp', 'assets/images/pages/contacto/visita-2.webp']
    },
    {
      titulo: 'Sastrería a medida',
      texto: 'Tomamos tus medidas, elegimos la tela juntos y construimos una pieza que no existe en ningún otro guardarropa. El proceso lleva tiempo, y esa es exactamente la idea.',
      puntos: ['Toma de medidas completa', 'Selección de telas y forrería', 'Dos pruebas de ajuste incluidas'],
      imagenes: ['assets/images/pages/contacto/sastreria-1.webp', 'assets/images/pages/contacto/sastreria-2.webp']
    }
  ];

  readonly direccion = 'Viamonte 1866, CABA';
  readonly horario = 'Lunes a sábado, de 10 a 19 hs';
  readonly email = 'contacto@somosgentleman.com';
  readonly whatsappUrl = 'https://wa.me/5491122334455?text=' + encodeURIComponent('Hola! Quería hacer una consulta sobre');
}
