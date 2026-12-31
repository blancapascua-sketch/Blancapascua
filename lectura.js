/* Cada lámina tiene una copia local. Si falla, recuperar solo esa misma imagen. */
(() => {
  const portada = document.getElementById('fotos-portada');
  const origen = 'https://blanca-pascua-portfolio.blancapascua.chatgpt.site/';
  const intentos = new WeakMap();
  function recuperar(foto) {
    if (!(foto instanceof HTMLImageElement) || !foto.hasAttribute('src') ||
        !foto.complete || foto.naturalWidth || foto.closest('dialog')) return;
    if (intentos.get(foto) !== foto.src) {
      const enlace = new URL(foto.src);
      if (foto.dataset.respaldo) foto.src = origen + foto.dataset.respaldo;
      else {
        enlace.searchParams.set('reintento','1');
        foto.src = enlace.href;
      }
      intentos.set(foto, foto.src);
      return;
    }
    if (!portada || !portada.contains(foto)) return;
    const lamina = foto.closest('.pagina');
    lamina.dataset.fallo = 'true';
    lamina.dispatchEvent(new Event('foto-no-disponible', {bubbles:true}));
  }
  document.addEventListener('error', e => recuperar(e.target), true);
  document.querySelectorAll('img[src]').forEach(recuperar);
  const cabecera = document.querySelector('.cabecera-edicion');
  if (cabecera && window.ResizeObserver) {
    const medir = () => document.documentElement.style.setProperty('--alto-real', cabecera.offsetHeight + 'px');
    medir();
    new ResizeObserver(medir).observe(cabecera);
  }
})();

(() => {
  'use strict';
  if (!document.documentElement.classList.contains('lectura')) return;

  const lectores = new Map();
  const formatear = numero => String(numero).padStart(2, '0');

  const menu = document.getElementById('menu-edicion');
  if (menu) {
    const abrir = document.querySelector('[aria-controls="menu-edicion"]');
    abrir.addEventListener('click', () => {
      menu.showModal();
      abrir.setAttribute('aria-expanded', 'true');
    });
    menu.addEventListener('close', () => abrir.setAttribute('aria-expanded', 'false'));
    menu.addEventListener('click', evento => {
      if (evento.target === menu || evento.target.closest('a')) menu.close();
    });
  }

  function prepararRotacion(pista, boton, folio, avanzar) {
    const tiempo = Number(boton.dataset.rotacion);
    const intervalo = Number.isFinite(tiempo) && tiempo >= 2500 ? tiempo : 5000;
    const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    let enMarcha = !menosMovimiento.matches;
    let visible = false;
    let pulsando = false;
    let focoEnFoto = false;
    let temporizador;
    const esPortada = pista.id === 'fotos-portada';
    let reposoHasta = 0;
    const reposo = Math.max(0, Number(boton.dataset.reposo) || 0);

    function descansar() {
      reposoHasta = performance.now() + reposo;
      programar();
    }

    function programar() {
      clearTimeout(temporizador);
      if (enMarcha && visible && !pulsando && !focoEnFoto && !document.hidden) {
        temporizador = setTimeout(() => {
          avanzar(!menosMovimiento.matches);
          programar();
        }, intervalo + Math.max(0, reposoHasta - performance.now()));
      }
    }

    function reproducir(estado) {
      enMarcha = estado;
      reposoHasta = 0;
      boton.textContent = estado ? 'Pausar' : 'Reproducir';
      boton.setAttribute('aria-label', boton.textContent + ' carrusel');
      folio.setAttribute('aria-live', estado ? 'off' : 'polite');
      programar();
    }

    function soltar() {
      if (!pulsando) return;
      pulsando = false;
      descansar();
    }

    boton.addEventListener('click', () => reproducir(!enMarcha));
    menosMovimiento.addEventListener('change', () => {
      if (menosMovimiento.matches) reproducir(false);
    });
    const lector = pista.closest('[data-lector]');
    function revisarFoco(destino) {
      // A keyboard reader can open a photo without it moving out from under them.
      // Focusing the carousel itself (e.g. on entry) does not stop autoplay.
      focoEnFoto = destino instanceof Element && lector.contains(destino)
        && destino !== boton && destino.matches('a:focus-visible');
      programar();
    }
    if (esPortada) {
      lector.addEventListener('focusin', evento => revisarFoco(evento.target));
      lector.addEventListener('focusout', evento => revisarFoco(evento.relatedTarget));
    } else {
      lector.addEventListener('focusin', evento => {
        if (evento.target !== boton && evento.target.matches(':focus-visible')) reproducir(false);
      });
    }
    if (reposo) {
      lector.addEventListener('click', evento => {
        if (evento.target.closest('[data-anterior], [data-siguiente]')) descansar();
      });
      pista.addEventListener('wheel', evento => {
        if (Math.abs(evento.deltaX) > Math.abs(evento.deltaY) || evento.shiftKey) descansar();
      }, { passive: true });
    }
    pista.addEventListener('pointerdown', () => { pulsando = true; programar(); });
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    window.addEventListener('blur', soltar);
    // A programmed slide emits scroll events too. Don't let those keep
    // pushing the next rotation back; only a human scroll earns extra time.
    pista.addEventListener('scroll', () => {
      if (!esPortada || pulsando || performance.now() < reposoHasta) programar();
    }, { passive: true });
    document.addEventListener('visibilitychange', programar);
    const umbral = esPortada ? 0.15 : 0.3;
    new IntersectionObserver(([entrada]) => {
      visible = entrada.intersectionRatio >= umbral;
      programar();
    }, { threshold: umbral }).observe(pista);
    reproducir(enMarcha);
  }

  function prepararLector(lector) {
    const pista = lector.querySelector('.pista');
    const paginas = Array.from(pista.children);
    const folio = lector.querySelector('[data-folio]');
    const anterior = lector.querySelector('[data-anterior]');
    const siguiente = lector.querySelector('[data-siguiente]');
    const rotacion = lector.querySelector('[data-rotacion]');
    const titulo = lector.querySelector('[data-titulo-actual]');
    const texto = lector.querySelector('[data-texto-actual]');
    let ultimo = paginas.length - 1;
    const portada = pista.id === 'fotos-portada';
    const interactivo = portada ? 'a' : '.ampliar';
    let actual = -1;
    let fotograma = 0;

    function limitar(indice) {
      return Math.max(0, Math.min(indice, ultimo));
    }

    function mostrar(indice) {
      if (indice === actual) return;
      const foco = document.activeElement;
      if (actual >= 0) paginas[actual]?.querySelector(interactivo)?.setAttribute('tabindex', '-1');
      actual = indice;
      const pagina = paginas[actual];
      pagina.querySelector(interactivo)?.setAttribute('tabindex', '0');
      if (portada && !document.documentElement.classList.contains('probador-en-dominio')) {
        const proxima = paginas[(actual + 1) % paginas.length].querySelector('img');
        if (proxima) proxima.loading = 'eager';
      }
      if (titulo) {
        titulo.textContent = pagina.dataset.titulo;
        if (pagina.dataset.destino) titulo.setAttribute('href', pagina.dataset.destino);
      }
      if (texto) texto.textContent = pagina.dataset.texto;
      if (folio) folio.textContent = formatear(actual + 1) + ' / ' + formatear(paginas.length);
      if (anterior) anterior.disabled = !rotacion && actual === 0;
      if (siguiente) siguiente.disabled = !rotacion && actual === ultimo;
      if ((foco === anterior && anterior?.disabled) || (foco === siguiente && siguiente?.disabled)) {
        pista.focus({ preventScroll: true });
      }
      if (lector.hasAttribute('data-looks')) lector.dataset.look = String(actual + 1);
    }

    function ir(indice, animar = false) {
      const destino = rotacion ? (indice + paginas.length) % paginas.length : limitar(indice);
      const izquierda = paginas[destino].offsetLeft - paginas[0].offsetLeft;
      const suave = animar && Math.abs(actual - destino) === 1;
      pista.scrollTo({ left: izquierda, behavior: suave ? 'smooth' : 'instant' });
      if (!suave) mostrar(destino);
    }

    function leerPosicion() {
      const anchoPagina = paginas[0].getBoundingClientRect().width;
      if (anchoPagina) mostrar(limitar(Math.round(pista.scrollLeft / anchoPagina)));
    }

    if (pista.classList.contains('pista-capitulo')) {
      const seccion = pista.closest('.editorials');
      const controles = lector.querySelector('.magazine-controls');
      const medir = () => {
        if (!pista.offsetWidth) return;
        const cabecera = pista.getBoundingClientRect().top - seccion.getBoundingClientRect().top;
        const resto = Math.ceil(cabecera + controles.offsetHeight + 10);
        pista.style.setProperty('--resto-lector', resto + 'px');
      };
      medir();
      const observador = new ResizeObserver(medir);
      observador.observe(seccion.querySelector('.section-head'));
      observador.observe(controles);
      const apartados = seccion.querySelector('.apartados');
      if (apartados) observador.observe(apartados);
    }
    // Las pulsaciones cambian a la vez la foto, el título y el enlace.
    // El desplazamiento táctil y la rotación automática conservan su movimiento.
    const moverConControl = delta => ir(actual + delta);
    anterior?.addEventListener('click', () => moverConControl(-1));
    siguiente?.addEventListener('click', () => moverConControl(1));
    lector.addEventListener('keydown', evento => {
      if (evento.altKey || evento.ctrlKey || evento.metaKey) return;
      if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
        evento.preventDefault();
        moverConControl(evento.key === 'ArrowRight' ? 1 : -1);
      }
    });
    pista.addEventListener('scroll', () => {
      if (!fotograma) fotograma = requestAnimationFrame(() => {
        fotograma = 0;
        leerPosicion();
      });
    }, { passive: true });

    pista.querySelectorAll(interactivo).forEach(boton => { boton.tabIndex = -1; });
    if (portada) {
      // Una foto no disponible no debe dejar una página vacía en la rotación.
      function apartar(lamina) {
        const posicion = paginas.indexOf(lamina);
        if (posicion < 0 || paginas.length === 1) return;
        const destino = actual > posicion ? actual - 1 : Math.max(0, actual);
        paginas.splice(posicion, 1);
        ultimo = paginas.length - 1;
        lamina.hidden = true;
        actual = -1;
        ir(destino % paginas.length);
      }
      pista.addEventListener('foto-no-disponible', evento => apartar(evento.target));
      pista.querySelectorAll('[data-fallo]').forEach(apartar);
    }
    mostrar(0);
    leerPosicion();
    if (rotacion) prepararRotacion(pista, rotacion, folio, animar => {
      if (portada) {
        const foto = paginas[(actual + 1) % paginas.length].querySelector('img');
        if (foto && (!foto.complete || !foto.naturalWidth)) return;
      }
      ir(actual + 1, animar);
    });
    let ancho = pista.clientWidth;
    new ResizeObserver(() => {
      if (ancho !== pista.clientWidth) {
        ancho = pista.clientWidth;
        ir(actual);
      }
    }).observe(pista);
    return { paginas, ir };
  }

  for (const lector of document.querySelectorAll('[data-lector]')) {
    lectores.set(lector, prepararLector(lector));
  }

  const apertura = document.getElementById('inicio');
  if (apertura && lectores.has(apertura)) {
    function seguirEnlaceEditorial() {
      const nombre = location.hash.slice(1);
      if (nombre === 'archivo' || nombre === 'proyectos') {
        location.replace('portfolio.html');
        return;
      }
      if (nombre === 'school-project') {
        location.replace('portfolio/school-project.html');
        return;
      }
      const alias = { editoriales: 'visto-metaverso', 'editorial-marinera': 'rockabilly-way', 'direccion-creativa': 'upcycling', 'pretty-in-punk': 'david-bowie', inicio: 'portada', streetwear: 'sumario' };
      const id = Object.hasOwn(alias, nombre) ? alias[nombre] : nombre;
      const destino = document.getElementById(id);
      if (!destino) return;
      if (nombre === 'editorial-marinera' || nombre === 'streetwear') history.replaceState(history.state, '', '#' + id);
      const grupo = destino.closest('[data-apartados]');
      if (grupo && destino.hasAttribute('data-abre-panel')) {
        const activo = document.getElementById(destino.dataset.abrePanel);
        for (const panel of grupo.querySelectorAll('[data-panel-edicion]')) panel.hidden = panel !== activo;
        for (const enlace of grupo.querySelectorAll('.apartados a')) {
          if (enlace.getAttribute('aria-controls') === activo.id) enlace.setAttribute('aria-current', 'location');
          else enlace.removeAttribute('aria-current');
        }
        lectores.get(activo).ir(0);
        grupo.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else if (destino.matches('.apertura .pagina, [data-looks] .pagina')) {
        const lector = destino.closest('[data-lector]');
        const control = lectores.get(lector);
        control.ir(Math.max(0, control.paginas.indexOf(destino)));
        lector.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else if (destino.matches('[data-edicion]')) {
        lectores.get(destino).ir(0);
        destino.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else if (nombre !== id) {
        destino.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }

    if (location.hash) seguirEnlaceEditorial();
    window.addEventListener('hashchange', seguirEnlaceEditorial);
    document.addEventListener('click', evento => {
      const enlace = evento.target.closest('a[href^="#"]');
      if (enlace && enlace.hash === location.hash && !evento.metaKey && !evento.ctrlKey && !evento.shiftKey && !evento.altKey) {
        seguirEnlaceEditorial();
      }
    });
  }

  // Los enlaces de Some Snaps pueden abrir una fotografía concreta del portfolio.
  const obra = document.querySelector('.lector-obra[data-lector]');
  if (obra && lectores.has(obra)) {
    const enfocar = () => {
      const foto = document.getElementById(location.hash.slice(1));
      const control = lectores.get(obra);
      const indice = control.paginas.indexOf(foto);
      if (indice < 0) return;
      control.ir(indice);
      control.paginas[indice].scrollIntoView({block:'nearest',behavior:'instant'});
    };
    enfocar();
    window.addEventListener('hashchange', enfocar);
  }

  const area = new URLSearchParams(location.search).get('area');
  const filtros = Array.from(document.querySelectorAll('[data-area]'));
  if (area && area !== 'todos' && filtros.some(a => a.dataset.area === area)) {
    for (const enlace of filtros) {
      if (enlace.dataset.area === area) enlace.setAttribute('aria-current', 'page');
      else enlace.removeAttribute('aria-current');
    }
    document.querySelectorAll('.entrada').forEach(fila => {
      fila.hidden = !fila.dataset.areas.split(' ').includes(area);
      if (!fila.hidden) fila.search = new URLSearchParams({ area });
    });
  }
  if (area && ['estilismo', 'direccion-creativa', 'identidad-visual'].includes(area)) {
    const volver = document.querySelector('.cabeza-obra .vuelta');
    if (volver) volver.search = new URLSearchParams({ area });
  }

  const ampliacion = document.getElementById('ampliacion');
  if (ampliacion) {
    const imagen = ampliacion.querySelector('img');
    document.querySelectorAll('.ampliar').forEach(boton => boton.addEventListener('click', () => {
      const original = boton.querySelector('img');
      imagen.src = original.currentSrc || original.src;
      imagen.alt = original.alt;
      ampliacion.showModal();
    }));
    ampliacion.addEventListener('click', evento => { if (evento.target === imagen) ampliacion.close(); });
    ampliacion.addEventListener('close', () => { imagen.removeAttribute('src'); imagen.alt = ''; });
  }
})();

/* Visto de Revista — live ES/EN. The Spanish HTML remains the editorial source. */
(() => {
  'use strict';
  const dictionario = {
  "Visto de Revista · Fanzine independiente de moda y cultura visual": "Visto de Revista · Independent Fashion & Visual Culture Fanzine",
  "Portada de AGENDA 20/30 · Blanca Pascua": "Cover of AGENDA 20/30 · Blanca Pascua",
  "¿Hablamos?": "Let’s talk",
  "Cerrar la aparición": "Close",
  "Volver a la revista": "Back to the magazine",
  "Saltar al contenido": "Skip to content",
  "Menú": "Menu",
  "MODA": "FASHION",
  "METAVERSO": "METAVERSE",
  "Sumario": "Contents",
  "Cerrar": "Close",
  "Editoriales": "Editorials",
  "Ver el sumario": "View contents",
  "La revista": "The magazine",
  "Portada": "Cover",
  "Manifiesto": "Manifesto",
  "Colaboraciones con marcas": "Brand collaborations",
  "Equipo creativo": "Creative team",
  "Sobre Visto de Revista": "About Visto de Revista",
  "Portfolio de Blanca Pascua": "Blanca Pascua’s portfolio",
  "Contacto": "Contact",
  "Ver sumario": "View contents",
  "Pausar": "Pause",
  "Anterior": "Previous",
  "Siguiente": "Next",
  "Moda": "Fashion",
  "Producción editorial": "Editorial production",
  "Estilismo · Dirección de imagen": "Styling · Image direction",
  // Moda · Desarrollo de identidad visual
  "Desarrollo de identidad visual": "Developing a visual identity",
  "← Moda": "← Fashion",
  "Propuesta para una artista · Dirección de imagen y estilismo": "A proposal for an artist · Image direction and styling",
  "Dirección de imagen": "Image direction",
  "Antes de que suene la primera nota": "Before the first note plays",
  "Hay discos que recordamos por la ropa que llevaba alguien en la portada. A veces basta el cuello de una camisa, una combinación de colores o la forma de una chaqueta para situarnos en una época concreta de un artista.": "Some albums stay with us because of what someone wore on the cover. Sometimes a shirt collar, a combination of colours or the cut of a jacket is enough to take us back to a particular era in an artist’s career.",
  "Ahí reside la importancia de desarrollar una imagen propia. El vestuario puede contar en qué momento creativo está una artista y hacer que una fotografía de prensa, un videoclip y un directo pertenezcan a la misma etapa, aunque en cada uno lleve algo distinto.": "That’s why it matters for an artist to develop a look of her own. Clothes can tell us where she is creatively. They can make a press shot, a music video and a live performance feel like part of the same chapter, even if she wears something different in each one.",
  "Referencias de estilo": "Style references",
  "Elegí un mix de siluetas": "I chose a mix of",
  "para jugar con sus proporciones. El contraste entre los tops cortos y los pantalones amplios me remite a los videoclips de principios de los dos mil.": "silhouettes to play with her proportions. The contrast between cropped tops and loose trousers takes me back to the music videos of the early 2000s.",
  "Para ella recuperaría tres elementos de aquella estética. La cintura a la vista, el volumen de la ropa deportiva y los accesorios a pequeña escala. A partir de ahí exploré dos direcciones que encajan con su imagen. La primera recupera elementos del uniforme escolar. A la segunda la llamo": "For her, I’d bring back three things from that era. Bare midriffs, the volume of sportswear and small-scale accessories. From there I explored two directions that suit her. The first draws on elements of the school uniform. I call the second",
  ", una reinterpretación de la moda espacial de los sesenta.": ", a fresh take on the Space Age fashion of the sixties.",
  "Paleta de color": "Colour palette",
  "Burdeos": "Burgundy",
  "Rojo cereza": "Cherry red",
  "Rosa empolvado": "Dusty pink",
  "Fucsia": "Fuchsia",
  "Morado": "Purple",
  "Lila": "Lilac",
  "Azul eléctrico": "Electric blue",
  "Marino": "Navy",
  "Verde oliva": "Olive green",
  "Negro": "Black",
  "Blanco": "White",
  "Gris": "Grey",
  "Plata": "Silver",
  "Colorimetría": "Colour analysis",
  "El color junto al rostro": "Colour next to the face",
  "En las fotografías destaca el contraste del cabello y las cejas oscuras con el tono de su piel. Por eso elegí colores profundos y nítidos cerca del rostro. El burdeos recoge los matices rojizos de los labios y el azul eléctrico enmarca la mirada.": "What stands out in the photographs is the contrast between her dark hair and eyebrows and her skin tone. That’s why I chose deep, clear colours close to her face. Burgundy picks up the red in her lips and electric blue frames her eyes.",
  "Para suavizar el contraste elegí un jersey que pasa del rosa empolvado junto al rostro al fucsia en la cintura. El plata de las gafas devuelve luz a la parte superior del rostro.": "To soften the contrast, I chose a jumper that shades from dusty pink near her face to fuchsia at the waist. The silver of the glasses reflects light onto the upper part of her face.",
  "El negro, el blanco y el gris sirven de base. Reservé el rojo cereza, el verde oliva y la gama de lilas y morados para futuras variaciones de vestuario.": "Black, white and grey form the base. I kept cherry red, olive green and a range of lilacs and purples in reserve for future variations on these looks.",
  "Ampliar. Minivestido negro con ribetes blancos y minifalda gris con chaqueta burdeos": "Enlarge. Black mini dress with white trim and a grey mini skirt with a burgundy jacket",
  "Minivestido negro con ribetes blancos y minifalda gris con chaqueta burdeos": "Black mini dress with white trim and a grey mini skirt with a burgundy jacket",
  "El contraste gráfico de Chanel y el estilo": "Chanel’s graphic contrast and Miu Miu’s",
  "de Miu Miu": "style",
  "La artista tiene la cintura marcada y una línea de hombros definida. En el vestido de Chanel, el escote recto y el ribete blanco dibujan una horizontal sobre el pecho. El cinturón repite esa línea en el punto más estrecho del torso. Las medias con efecto de calzas introducen el primer guiño al uniforme escolar.": "The artist has a well-defined waist and a distinct shoulder line. On the Chanel dress, the straight neckline and white trim draw a horizontal line across the chest. The belt repeats it at the narrowest point of her torso. Tights that mimic over-the-knee socks give the first nod to a school uniform.",
  "En el segundo look retomé esa referencia con la minifalda de tablas de Miu Miu. Elegí una chaqueta de vinilo burdeos de mi vestuario que termina justo donde se abre la falda. Así se aprecia la curva de la cadera y se conserva la proporción de los tops cortos que ella suele llevar.": "I picked up that reference in the second look with a pleated mini skirt by Miu Miu. I chose a burgundy vinyl jacket from my own wardrobe that ends just where the skirt flares out. It reveals the curve of her hip while keeping the proportions of the cropped tops she usually wears.",
  "Ampliar. Conjunto de denim oscuro y jersey rosa con minifalda de cuadros": "Enlarge. Dark denim set and a pink jumper with a checked mini skirt",
  "Conjunto de denim oscuro y jersey rosa con minifalda de cuadros": "Dark denim set and a pink jumper with a checked mini skirt",
  "El denim de los dos mil y la minifalda de tartán": "Early 2000s denim and the tartan mini skirt",
  "Del estilo de principios de los dos mil me interesa especialmente la relación entre el tamaño de las prendas y el de los accesorios. El conjunto de Marc Jacobs deja los hombros al descubierto y prolonga la línea de las piernas hasta el empeine. La gargantilla y el minibolso de Gucci concentran la atención en la parte superior.": "What interests me most about early 2000s style is the scale of the clothes in relation to the accessories. The Marc Jacobs set bares her shoulders and extends the line of her legs all the way to the instep. The choker and mini bag from Gucci draw the eye upwards.",
  "En el look rosa, el jersey de punto cubre buena parte de la minifalda de tartán. Apenas asoma una franja de cuadros. Las medias blancas y las plataformas de charol rosa llevan la mirada hacia las piernas y dan al uniforme un aire de videoclip pop.": "In the pink look, the jumper covers most of the tartan mini skirt. Just a sliver of check peeps out. White tights and pink patent platforms draw the eye to her legs and give the uniform the feel of a pop video.",
  "Ampliar. Body y cargo negro junto a top gráfico y bermudas azules": "Enlarge. Black bodysuit and cargo trousers alongside a graphic top and blue Bermuda shorts",
  "Body y cargo negro junto a top gráfico y bermudas azules": "Black bodysuit and cargo trousers alongside a graphic top and blue Bermuda shorts",
  "· Courrèges y la ropa deportiva": "· Courrèges and sportswear",
  "De la moda espacial de los sesenta tomé la geometría. Las aberturas laterales del body de Courrèges siguen la curva de su cintura. El plumífero de Gucci amplía los hombros y los bolsillos del cargo de Balenciaga dan volumen a los muslos. Las gafas azules son el único golpe de color sobre el negro.": "I borrowed the geometry of sixties Space Age fashion. The side cut-outs of the Courrèges bodysuit follow the curve of her waist. The Gucci puffer broadens her shoulders and the pockets on the Balenciaga cargo trousers add volume at the thighs. The blue glasses are the only flash of colour against the black.",
  "El último look es el más próximo a su manera de vestir. El top gráfico de Marc Jacobs se ajusta al torso y las bermudas técnicas se separan de la pierna. Elegí unas sandalias de tiras finas para dejar el tobillo al descubierto y alargar la línea de la pierna por debajo de las bermudas.": "The last look comes closest to the way she dresses. The Marc Jacobs graphic top fits close to the body while the technical Bermuda shorts stand away from the leg. I chose sandals with fine straps to leave the ankle bare and lengthen the line of the leg below the shorts.",
  "Dirección de imagen y estilismo · Blanca Pascua": "Image direction and styling · Blanca Pascua",
  "¿Qué tienes en el calendario?": "What’s on your calendar?",
  "Cuéntame qué vas a presentar, dónde y en qué fecha. Podemos empezar con dos opciones de vestuario y una prueba.": "Tell me what you’re planning to present, where and when. We can start with two outfit options and a fitting.",
  "Hablar de mi proyecto ↗": "Discuss my project ↗",
  "Estilismos ampliados": "Enlarged looks",
  "Desarrollo de identidad visual · Blanca Pascua": "Developing a visual identity · Blanca Pascua",
  "Seis estilismos para una artista. Propuesta de dirección de imagen y estilismo de Blanca Pascua.": "Six looks for an artist. An image direction and styling proposal by Blanca Pascua.",
  "Volver a Moda": "Back to Fashion",
  "Punto de partida": "Starting point",
  "¿Qué queda si tapamos la cara?": "What’s left when we cover her face?",
  "Al revisar las imágenes de la artista me fijé en un gesto que se repetía. Combinaba tops cortos con prendas amplias y dejaba la cintura a la vista. Ahí encontré el hilo conductor de esta propuesta.": "Looking through photographs of the artist, I noticed something she did again and again. She paired cropped tops with loose pieces, leaving her waist bare. That became the starting point for this proposal.",
  "Partí de sus referencias urbanas de los años dos mil y elegí el negro como base. Para cambiar el carácter de cada look trabajé con el brillo del vinilo burdeos, el tacto del punto rosa y el contraste del azul eléctrico con el blanco.": "I started with her references to 2000s streetwear and chose black as the base. To give each look a different feel, I worked with the sheen of burgundy vinyl, the texture of pink knitwear and the contrast of electric blue against white.",
  "He ocultado el rostro en los seis estilismos para poner a prueba una idea. ¿Podríamos reconocer a la misma artista en una portada, un videoclip y un directo solo por su manera de vestir?": "I’ve hidden her face in all six looks to test an idea. Could we recognise the same artist on a record cover, in a music video and on stage just by the way she dresses?",
  "La línea de la cintura": "The waistline",
  "Me interesaba ver si podía conservar el efecto de un top corto incluso con un vestido de una sola pieza. En el minivestido de Chanel, el cinturón dibuja la cintura. En el segundo look elegí una chaqueta de efecto vinilo burdeos de mi vestuario. El bajo de la chaqueta vuelve a marcar la cintura sobre la minifalda de Miu Miu.": "I wanted to see if I could keep the effect of a cropped top even in a one-piece dress. On the Chanel mini dress, the belt defines the waist. For the second look I chose a burgundy vinyl-effect jacket from my own wardrobe. Its hem picks out the waistline again, just above the Miu Miu mini skirt.",
  "Del denim al rosa": "From denim to pink",
  "En el conjunto de Marc Jacobs, el top de hombros descubiertos deja una franja de piel antes de que empiece el vaquero. Con el jersey de punto quise cambiar las proporciones. Apenas asoma un palmo de falda. El rosa baja del jersey a las plataformas. Entre ambos, las medias blancas hacen que la mirada vaya directa a los pies.": "In the Marc Jacobs set, the off-the-shoulder top leaves a strip of skin showing above the jeans. With the knitted jumper I wanted to change the proportions. Barely a hand’s breadth of skirt shows. The pink runs from the jumper down to the platforms. In between, the white tights draw the eye straight to the feet.",
  "El volumen cambia de sitio": "Shifting the volume",
  "Con el body de Courrèges dejé que todo el volumen se concentrara en el plumífero y el pantalón cargo. En el último look quité la chaqueta y llevé la amplitud a las bermudas. Las dos siluetas tienen algo en común. Incluso de lejos se distingue la cintura entre los volúmenes. Esa línea es la que me interesa conservar al pasar de una foto de portada a un escenario.": "With the Courrèges bodysuit, I let the puffer jacket and cargo trousers carry all the volume. For the last look I took the jacket off and shifted the fullness to the Bermuda shorts. The two silhouettes have something in common. Even from a distance, you can pick out the waist between those fuller shapes. That’s the line I want to keep as we move from a cover shot to the stage.",
  // Some notes · No Wave y Visto Tony Soprano
  "Negro con grano apenas visible": "Black with barely visible grain",
  "Retrato de perfil con boina, camisa de cuello largo y chaleco de punto": "Profile portrait with a beret, a shirt with a long collar and a knitted waistcoat",
  "James Gandolfini con la camisa azul de Rochester Couture": "James Gandolfini wearing the blue Rochester Couture shirt",
  "Camisa de la cabecera de Los Soprano, fotografiada por Christie’s": "The shirt from the opening credits of The Sopranos, photographed by Christie’s",
  "Tony Soprano con camisa de estampado geométrico": "Tony Soprano wearing a shirt with a geometric print",
  "Tony Soprano con camisa de rayas y pantalón de pinzas": "Tony Soprano wearing a striped shirt and pleated trousers",
  "Tony Soprano leyendo el periódico": "Tony Soprano reading the newspaper",
  "James Gandolfini en el papel de Tony Soprano": "James Gandolfini as Tony Soprano",
  // Visto Metaverso · Lookbook y prototipos
  "Tartán en clave": "A take on tartan",
  "Visto Metaverso · Tartán en clave": "Visto Metaverso · A take on tartan",
  "Prototipos de colaboración": "Collaboration prototypes",
  "Dickies · Cartel ilustrado con camisa de cuadros y zapatillas Visto de Revista": "Dickies · Illustrated poster featuring a checked shirt and Visto de Revista trainers",
  "Manifiesto editorial": "Editorial manifesto",
  "No esperamos a que nos den un espacio. Creamos el nuestro.": "We don’t wait for someone to give us space. We make our own.",
  "Visto de Revista cruza moda, fotografía, música, arte y contracultura. Busca historias en las prendas, en los materiales y en las referencias que permanecen. Cada estilismo parte de una identidad; cada detalle construye una imagen con carácter y referencia a sus propios códigos.": "Visto de Revista brings together fashion, photography, music, art and counterculture. We look for stories in clothes, materials and references that stay with us. Each look begins with an identity; every detail helps create an image with its own character and visual language.",
  "Cada idea convoca a profesionales y talentos que reconocen su lenguaje. El equipo aporta su oficio y su mirada; creamos editoriales independientes y las publicamos bajo una dirección artística común.": "Each idea brings together people who recognise its language. They bring their craft and point of view. Together we create independent editorials under a shared artistic direction.",
  "Aquí conviven lo nuevo y lo que ya tiene historia. Nos interesa transformar, combinar y dar otra lectura a lo que existe. Elegimos cada imagen, cada proyecto y cada colaboración con criterio: las páginas de Visto de Revista construyen un lenguaje reconocible en cada edición.": "Here, the new sits alongside things with a history. We like to transform, combine and find new readings of what already exists. The images, projects and collaborations we choose give Visto de Revista a recognisable language in every edition.",
  "Queremos que la revista sea buscada por quienes comparten esa sensibilidad y que las marcas encuentren aquí un lugar con significado. Su presencia forma parte del relato y del mundo que estamos creando.": "We want readers who share this sensibility to seek out the magazine, and brands to find a meaningful place here. Their presence becomes part of the story and of the world we’re building.",
  "Visto de Revista: una comunidad de culto en torno a lo artístico.": "Visto de Revista: a cult community drawn together by art.",
  "Untypical Girls, de Sam Knee": "Untypical Girls, by Sam Knee",
  "En": "In",
  ", Sam Knee reúne fotografías y testimonios de las mujeres que dieron forma a la música independiente en el Reino Unido y Estados Unidos entre 1977 y 1993. Junto a bandas como The Slits y Bikini Kill aparecen quienes atendían las tiendas de discos y quienes seguían a sus grupos desde el público.": ", Sam Knee gathers photographs and first-hand accounts from the women who shaped independent music in the UK and US between 1977 and 1993. Alongside bands such as The Slits and Bikini Kill are the people who worked in record shops and followed their favourite groups from the crowd.",
  "Nos detenemos en el retrato que Peter McArthur hizo de Strawberry Switchblade en 1982. Jill Bryson y Rose McDowall se confeccionaban buena parte de su ropa. Un año después contaron en": "We pause over Peter McArthur’s 1982 portrait of Strawberry Switchblade. Jill Bryson and Rose McDowall made much of their own clothing. A year later they told",
  "que cosían hasta los lunares y que, al tocar, las cintas les caían sobre las cuerdas de la guitarra.": "that they even sewed on the polka dots, and that their ribbons would fall onto their guitar strings as they played.",
  "Nos interesa conocer lo que la ropa cuenta de quien la lleva. Esa mirada une la marca y el fanzine. A veces, una editorial empieza por el parche que elegimos coser en una chaqueta vintage o una camiseta estampada.": "We’re interested in what clothes say about the person wearing them. That curiosity connects the label and the fanzine. Sometimes an editorial begins with the patch we choose to sew onto a vintage jacket or a printed T-shirt.",
  "Antes de llevar un dragón bordado en la ropa, Jimmy Page pintó uno sobre la madera de su Fender Telecaster. Aún tocaba con The Yardbirds. En los primeros conciertos de Led Zeppelin, pasó un arco de violín por las cuerdas de aquella guitarra durante «Dazed and Confused». El público podía seguir con la vista el origen de aquel sonido. En «Whole Lotta Love», la psicodelia pasaba por la mesa de mezclas: la voz de Robert Plant se cruzaba con el theremín y Page y Eddie Kramer hacían viajar los sonidos de un altavoz al otro.": "Before wearing an embroidered dragon, Jimmy Page painted one on the wood of his Fender Telecaster. He was still playing with The Yardbirds. At Led Zeppelin’s early shows, he drew a violin bow across the guitar strings during “Dazed and Confused”. The audience could see exactly where that sound came from. In “Whole Lotta Love”, the psychedelia moved to the mixing desk: Robert Plant’s voice crossed paths with the theremin, and Page and Eddie Kramer sent sounds travelling from one speaker to the other.",
  "En el Londres de finales de los sesenta, esa libertad se veía también en la ropa. En King’s Road, Granny Takes a Trip hacía americanas con telas de flores pensadas para muebles. Sobre el escenario, Plant llevaba la blusa abierta y los vaqueros de campana con una soltura que desafiaba la manera de vestir de un cantante de rock. En los retratos del grupo, esa silueta convivía con el cuero de John Bonham, el punto de John Paul Jones y el gusto de Page por el bordado. Eran reconocibles juntos sin vestir igual.": "In late-sixties London, that same freedom showed up in clothes. On King’s Road, Granny Takes a Trip made jackets out of floral upholstery fabric. Onstage, Plant wore an open blouse and flared jeans with an ease that challenged how a rock singer was supposed to dress. In group portraits, that silhouette sat alongside John Bonham’s leather, John Paul Jones’s knitwear and Page’s taste for embroidery. You could recognise them as a band without their dressing alike.",
  "(1970), Zacron trasladó la psicodelia a una funda que se podía accionar con el dedo. Al girar la rueda de cartón, cambiaban las imágenes del collage. El guiño al ocultismo de Page estaba en otro sitio: en algunos de los primeros vinilos, junto a la etiqueta central, se lee «Do what thou wilt» («Haz tu voluntad»), una frase de Aleister Crowley. Había que sacar el disco de la funda y acercarse para verla.": "(1970), Zacron put the psychedelia onto a sleeve you could operate with a finger. Turn the cardboard wheel and the collage images changed. The nod to Page’s interest in the occult was elsewhere: on some early pressings, beside the centre label, was Aleister Crowley’s phrase “Do what thou wilt”. You had to take the record out of its sleeve and look closely to see it.",
  "En 1975, Page volvió al dragón para su traje de escenario. Comparó el bordado con el de un kimono. Los dragones recorrían las mangas de la chaqueta negra y descendían por las campanas de terciopelo. Al levantar el arco, Page llevaba el dragón en el brazo. Ese recorrido, de la guitarra al traje, dice mucho de cómo Led Zeppelin construyó su sonido y su propia identidad visual.": "In 1975, Page returned to the dragon for his stage suit. He compared the embroidery to a kimono. Dragons ran down the sleeves of the black jacket and onto the velvet flares. When Page raised his bow, he wore the dragon on his arm. That journey, from guitar to suit, tells us a lot about how Led Zeppelin built their sound and their own visual identity.",
  "Fugazi. Retrato de la banda.": "Fugazi. Band portrait.",
  "Ian MacKaye podía salir a tocar con una camiseta lisa y unos pantalones de faena. Podría haber vestido igual alguien de la primera fila. Fugazi mantenía esa cercanía con entradas baratas, conciertos para todas las edades y ninguna camiseta oficial.": "Ian MacKaye could walk onstage in a plain T-shirt and work trousers. Someone in the front row could have been dressed the same way. Fugazi kept that closeness through cheap tickets, all-ages shows and no official T-shirts.",
  "Antes de Fugazi, MacKaye tocaba en The Teen Idles. En San Francisco vieron que el club Mabuhay Gardens marcaba con una X la mano de los menores: podían entrar, pero no pedir alcohol. Llevaron la idea a Washington y la X acabó en la portada de su primer disco. En 1981, «Straight Edge», de Minor Threat, dio nombre a una forma de vivir el punk sin alcohol ni drogas.": "Before Fugazi, MacKaye played in The Teen Idles. In San Francisco, they saw the Mabuhay Gardens mark underage clubgoers’ hands with an X: they could get in, but couldn’t order alcohol. The band took the idea back to Washington, and the X ended up on their first record sleeve. In 1981, Minor Threat’s “Straight Edge” gave a name to a way of living punk without alcohol or drugs.",
  "El mate más salvaje del punk": "Punk’s wildest dunk",
  "Filadelfia, 1988. Foto: Sean Gustilo.": "Philadelphia, 1988. Photo: Sean Gustilo.",
  "Fugazi nació en el hardcore de Washington D. C. Ian MacKaye cantaba y tocaba la guitarra; Guy Picciotto se sumó como vocalista y más adelante incorporó también la guitarra. Joe Lally tocaba el bajo y Brendan Canty, la batería.": "Fugazi grew out of the Washington, D.C. hardcore scene. Ian MacKaye sang and played guitar; Guy Picciotto joined as a vocalist and later took up guitar too. Joe Lally played bass and Brendan Canty played drums.",
  "El grupo se autogestionaba y publicaba sus discos en Dischord. Mantenían bajos los precios de las entradas y tocaban para todas las edades. Lo importante era que pudieras entrar a escucharles.": "The band ran things themselves and released their records on Dischord. They kept ticket prices low and played all-ages shows. What mattered was that you could get in and hear them.",
  "El 7 de agosto de 1988, el fanzine": "On 7 August 1988, the fanzine",
  "organizó un concierto benéfico en el gimnasio de la YWCA de Frankford, en Filadelfia. La entrada costaba cinco dólares. Mientras tocaban «Glue Man», Picciotto siguió cantando cabeza abajo, colgado de la canasta. Debajo, Canty seguía a la batería. La escena quedó en": "put on a benefit show in the gym of the Frankford YWCA in Philadelphia. Tickets cost five dollars. During “Glue Man”, Picciotto kept singing upside down, hanging from a basketball hoop. Beneath him, Canty stayed at his drums. The scene was captured in",
  ", el documental de Jem Cohen.": ", Jem Cohen’s documentary.",
  "Delante": "Front",
  "Detrás · Una frase de «Merchandise»": "Back · A line from “Merchandise”",
  "Fugazi no vendía camisetas oficiales, pero eso no impidió que circularan copias. Esta llevaba en la espalda una frase de «Merchandise»: «You are not what you own» («No eres lo que posees»). Cuando MacKaye dio con el fabricante, le propuso donar el equivalente a lo que habría cobrado el grupo por cada venta. El dinero fue a Rosie’s Place, un refugio para mujeres en Boston.": "Fugazi didn’t sell official T-shirts, but that didn’t stop bootlegs from circulating. This one carried a line from “Merchandise” on the back: “You are not what you own”. When MacKaye found the maker, he asked him to donate whatever the band would have earned from each sale. The money went to Rosie’s Place, a shelter for women in Boston.",
  "Berlín, 1992. Foto: Jim Saah.": "Berlin, 1992. Photo: Jim Saah.",
  "Lo reconocible en Rubin es su forma de decidir. Sus discos pueden sonar completamente distintos porque escucha primero qué tiene de particular cada artista. Su firma está en lo que decide dejar en primer plano. En los retratos pasa algo parecido: en uno va descalzo, con camiseta y pantalón corto; en el otro lleva traje y gafas oscuras. La ropa cambia y lo seguimos reconociendo por la silueta: el pelo largo y la barba.": "What makes Rubin recognisable is the way he makes decisions. His records can sound completely different because he listens first for what makes each artist distinct. His signature is in what he chooses to bring forward. The same goes for the portraits: in one he’s barefoot in a T-shirt and shorts; in the other he wears a suit and dark glasses. The clothes change, but you still know him by his silhouette: the long hair and the beard.",
  "En la edición original de": "In the original edition of",
  "El acto de crear": "The Creative Act",
  "llevó ese criterio al papel. Eligió una cubierta de tela, sin sobrecubierta, con un círculo y un punto en el centro: el símbolo alquímico del sol. En la contracubierta dejó el círculo vacío. La idea salió de una impresión en la que faltaba el punto por error. A Rubin le gustó esa ausencia: dejaba algo abierto a quien miraba.": "he brought that same approach to the page. He chose a cloth cover without a dust jacket, with a circle and a dot at its centre: the alchemical symbol for the sun. On the back he left the circle empty. The idea came from a print where the dot had been left off by mistake. Rubin liked the omission: it left room for whoever was looking.",
  "En Def Jam encontramos una referencia que nos toca más de cerca. Rubin cuenta que el burdeos y el gris de las primeras fundas venían de la ropa que se veía en Negril y en el Roxy. Recuerda las cazadoras de cuero burdeos y las chaquetas grises. Quería que el disco sonara a lo que pasaba dentro del club. La funda también llevaba algo de quienes estaban allí.": "Def Jam gives us a reference closer to home. Rubin says the burgundy and grey of the early sleeves came from the clothes he saw at Negril and the Roxy. He remembers burgundy leather jackets and grey jackets. He wanted the record to sound like what was happening inside the club. The sleeve carried something of the people who were there, too.",
  "En los clubes, el DJ llevaba el peso de la música. En muchos de los primeros discos de rap, en cambio, apenas se oía ese trabajo: el rapero grababa sobre una banda de R&B. Con Def Jam, Rubin apostó por llevar al vinilo lo que ya hacía la escena por su cuenta: cortar y mezclar discos, construir un ritmo y hacer sitio a la voz. Ahí está su aportación a la contracultura:": "In the clubs, the DJ carried the music. On many early rap records, by contrast, you could barely hear that work: the rapper recorded over an R&B band. With Def Jam, Rubin set out to put on vinyl what the scene was already doing for itself: cutting and mixing records, building a beat and making room for the voice. That was his contribution to counterculture:",
  "ayudó a que una escena nacida al margen llegara más lejos con su propio lenguaje": "he helped a scene that had grown up on the margins reach further in its own language",
  ". Para el fanzine, esa es la parte que importa: reconocer el criterio que ya existe en una escena antes de que alguien de fuera decida que merece atención.": ". For the fanzine, that’s what matters: recognising the judgement that already exists within a scene before anyone outside it decides it’s worth paying attention to.",
  "Ahí está lo que nos mueve en Visto de Revista:": "That’s what drives us at Visto de Revista:",
  "ver lo que ya está": "seeing what’s already there",
  ". Nos interesa lo que la ropa cuenta de quien la lleva y de la escena a la que pertenece. Cuando intervenimos una chaqueta vintage, nos fijamos tanto en lo que vamos a cambiar como en lo que queremos conservar. A veces es el desgaste del tejido; otras, la forma que ya tenía la prenda. Esas decisiones también son estilismo. Y al editar una historia, nos hacemos la misma pregunta: ¿qué merece que nos detengamos a mirar?": ". We’re interested in what clothes tell us about the people who wear them and the scenes they belong to. When we rework a vintage jacket, we pay as much attention to what we want to keep as to what we want to change. Sometimes it’s the wear in the fabric; sometimes it’s the shape the garment already has. Those decisions are part of styling, too. And when we edit a story, we ask ourselves the same question: what deserves a closer look?",
  "Rick Rubin: Identidad intrínseca": "Rick Rubin: Intrinsic Identity",
  "Camiseta lisa, pantalón corto, pies descalzos. Su forma de producir parte del mismo gesto: quitar capas.": "Plain T-shirt, shorts, bare feet. He starts producing with the same gesture: stripping back the layers.",
  "Reducir es su seña de identidad a todos los niveles.": "Stripping things back is his signature, on every level.",
  "En la contraportada de": "On the back cover of",
  "(1985), el debut de LL Cool J, esa idea quedó impresa en el crédito: «Reduced by Rick Rubin».": "(1985), LL Cool J’s debut, the idea appeared in the credit: “Reduced by Rick Rubin”.",
  "Antes de producir a los Beastie Boys, Rubin fue su DJ bajo el nombre de Double R. El trío venía del hardcore punk y con él grabó": "Before producing the Beastie Boys, Rubin was their DJ under the name Double R. The trio came from hardcore punk and went on to record",
  "(1986): bases de caja de ritmos, voces al frente y riffs de hard rock. En «No Sleep Till Brooklyn», el solo lo toca Kerry King, guitarrista de Slayer, a quienes Rubin también producía. El disco, editado por Def Jam, se convirtió en 1987 en el primer álbum de rap en alcanzar el número uno del Billboard 200. Ese cruce de géneros también se oye en «Walk This Way», donde Rubin reunió a Run-D.M.C. y Aerosmith.": "(1986) with him: drum-machine beats, voices up front and hard-rock riffs. Slayer’s Kerry King played the solo on “No Sleep Till Brooklyn”; Rubin was producing Slayer too. In 1987, the record became the first rap album to top the Billboard 200. You can hear that same crossing of genres in “Walk This Way”, where Rubin brought Run-D.M.C. and Aerosmith together.",
  "Beastie Boys y Rick Rubin.": "Beastie Boys and Rick Rubin.",
  "Con Johnny Cash hizo algo muy distinto. En el primer": "He did something very different with Johnny Cash. On the first",
  "(1994), bastaron la voz y la guitarra acústica. Nos interesa ese contraste: reducir no significa bajar el volumen ni vestir siempre de negro. Significa saber qué dejar en primer plano. Con los Beastie Boys, un riff. Con Cash, la voz. En Rubin, un perfil que se reconoce sin mirar la etiqueta.": "(1994), vocals and acoustic guitar were enough. It’s that contrast that interests us: stripping back doesn’t mean turning down the volume or always wearing black. It means knowing what to bring to the foreground. With the Beastie Boys, a riff. With Cash, the voice. With Rubin, a profile you recognise without looking at the label.",
  // Some notes · All I Wanted was a Pepsi.
  "Zboys, skate, trash y sub tendencies.": "Zboys, skate, trash and sub tendencies.",
  "HABLAMOS DE SUICIDAL.": "LET’S TALK ABOUT SUICIDAL.",
  "Para entender el universo de Suicidal Tendencies considero imprescindible retroceder una década y situarnos en Dogtown, entre Venice y Santa Mónica, en la costa californiana de los años 70.": "To understand the world of Suicidal Tendencies, I think we have to go back a decade to Dogtown, between Venice and Santa Monica, on the California coast in the 1970s.",
  "En 1975, un grupo de adolescentes procedentes de la escena local del surf irrumpía en los campeonatos de skate de Del Mar con una manera de patinar que cambiaría la historia de esta disciplina.": "In 1975, a group of teenagers from the local surf scene turned up at the Del Mar skateboarding championships with a way of skating that would change the history of the sport.",
  "Jay Adams, Tony Alva, Stacy Peralta, Peggy Oki y Jim «Red Dog» Muir, entre otros, formaban parte del Zephyr Competition Team, popularmente conocidos como los Z-Boys.": "Jay Adams, Tony Alva, Stacy Peralta, Peggy Oki and Jim “Red Dog” Muir were among the members of the Zephyr Competition Team, better known as the Z-Boys.",
  "Las piscinas vacías de las urbanizaciones californianas se convertirían en su particular extensión del océano Pacífico.": "The empty swimming pools of suburban California became their very own extension of the Pacific Ocean.",
  "Jim Muir, junto a Wes Humpston, fundaría Dogtown Skates, desarrollando una de las identidades gráficas más representativas de la historia del skateboarding.": "Jim Muir and Wes Humpston went on to found Dogtown Skates, creating one of the most distinctive graphic identities in skateboarding history.",
  "En 1981, su hermano pequeño, Mike Muir, se mudaría a vivir con él a Venice.": "In 1981, Jim’s younger brother, Mike Muir, moved in with him in Venice.",
  "Poco después nacía Suicidal Tendencies.": "Shortly afterwards, Suicidal Tendencies was born.",
  "En 1983, bajo el sello independiente Frontier Records y con la producción del fotógrafo Glen E. Friedman, Suicidal Tendencies publica su primer álbum homónimo.": "In 1983, Suicidal Tendencies released their self-titled debut album on the independent label Frontier Records. The photographer Glen E. Friedman produced it.",
  "Entre sus catorce cortes se encuentran": "The album’s fourteen tracks include",
  "e": "and",
  "Esta última merece especial atención por su manera de abordar la incomunicación familiar, la alienación adolescente y la patologización de determinadas conductas consideradas socialmente inadecuadas.": "That last track deserves particular attention for the way it tackles the breakdown of communication within families, teenage alienation and the tendency to treat behaviour deemed socially unacceptable as a sign of illness.",
  "Con música del bajista Louiche Mayorga, la canción transcurre entre el": "With music by bassist Louiche Mayorga, the song swings between",
  "y las explosiones de hardcore punk, acompañando el progresivo estado de frustración de su protagonista.": "and bursts of hardcore punk as its narrator grows increasingly frustrated.",
  "Institutionalised · Single de Suicidal Tendencies": "Institutionalised · Single by Suicidal Tendencies",
  "Mike intenta explicar qué le ocurre mientras todo su entorno parece tener una explicación bastante más elaborada que la suya sobre su propio estado mental.": "Mike tries to explain what’s happening to him, while everyone around him seems to have a far more elaborate theory about his state of mind than he does.",
  "El niño de la Pepsi": "The Pepsi Kid",
  "En una entrevista concedida al fanzine": "Speaking to the fanzine",
  "en 1983, Mike Muir desvelaba el origen de una de las referencias más célebres de la historia del hardcore punk americano.": "in 1983, Mike Muir revealed the origin of one of the most famous references in the history of American hardcore punk.",
  "Howie, un niño de doce años que solía pasar tiempo con ellos, le había contado, absolutamente desconcertado, que su madre se había negado a darle una Coca-Cola.": "Howie, a twelve-year-old who used to hang out with them, had told him, utterly bewildered, that his mother had refused to give him a Coke.",
  "La insistencia del niño por comprender el motivo de aquella negativa resultó tan divertida para Muir que decidió incorporar la anécdota a la letra de": "Muir was so amused by the boy’s determination to find out why she’d said no that he decided to work the story into the lyrics of",
  "La Coca-Cola se convirtió en una Pepsi.": "The Coke became a Pepsi.",
  "En aquella misma entrevista, Muir explicaba que conocía entre diez y quince amigos que habían pasado por instituciones psiquiátricas y cuestionaba la facilidad con la que algunos padres recurrían al internamiento ante su incapacidad para comprender a sus hijos.": "In that same interview, Muir said that between ten and fifteen of his friends had spent time in psychiatric institutions. He questioned how readily some parents had their children committed when they couldn’t understand them.",
  "Hay algo profundamente inquietante en la desproporción entre la petición de un refresco y la respuesta de un entorno adulto convencido de estar ante un problema de drogadicción.": "There’s something deeply unsettling about the gulf between a kid asking for a soft drink and the reaction of the adults around him, convinced he has a drug problem.",
  "Mike Muir y Mary Woronov · Institutionalized, 1984": "Mike Muir and Mary Woronov · Institutionalized, 1984",
  "La cultura visual de": "The visual culture of",
  "Dirigido por Bill Fishman en 1984, el videoclip de": "Directed by Bill Fishman in 1984, the video for",
  "constituye un pequeño documento audiovisual de la contracultura californiana de principios de los ochenta.": "is a little time capsule of California’s early eighties counterculture.",
  "Mike Muir, con su característica bandana y camisa de franela de cuadros, se dirige directamente a cámara mientras varios skaters patinan a su alrededor en el interior de un edificio abandonado.": "In his trademark bandana and checked flannel shirt, Mike Muir addresses the camera directly as skaters weave around him inside an abandoned building.",
  "Especial atención merece la elección de los actores que interpretan a sus padres. Jack Nance, protagonista de": "I’d single out the casting of his parents. Jack Nance, the star of",
  "de David Lynch, y Mary Woronov, vinculada a la Factory de Andy Warhol y actriz de": "by David Lynch, and Mary Woronov, a regular at Andy Warhol’s Factory who also appeared in",
  "La vivienda unifamiliar y la transformación del dormitorio adolescente en una habitación acolchada conviven con la estética de los lowriders y el skate californiano.": "The suburban house and the teenage bedroom that turns into a padded cell sit alongside the imagery of California’s lowrider and skate scenes.",
  "Una suerte de pesadilla doméstica americana con banda sonora de hardcore punk.": "A kind of American domestic nightmare with a hardcore punk soundtrack.",
  "Siempre me ha resultado especialmente interesante la confrontación que existía entre dos movimientos musicales que compartían buena parte de su inconformismo.": "I’ve always been fascinated by the hostility between two musical movements that shared much the same rebellious streak.",
  "El punk y el heavy metal.": "Punk and heavy metal.",
  "Durante los años 80, bandas como D.R.I., Corrosion of Conformity, S.O.D., The Accüsed y Suicidal Tendencies contribuirían a la consolidación del crossover thrash, un híbrido entre la velocidad, crudeza e inmediatez del hardcore punk y la complejidad instrumental del thrash metal.": "In the eighties, bands like D.R.I., Corrosion of Conformity, S.O.D., The Accüsed and Suicidal Tendencies helped establish crossover thrash, a hybrid of the speed, rawness and immediacy of hardcore punk and the instrumental complexity of thrash metal.",
  "La incorporación del guitarrista Rocky George supondría un punto de inflexión en la evolución musical de Suicidal Tendencies.": "The arrival of guitarist Rocky George marked a turning point in the sound of Suicidal Tendencies.",
  "En 1987 publican": "In 1987 they released",
  ", un álbum en el que la contundencia del hardcore punk comienza a convivir con una mayor presencia de riffs y solos de guitarra. Una evolución que despertaría cierta animadversión entre los sectores más puristas de la escena punk.": ", an album where guitar riffs and solos began to take up more space alongside the sheer force of hardcore punk. The shift earned them a degree of hostility from the purists on the punk scene.",
  "En este mismo álbum se encuentran": "That same album features",
  "y": "and",
  "Un año después, con la incorporación de Mike Clark como guitarrista rítmico, llegaría": "A year later, with Mike Clark on rhythm guitar, came",
  ", en el que se incluyen": ", featuring",
  "Personalmente, encuentro maravillosa la elección de Timothy Leary, una de las figuras más representativas de la contracultura psicodélica de los años sesenta, para interpretar al padre que le dice a su hijo que termine los deberes antes de salir a patinar.": "Personally, I think it’s a wonderful touch to cast Timothy Leary, one of the leading figures of the sixties psychedelic counterculture, as the father who tells his son to finish his homework before he goes out skating.",
  "El videoclip de": "The video for",
  "(1987) recupera la confrontación entre la autoridad parental y la cultura juvenil que ya habíamos visto en": "(1987) revisits the clash between parental authority and youth culture we’d already seen in",
  "Pero es en su portada donde me interesa detenerme.": "But it’s the cover I want to linger over.",
  "El rojo y el verde, separados por una fotografía colectiva, las pinceladas negras de acabado irregular, el amarillo del título y el inconfundible lettering blanco de Suicidal Tendencies.": "The red and the green, separated by a group photograph, the rough edges of the black brushstrokes, the yellow of the title and the unmistakable white lettering of Suicidal Tendencies.",
  "En primer plano, Mike Muir con una camisa de cuadros abotonada hasta el cuello, bandana y gorra con la visera levantada. A su lado, una tabla de skate. Detrás, la hermandad.": "In the foreground, Mike Muir in a checked shirt buttoned right up to the neck, a bandana and a cap with the brim flipped up. Beside him, a skateboard. Behind him, the brotherhood.",
  "Una fotografía de grupo que funciona como un manifiesto estético.": "A group photograph that doubles as an aesthetic manifesto.",
  "La influencia de la estética chola de Los Ángeles, el workwear americano y la cultura del skate resulta especialmente interesante desde el punto de vista de la indumentaria.": "What I find particularly interesting about the clothes is the influence of Los Angeles cholo style, American workwear and skate culture.",
  "Pantalones Dickies de corte amplio, bermudas por debajo de la rodilla, calcetines deportivos blancos de caña alta, camisetas de algodón, camisas de franela abotonadas hasta el cuello y bandanas de paisley.": "Loose-cut Dickies trousers, Bermuda shorts that fall below the knee, tall white sports socks, cotton T-shirts, flannel shirts buttoned all the way up and paisley bandanas.",
  "El juego de proporciones entre las prendas superiores sobredimensionadas, el largo de las bermudas y la altura de los calcetines genera una silueta perfectamente reconocible.": "The play of proportions between the oversized tops, the length of the shorts and the height of the socks creates an instantly recognisable silhouette.",
  "Especialmente significativa resulta la imagen de Mike Muir, con la bandana prácticamente sobre los ojos y esa particular manera de superponer prendas deportivas y ropa de trabajo.": "Mike Muir is a particularly striking example, with his bandana pulled down almost over his eyes and that very particular way he has of layering sportswear and workwear.",
  "Una hermandad con sus propios códigos de reconocimiento, indumentaria, simbología y lenguaje gráfico.": "A brotherhood with its own ways of recognising one another, its own dress codes, symbols and graphic language.",
  "Resulta imposible profundizar en la identidad visual de Suicidal Tendencies sin mencionar a Ric Clayton.": "It’s impossible to look closely at the visual identity of Suicidal Tendencies without mentioning Ric Clayton.",
  "Artista, ilustrador y músico, responsable del logotipo de la banda y de buena parte de sus primeras composiciones gráficas, Clayton se encontraba precisamente en la intersección entre la cultura chola de Los Ángeles, el skate de Dogtown y la escena hardcore punk de Venice.": "An artist, illustrator and musician, Clayton designed the band’s logo and much of their early artwork. His work sat at the intersection of LA’s cholo culture, Dogtown skateboarding and the Venice hardcore punk scene.",
  "Especialmente interesantes son las camisas blancas de segunda mano que Clayton intervenía a mano durante los primeros años de la banda, antes de que la serigrafía se generalizase en su producción textil.": "I’m particularly drawn to the second-hand white shirts Clayton customised by hand in the band’s early years, before screen printing became the norm for their clothing.",
  "Cada espalda se convertía en una pieza gráfica irrepetible.": "The back of each shirt became a one-off work of graphic art.",
  "Suicidal Tendencies · Primer álbum, 1983": "Suicidal Tendencies · Debut album, 1983",
  "El propio Glen E. Friedman explicaría años después que su intención era reunir a todos aquellos chavales que llevaban las camisas de Suicidal Tendencies para fotografiar el carácter tribal que se había generado alrededor de la banda.": "Years later, Glen E. Friedman himself explained that he’d wanted to bring together all the kids who wore Suicidal Tendencies shirts and capture on film the sense of tribal belonging that had grown up around the band.",
  "En la portada del primer álbum, las espaldas de la hermandad enmarcan la fotografía del grupo.": "On the cover of the debut album, the backs of the brotherhood frame the photograph of the band.",
  "Parte del archivo gráfico de Ric Clayton se recoge en el libro": "Part of Ric Clayton’s graphic archive appears in the book",
  "Lettering, diseño y estampación": "Lettering, design and printing",
  "La identidad tipográfica de Suicidal Tendencies merece un capítulo propio.": "The typographic identity of Suicidal Tendencies deserves a chapter of its own.",
  "A principios de los años 80, los integrantes de la hermandad comenzaron a levantar las viseras de sus gorras y a utilizar el reverso para escribir mensajes reivindicativos.": "In the early eighties, members of the brotherhood began flipping up the brims of their caps and writing messages of protest on the underside.",
  "Desde el punto de vista del diseño, encuentro especialmente interesante la apropiación de un espacio del accesorio que, por su propia funcionalidad, estaba destinado a permanecer oculto.": "What fascinates me from a design point of view is the way they made use of a part of the cap that, by its very design, was meant to stay hidden.",
  "En la portada de": "On the cover of",
  "se lee perfectamente la inscripción SUICIDAL en el reverso de la visera blanca.": "you can clearly read SUICIDAL on the underside of the white brim.",
  "Una gorra diseñada para protegerse del sol, con la visera deliberadamente levantada.": "A cap designed to keep the sun out of your eyes, the brim deliberately flipped up.",
  "Hay algo tremendamente punk en todo esto.": "There’s something so punk about the whole thing.",
  "Gorras de Suicidal Tendencies · Logotipo frontal": "Suicidal Tendencies caps · Front logo",
  "En 2014, Jim y Mike Muir volvieron a reunir ambos proyectos bajo la distribución de Dogtown × Suicidal.": "In 2014, Jim and Mike Muir brought the two projects back together under a single distribution banner, Dogtown × Suicidal.",
  "Ese mismo año, Jim Muir ingresaba en el Skateboarding Hall of Fame. Dos años después lo haría Suicidal Tendencies.": "That same year, Jim Muir was inducted into the Skateboarding Hall of Fame. Two years later, Suicidal Tendencies followed.",
  "Dos hermanos, dos generaciones de contracultura californiana y una misma procedencia.": "Two brothers, two generations of Californian counterculture, both from the same place.",
  "En este artículo me he querido detener en los orígenes de Suicidal Tendencies y en la construcción de toda una subcultura alrededor de la música, el skate y su particular identidad estética.": "In this piece I wanted to take a closer look at the origins of Suicidal Tendencies and the way an entire subculture grew up around their music, skateboarding and their distinctive aesthetic.",
  "Su posterior incursión en el funk, la incorporación de Robert Trujillo, el nacimiento de Infectious Grooves y la escena del funk metal, con especial atención a la técnica del": "Their later foray into funk, the arrival of Robert Trujillo, the birth of Infectious Grooves and the funk metal scene, with particular attention to the bass technique known as",
  ", merecen un capítulo aparte.": ", deserve a chapter of their own.",
  "Customización · Estilismo": "Customisation · Styling",
  "Dirección creativa · Customización": "Creative direction · Customisation",
  "Vaqueras florales": "Floral denim jackets",
  "Cazadora rosa": "Pink jacket",
  "Denim intervenido": "Reworked denim",
  "Editorial · Estilismo": "Editorial · Styling",
  "Publi 50s": "1950s advertising",
  "Diseño · Upcycling": "Design · Upcycling",
  "Diseño · Customización": "Design · Customisation",
  "Referencias · Dirección creativa": "References · Creative direction",
  "Diseño · Estilismo": "Design · Styling",
  "Street style · Estilismo": "Street style · Styling",
  "Experiencia editorial digital": "Digital editorial experience",
  "En Visto Metaverso partimos de fotografías de prendas reales para crear estilismos con criterio propio y presentarlos en escenarios digitales diseñados para la revista. Cualquier marca puede participar en el lookbook enviándonos fotografías de sus prendas.": "At Visto Metaverso, we start with photographs of real clothes, style them from our own point of view and put them in digital settings designed for the magazine. Any brand can take part in the lookbook by sending us photos of its garments.",
  "Queremos construir una comunidad de marcas que confíen en nuestras propuestas y compartan nuestra visión editorial. Además de aportar imágenes de sus colecciones, pueden patrocinar futuras ediciones del lookbook.": "We want to build a community of brands that trust our ideas and share our editorial vision. As well as supplying images from their collections, brands can sponsor future editions of the lookbook.",
  "Camiseta blanca con el logo de Visto de Revista.": "White T-shirt with the Visto de Revista logo.",
  "Ver más": "See more",
  "El Probador · Cambia las prendas y gira las piezas.": "The Fitting Room · Swap garments and turn them around.",
  "Lookbook Metaverso": "Metaverse Lookbook",
  "Selección digital · Visto de Revista": "Digital selection · Visto de Revista",
  "Un estilismo urbano presentado en el espacio virtual de la revista.": "A streetwear look presented in the magazine’s virtual space.",
  "Outfit de la estilista": "The stylist’s outfit",
  "Look anterior": "Previous look",
  "Siguiente look": "Next look",
  "La marca propone una prenda de su colección y nos envía fotografías y el enlace a su ficha de producto. La combinamos con piezas de archivo y de otras firmas para el lookbook de Visto Metaverso.": "A brand suggests a garment from its collection and sends us photos and a product link. For the Visto Metaverso lookbook, we style it with archive pieces and garments from other labels.",
  "Proponer una prenda": "Suggest a garment",
  "Ver propuesta en PDF": "View proposal PDF",
  "Estilismo y publicación": "Styling and publication",
  "La marca revisa el estilismo en su escenario digital antes de la publicación. El fanzine acredita cada pieza y enlaza a la ficha de la prenda seleccionada.": "The brand reviews the styling in its digital setting before publication. The fanzine credits each piece and links to the selected garment’s product page.",
  "Imágenes para la marca": "Images for the brand",
  "Entregamos una imagen del look completo y una versión vertical para historias. Al publicarlas, la marca acredita el estilismo a Visto de Revista y puede etiquetar su prenda con un enlace a la tienda.": "We deliver an image of the full look and a vertical version for Stories. When posting them, the brand credits Visto de Revista for the styling and can tag the featured piece with a shop link.",
  "Colaboración piloto": "Pilot collaboration",
  "Producimos las imágenes a cambio de una publicación de la marca con crédito a Visto de Revista y una historia con enlace al lookbook. Antes de empezar, acordamos la fecha de publicación y los usos de las imágenes.": "We produce the images in exchange for a brand post crediting Visto de Revista, plus a Story linking to the lookbook. Before we start, we agree on the publication date and how the images can be used.",
  "También desarrollamos campañas y lookbooks por encargo. Las marcas pueden patrocinar una edición de Visto Metaverso.": "We also create campaigns and lookbooks on commission. Brands can sponsor an edition of Visto Metaverso.",
  "Ejemplo de crédito": "Sample credit",
  "«Cuadros amarillos», del lookbook Visto Metaverso. Estilismo de Visto de Revista.": "“Yellow Checks”, from the Visto Metaverso lookbook. Styling by Visto de Revista.",
  "Ver este look en Visto Metaverso": "See this look in Visto Metaverso",
  "Una mirada compartida, una dirección común.": "A shared point of view, a common direction.",
  "Somos un fanzine independiente de moda y cultura visual. En nuestras producciones editoriales experimentamos con el estilismo, la fotografía y el upcycling.": "We’re an independent fashion and visual culture fanzine. Our editorials give us room to experiment with styling, photography and upcycling.",
  "Desarrollamos propuestas de estilismo conectadas con la identidad y el concepto de cada proyecto. Desde la selección de prendas y la creación de looks hasta la coordinación del vestuario durante la sesión, cuidamos que la idea funcione también ante la cámara.": "We shape the styling around the identity and idea behind each project. From choosing pieces and building looks to coordinating the wardrobe on set, we make sure the idea works in front of the camera too.",
  "Estilismo para producciones": "Styling for productions",
  "Para editoriales, campañas, lookbooks, ecommerce y sesiones de fotos o vídeo.": "For editorials, campaigns, lookbooks, e-commerce and photo or video shoots.",
  "A partir del briefing desarrollamos la propuesta visual y seleccionamos prendas, accesorios y referencias. Según la producción, también buscamos y coordinamos los looks, preparamos el vestuario y supervisamos el estilismo durante la sesión.": "Starting from the brief, we develop the visual approach and select clothes, accessories and references. Depending on the project, we also source and coordinate looks, prepare the wardrobe and oversee styling on set.",
  "Adaptamos cada propuesta al proyecto y la presupuestamos según el número de looks, las jornadas, la búsqueda de prendas y los desplazamientos necesarios.": "We tailor each proposal and quote to the number of looks, shoot days, sourcing and travel involved.",
  "Desarrollo de concepto e imagen": "Concept and image development",
  "Definimos la dirección visual de una sesión o un proyecto. La propuesta puede incluir referencias, un moodboard, looks y criterios de imagen coherentes con la identidad del proyecto.": "We define the visual direction of a shoot or project. The proposal can include references, a moodboard, looks and image guidelines in keeping with the project’s identity.",
  "Colaboraciones": "Collaborations",
  "Reunimos profesionales para producciones independientes.": "We bring creative professionals together for independent productions.",
  "Comparte tu portfolio si reconoces este lenguaje.": "Share your portfolio if this visual language feels familiar to you.",
  "Escríbenos": "Write to us",
  "Contacto editorial": "Editorial contact",
  "Ver portfolio de Blanca Pascua": "View Blanca Pascua’s portfolio",
  "Volver al inicio": "Back to top",
  "¿Hablamos?": "Shall we talk?",
  "Fanzine independiente de contracultura, música y moda. Creamos producciones editoriales, estilismos y proyectos de dirección de imagen, identidad visual y desarrollo de marca.": "An independent fanzine about counterculture, music and fashion. We create fashion editorials and work on styling, image direction, visual identity and brand development.",
  "Fanzine independiente de moda y cultura visual. Creamos producciones editoriales, estilismos y proyectos de dirección de imagen.": "Independent fashion and visual culture fanzine. We create editorials, styling and image direction projects.",
  "Contraste de texturas, denim amplio y una silueta urbana.": "Contrasting textures, wide-leg denim and a streetwear silhouette.",
  "Visto Metaverso · Capas y acento gráfico": "Visto Metaverso · Layers and a graphic accent",
  "Una chaqueta de cuadros aporta color a una combinación relajada.": "A checked jacket brings colour to an easy-going look.",
  "Abrigo negro y bufanda": "Layers and a graphic accent",
  "Capas urbanas y un acento gráfico en el estampado de la bufanda.": "Relaxed fit",
  "Camiseta de Visto de Revista. Estilismo de Blanca Pascua.": "Visto de Revista T-shirt. Trousers and trainers from the stylist’s own wardrobe.",
  "Punto de rombos, pantalón deportivo y slip-ons de Visto de Revista.": "Argyle knitwear, track pants and Visto de Revista slip-ons.",
  "Punto azul, plumífero corto y vaquero recto. Slip-ons de Visto de Revista.": "Blue knitwear, a cropped puffer and straight-leg jeans. Visto de Revista slip-ons.",
  "El probador interactivo de Visto Metaverso": "The interactive Visto Metaverso Fitting Room",
  "Volver a Visto de Revista": "Back to Visto de Revista",
  "Estilismo · Dirección creativa · Identidad visual": "Styling · Creative direction · Visual identity",
  "Todos": "All",
  "Estilismo": "Styling",
  "Dirección creativa": "Creative direction",
  "Identidad visual": "Visual identity",
  "Vestuario en televisión": "Television wardrobe",
  "Estilismo televisivo": "Television styling",
  "Retail · Imagen": "Retail · Image",
  "Estilismo · Editorial": "Styling · Editorial",
  "Referencias": "References",
  "Investigación visual · Dirección creativa": "Visual research · Creative direction",
  "Identidad visual · Diseño gráfico": "Visual identity · Graphic design",
  "Sobre mí": "About me",
  "Leer la biografía": "Read the bio",
  "Soy Blanca Pascua, estilista. Desarrollo conceptos visuales y construcción de imagen. Busco incorporarme a un equipo que me permita seguir creciendo y colaborando con otros perfiles creativos en proyectos editoriales, audiovisuales, de marca y de autor.": "I’m Blanca Pascua, a stylist. I develop visual concepts and build images. I’m looking to join a team where I can keep growing and work with other creatives on editorial, audiovisual, brand and independent projects.",
  "Mi experiencia en vestuario, showrooms, retail, visual merchandising y proyectos editoriales me ha permitido desarrollar un lenguaje propio, en el que las referencias de los años sesenta conviven con la actitud punk, el minimalismo y el detalle inesperado.": "My experience in wardrobe, showrooms, retail, visual merchandising and editorials has helped me develop my own visual language. References from the sixties sit alongside punk attitude, minimalism and the unexpected detail.",
  "Ese lenguaje toma forma en Visto de Revista, mi proyecto creativo personal: un espacio de investigación y experimentación en el que desarrollo propuestas de estilismo, fotografía, upcycling y creación visual.": "That language takes shape in Visto de Revista, my independent creative project. It’s a space to research and experiment with styling, photography, upcycling and image-making.",
  "Visto de Revista representa mi iniciativa y mi manera de entender la moda. Mi objetivo profesional es aportar esa mirada dentro de un equipo y construir imágenes en colaboración con otros perfiles creativos.": "Visto de Revista is how I take the initiative and express my view of fashion. My professional aim is to bring that perspective into a team and create images alongside other creatives.",
  "Propósito y valores": "Purpose and values",
  "A veces, lo que falta no es otra idea, sino saber ver lo que ya tenemos delante.": "Sometimes we don’t need another idea. We need to see what’s already in front of us.",
  "Mi trabajo empieza ahí. Analizar una identidad, reconocer su potencial y construir una imagen con criterio propio. A través del estilismo, la fotografía y la creación visual, doy forma a las ideas y busco los medios para llevarlas a cabo.": "That’s where my work begins: looking at an identity, recognising its potential and building an image with a point of view. Through styling, photography and image-making, I give ideas shape and find ways to realise them.",
  "Entiendo la moda como un lenguaje de expresión e identidad, donde los materiales, las formas, el color y las referencias culturales permiten construir nuevas narrativas.": "I see fashion as a language of expression and identity. Materials, shape, colour and cultural references can tell new stories.",
  "Defiendo una manera de crear basada en la autenticidad, la experimentación y el aprovechamiento de los recursos existentes. Reinterpretar, transformar y dar una segunda vida a las prendas forma parte de mi manera de entender el proceso creativo.": "I believe in creating with authenticity, experimentation and the resources already at hand. Reinterpreting, transforming and giving clothes a second life is part of how I work.",
  "Creo en el valor de lo hecho con intención, en la libertad de expresión y en una moda más consciente, donde la creatividad no dependa necesariamente de producir algo nuevo.": "I value work made with intention, freedom of expression and a more considered approach to fashion, where creativity doesn’t always depend on producing something new.",
  "Índice de estilismo, dirección creativa e identidad visual de Blanca Pascua.": "A selection of Blanca Pascua’s styling, creative direction and visual identity work.",
  "Ver el proyecto en el fanzine": "View the project in the fanzine",
  "Proyecto editorial de Visto de Revista.": "An editorial project by Visto de Revista.",
  "Volver al índice": "Back to contents",
  "Referencias · Blanca Pascua": "References · Blanca Pascua",
  "Verano en azul": "Summer in blue",
  "Ver el sumario del fanzine": "View the fanzine contents",
  "Vestuario en televisión · Blanca Pascua": "Television wardrobe · Blanca Pascua",
  "Accesos rápidos": "Quick links",
  "Navegación principal": "Main navigation",
  "Portada de Visto de Revista": "Visto de Revista cover",
  "Fotografías de portada": "Cover photographs",
  "Bajista ante el micrófono con la camiseta «Visto de Revista», en blanco y negro.": "Black-and-white photo of a bassist at the microphone in a Visto de Revista T-shirt.",
  "Blanca Pascua con gorra azul, cárdigan de rombos, pantalón deportivo azul y zapatillas blancas de Visto de Revista, ante flecos plateados.": "Blanca Pascua in a blue cap, argyle cardigan, blue track pants and white Visto de Revista trainers in front of silver fringe.",
  "Espalda de una chaqueta rosa con un ojo bordado.": "Back of a pink jacket embroidered with an eye.",
  "Una mujer sostiene una bolsa de tela con el logotipo de Visto de Revista junto a unas escaleras mecánicas, entre reflejos azules y rosas.": "A woman holds a Visto de Revista tote beside an escalator, amid blue and pink reflections.",
  "Mujer junto a la aleta trasera de un Cadillac.": "A woman beside the tailfin of a Cadillac.",
  "Tie Dye and the Secret Society of Badass, estilismos de la colección y retrato junto a un mural.": "Tie Dye and the Secret Society of Badass, looks from the collection and a portrait beside a mural.",
  "Retrato en blanco y negro con las manos enmarcando la mirada.": "Black-and-white portrait with hands framing the eyes.",
  "Página Teddy Grrrls con chaquetas vaqueras, cuadros rojos y estrellas bordadas.": "Teddy Grrrls page with denim jackets, red checks and embroidered stars.",
  "Chaqueta de cuero negra, punto rosa, vaqueros anchos y zapatillas.": "Black leather jacket, pink knit, wide-leg jeans and trainers.",
  "Chaqueta verde y blanca de Visto de Revista.": "Green-and-white Visto de Revista jacket.",
  "Retrato de moda en tonos cálidos, con un velo claro.": "Warm-toned fashion portrait with a light veil.",
  "Retrato con traje azul marino y pañuelo blanco en el bolsillo.": "Portrait in a navy suit with a white pocket square.",
  "Detalle de una chaqueta customizada con parche Misfits y letras pintadas.": "Detail of a customised jacket with a Misfits patch and painted lettering.",
  "Dos camisetas estampadas fotografiadas juntas.": "Two printed T-shirts photographed together.",
  "Gianni Vibez, dos vistas de una chaqueta vaquera customizada.": "Gianni Vibez, two views of a customised denim jacket.",
  "Collage de la colección Life is tricky (Stay in your magic) con camisetas tie-dye y chaquetas con aplicaciones y bordados.": "Collage for Life is tricky (Stay in your magic), with tie-dye tees and embellished, embroidered jackets.",
  "Camiseta blanca de estampación gráfica, fotografiada en el exterior.": "White graphic-print T-shirt photographed outdoors.",
  "Espalda de una cazadora vaquera con una fotografía de David Bowie en el escenario fijada con imperdibles.": "Back of a denim jacket with a photograph of David Bowie onstage, attached with safety pins.",
  "Espalda de chaqueta vaquera con cuadros rojos y estrellas doradas.": "Back of a denim jacket with red checks and gold stars.",
  "Cárdigan gris de cuello negro, vaqueros negros, zapatillas plateadas y bolso naranja y negro.": "Grey cardigan with a black collar, black jeans, silver trainers and an orange-and-black bag.",
  "Anna con gafas de sol y camisa de cuadros, sosteniendo un vaso.": "Anna in sunglasses and a checked shirt, holding a glass.",
  "Cazadora vaquera clara sobre un jersey fucsia, con un parche redondo en el pecho y tela de flores en el cuello y el bolsillo.": "Light denim jacket over a fuchsia knit, with a round chest patch and floral fabric on the collar and pocket.",
  "Camisetas tie-dye y chaquetas intervenidas junto a la diseñadora.": "The designer beside tie-dye T-shirts and reworked jackets.",
  "Composición con la portada de ACOTEX y la página de editorial y sumario de la revista.": "Layout featuring the ACOTEX cover, editorial and contents page.",
  "Retrato de una mujer sentada en la parte trasera de un coche clásico.": "Portrait of a woman sitting in the back of a classic car.",
  "Sastrería azul con chaleco y cuello de contraste.": "Blue tailoring with a waistcoat and contrast collar.",
  "Collage violeta de The Secret Society of Badass con la cazadora vaquera de espaldas en primer plano.": "Violet collage for The Secret Society of Badass with the back of a denim jacket in the foreground.",
  "Moodboard de publicidad con referencias de moda de los años cincuenta.": "Advertising moodboard with 1950s fashion references.",
  "Chaqueta vaquera con panel floral multicolor en la espalda.": "Denim jacket with a multicoloured floral panel on the back.",
  "Un niño con gafas de sol azules y bañador turquesa se apoya en una orca hinchable en la piscina. En el margen inferior de la Polaroid se lee «PANTONE® 14-4812 TCX Aqua Splash».": "A child in blue sunglasses and turquoise swimwear leans on an inflatable orca. The Polaroid caption reads “PANTONE® 14-4812 TCX Aqua Splash”.",
  "Retrato a contraluz con un vestido claro de encaje y cadenas dispuestas sobre el torso.": "Backlit portrait in a light lace dress with chains across the torso.",
  "The Flamingo Club, composición editorial en tonos pastel.": "The Flamingo Club, a pastel editorial composition.",
  "Chaqueta de cuadros amarillos, pantalón beige y zapatillas.": "Yellow checked jacket, beige trousers and trainers.",
  "Reduce, Re-use, Re-cycle, Rewear, Repeat sobre rayas rojas y azules.": "Reduce, Re-use, Re-cycle, Rewear, Repeat on red and blue stripes.",
  "No Rain No Flowers, collage de prendas intervenidas, flores, arcoíris y retratos.": "No Rain No Flowers, a collage of reworked clothes, flowers, rainbows and portraits.",
  "Composición de The Secret Society of Badass con prendas gráficas en verde, azul y lila.": "The Secret Society of Badass composition, with graphic pieces in green, blue and lilac.",
  "Detalle de la espalda de una chaqueta con cadenas y aplicaciones doradas.": "Detail of the back of a jacket with chains and gold embellishments.",
  "The Sartorialist, tres retratos de sastrería en azul.": "The Sartorialist, three portraits in blue tailoring.",
  "Zapatos rojos y blancos, calcetines blancos y un peine rojo.": "Red-and-white shoes, white socks and a red comb.",
  "Camiseta blanca estampada junto a un monopatín amarillo.": "White printed T-shirt beside a yellow skateboard.",
  "Polaroid del delantero de la cazadora vaquera en un campo. Los bolsillos coral llevan tiras de tela floral y un ribete de perlas.": "Polaroid of the front of the denim jacket in a field. The coral pockets have floral strips and pearl trim.",
  "La modelo posa en un sillón ante una librería con un vestido color bronce con tachuelas.": "A model in a bronze studded dress poses in an armchair in front of a bookcase.",
  "Camiseta negra con el nombre de la colección en la espalda.": "Black T-shirt with the collection name on the back.",
  "Página de Visto de Revista con una modelo sobre un coche clásico.": "A Visto de Revista page with a model perched on a classic car.",
  "Espalda de una chaqueta negra con el texto «Pretty in Punk», rayas blancas en diagonal y tachuelas.": "Back of a black jacket with “Pretty in Punk” lettering, diagonal white stripes and studs.",
  "Retrato de calle con abrigo en medio del movimiento de los peatones.": "Street portrait in a coat amid the movement of pedestrians.",
  "Página de inspiración Vogue con camiseta marinera, gorra y falda roja.": "Vogue-inspired page with a striped sailor top, cap and red skirt.",
  "Dos sudaderas grises con los motivos gráficos de The Secret Society of Badass.": "Two grey sweatshirts with graphics from The Secret Society of Badass.",
  "Polaroid de la misma cazadora de espaldas. Un panel de flores en rosa, amarillo y turquesa ocupa la espalda bajo un pequeño parche.": "Polaroid of the back of the same jacket. A pink, yellow and turquoise floral panel sits beneath a small patch.",
  "Camiseta de la colección The Secret Society of Badass de Visto de Revista.": "Visto de Revista T-shirt from The Secret Society of Badass collection.",
  "Lámina de inspiración «David Bowie and the Owl Eye by Mick Rock» con tres imágenes del gesto de enmarcar los ojos con las manos.": "“David Bowie and the Owl Eye by Mick Rock” reference sheet with three views of hands framing the eyes.",
  "Ilustración de una puerta verde y un ojo para The Doors of Perception.": "Illustration of a green door and an eye for The Doors of Perception.",
  "Primitive, composición punk con una chaqueta negra intervenida.": "Primitive, a punk composition featuring a reworked black jacket.",
  "Modelo con una chaqueta negra de Jimi Hendrix y vaqueros sobre fondo lila.": "Model in a black Jimi Hendrix jacket and jeans against a lilac backdrop.",
  "Editorial de inspiración publicitaria de los años cincuenta con un conjunto rosa.": "Editorial inspired by 1950s advertising, featuring a pink look.",
  "Anna con un vestido rosa junto a un Cadillac rojo.": "Anna in a pink dress beside a red Cadillac.",
  "Chaqueta rosa con un bordado en el pecho.": "Pink jacket with embroidery on the chest.",
  "Camiseta azul y blanca de Visto de Revista con estampación tie-dye.": "Blue-and-white Visto de Revista tie-dye T-shirt.",
  "Un puesto de ropa al sol, con un perchero de colores y mesas de prendas de segunda mano.": "A sunlit clothes stall, with a colourful rail and tables of second-hand clothes.",
  "Portada Teddy Grrrls con dos figuras en blanco y negro y una selección de chaquetas intervenidas.": "Teddy Grrrls cover with two black-and-white figures and a selection of reworked jackets.",
  "Editorial marinera con sombreros, camisetas de rayas y luz de costa.": "Nautical editorial with hats, striped T-shirts and coastal light.",
  "Dos camisetas intervenidas colgadas en un perchero.": "Two reworked T-shirts hanging from a rail.",
  "Collage «Pretty in Punk» con la cazadora de David Bowie, la publicación de ACOTEX y el rótulo «Estilismo publicado».": "“Pretty in Punk” collage featuring David Bowie’s jacket, the ACOTEX publication and the words “Published styling”.",
  "Camiseta tie-dye verde y negra entre las ramas.": "Green-and-black tie-dye T-shirt among branches.",
  "Fotografía de street style con abrigo marrón y vaqueros.": "Street-style photograph with a brown coat and jeans.",
  "Espalda de una chaqueta con un panel tejido de colores.": "Back of a jacket with a colourful woven panel.",
  "Abrigo negro con capucha gris, bufanda de cuadros y vaqueros.": "Black coat with a grey hood, checked scarf and jeans.",
  "Vestido rosa entre palmeras bajo un cielo azul.": "Pink dress among palm trees under a blue sky.",
  "Ilustración de una mano verde con un ojo en la palma.": "Illustration of a green hand with an eye in its palm.",
  "Etiqueta No Rain No Flowers con una margarita.": "No Rain No Flowers label with a daisy.",
  "No Fast Fashion, página de detalles en denim y cuero.": "No Fast Fashion, a detail page on denim and leather.",
  "Página de cierre de The Rockabilly Way con el título integrado en la fotografía.": "The Rockabilly Way closing page with the title set into the photograph.",
  "The Last of the Teddy Girls, página de referencias con las fotografías en blanco y negro de Ken Russell.": "The Last of the Teddy Girls reference page with Ken Russell’s black-and-white photographs.",
  "Portada de ACOTEX con el retrato en blanco y negro, la cabecera amarilla y el titular «Cool Hunting».": "ACOTEX cover with a black-and-white portrait, yellow masthead and “Cool Hunting” headline.",
  "Traje azul marino con corbata roja y pañuelo blanco.": "Navy suit with a red tie and white pocket square.",
  "Motivos gráficos de ojos, manos y cerebros para la colección.": "Graphics of eyes, hands and brains for the collection.",
  "Chaqueta vaquera con cuello y canesú de cuadros blancos y negros.": "Denim jacket with a black-and-white checked collar and yoke.",
  "Retrato con lazo negro, chaqueta de solapas doradas y camiseta de David Bowie sobre un fondo oscuro difuminado.": "Portrait with a black bow, gold lapels and a David Bowie T-shirt against a dark, blurred background.",
  "Look en negro con parches de color en el pantalón.": "Black look with coloured patches on the trousers.",
  "Motocicleta turquesa y detalle del look de su acompañante.": "Turquoise motorcycle and a detail of its passenger’s look.",
  "Detalle de bordado en la solapa de una chaqueta rosa.": "Embroidery detail on the lapel of a pink jacket.",
  "Pausar carrusel": "Pause carousel",
  "Editoriales de Visto de Revista": "Visto de Revista editorials",
  "Jill Bryson y Rose McDowall, de Strawberry Switchblade, con lazos y prendas de lunares.": "Jill Bryson and Rose McDowall of Strawberry Switchblade in bows and polka dots.",
  "Bajista al micrófono con una camiseta blanca que lleva las letras de Visto de Revista.": "Bassist at the microphone in a white Visto de Revista T-shirt.",
  "Cubierta de Untypical Girls, de Sam Knee, con un retrato impreso en puntos de color.": "Cover of Sam Knee’s Untypical Girls with a halftone colour portrait.",
  "Jimmy Page toca la guitarra con la chaqueta del dragón en el escenario.": "Jimmy Page playing guitar onstage in the dragon jacket.",
  "Jimmy Page sostiene una guitarra de doble mástil con la chaqueta bordada.": "Jimmy Page holding a double-neck guitar in the embroidered jacket.",
  "Los cuatro integrantes de Led Zeppelin posan juntos; Jimmy Page lleva el traje del dragón.": "The four members of Led Zeppelin pose together, with Jimmy Page in his dragon suit.",
  "Los cuatro integrantes de Fugazi; Ian MacKaye lleva una camiseta lisa.": "The four members of Fugazi; Ian MacKaye is in a plain T-shirt.",
  "Guy Picciotto canta cabeza abajo, colgado de una canasta, sobre la batería de Brendan Canty.": "Guy Picciotto sings upside down from a basketball hoop above Brendan Canty’s drums.",
  "Anverso de la camiseta blanca con el texto This Is Not a Fugazi T-Shirt.": "Front of the white T-shirt reading “This Is Not a Fugazi T-Shirt”.",
  "Reverso de la camiseta, con el texto You Are Not What You Own.": "Back of the T-shirt reading “You Are Not What You Own”.",
  "Fugazi sobre el escenario, de espaldas al público, en Berlín.": "Fugazi onstage in Berlin, with their backs to the crowd.",
  "Rick Rubin descalzo, sentado, con camiseta lisa y pantalón corto, en blanco y negro.": "Black-and-white portrait of Rick Rubin sitting barefoot in a plain T-shirt and shorts.",
  "Rick Rubin con traje oscuro y gafas de sol, en un retrato en color.": "Colour portrait of Rick Rubin in a dark suit and sunglasses.",
  "Beastie Boys y Rick Rubin posan juntos en ropa de invierno, en blanco y negro.": "Black-and-white portrait of the Beastie Boys and Rick Rubin in winter clothes.",
  "Páginas de The Secret Society of Badass": "Pages from The Secret Society of Badass",
  "Página de presentación de Tie Dye and the Secret Society of Badass.": "Opening page of Tie Dye and the Secret Society of Badass.",
  "Familias de Upcycling": "Upcycling groups",
  "Páginas de Upcycling": "Upcycling pages",
  "Cazadora vaquera floral: delantera y espalda": "Floral denim jacket: front and back",
  "Cazadora rosa: delantera y espalda": "Pink jacket: front and back",
  "Apartados de The Rockabilly Way": "Sections of The Rockabilly Way",
  "Páginas de The Rockabilly Way": "Pages from The Rockabilly Way",
  "Páginas de Publi 50s": "Pages from 1950s advertising",
  "Páginas de No Rain No Flowers": "Pages from No Rain No Flowers",
  "Páginas de Life is tricky (Stay in your magic)": "Pages from Life is tricky (Stay in your magic)",
  "Estampado de Life is Tricky con el ojo azul y el lema «Stay in your magic».": "Life is Tricky print with a blue eye and the words “Stay in your magic”.",
  "Espalda de la sudadera con capucha de Life is Tricky.": "Back of the Life is Tricky hoodie.",
  "Sudadera blanca de Life is Tricky en una percha, ante una cortina de flecos plateados.": "White Life is Tricky sweatshirt on a hanger against silver fringe.",
  "Páginas de David Bowie and the Owl Eye · Pretty in Punk": "Pages from David Bowie and the Owl Eye · Pretty in Punk",
  "Páginas de Gianni Vibez": "Pages from Gianni Vibez",
  "Páginas de The Sartorialist": "Pages from The Sartorialist",
  "Personaje de Visto Metaverso con la camiseta blanca Visto de Revista ante un telón de flecos plateados.": "Visto Metaverso character in a white Visto de Revista T-shirt in front of silver fringe.",
  "Looks de Visto Metaverso": "Visto Metaverso looks",
  "Modelo con sombrero negro, plumífero azul y negro, cárdigan azul, vaquero recto, bolso de flores y zapatillas blancas.": "Model in a black hat, blue-and-black puffer, blue cardigan, straight-leg jeans, floral bag and white trainers.",
  "Chaqueta de cuadros amarillos combinada con un jersey negro, un pantalón color arena y zapatillas negras y amarillas.": "Yellow checked jacket with a black knit, sand-coloured trousers and black-and-yellow trainers.",
  "Visto Metaverso · El Probador": "Visto Metaverso · The Fitting Room",
  "Volver a la revista": "Back to the magazine",
  "Cerrar la aparición": "Dismiss mascot",
  "Disciplinas del portfolio": "Portfolio disciplines",
  "Índice de trabajos de Blanca Pascua": "Index of Blanca Pascua’s work",
  "Ampliar la fotografía de Sobre mí": "Enlarge the About Me photograph",
  "Lámina original de Sobre mí con el retrato de Blanca Pascua con un jersey blanco.": "Original About Me page with a portrait of Blanca Pascua in a white jumper.",
  "Imagen ampliada": "Enlarged image",
  "Galería de Drive Bierzo Tennis Academy": "Drive Bierzo Tennis Academy gallery",
  "Maqueta de Drive Bierzo Tennis Academy con referencias del archivo del tenis.": "Drive Bierzo Tennis Academy mock-up with tennis archive references.",
  "Sudadera blanca y verde con la ilustración de la academia.": "White-and-green sweatshirt with the academy’s illustration.",
  "Aplicación de la identidad en una sudadera blanca, frontal y manga.": "The identity applied to the front and sleeve of a white sweatshirt.",
  "Identidad Drive Bierzo Tennis Academy y colección deportiva.": "Drive Bierzo Tennis Academy identity and sportswear collection.",
  "Sudadera blanca con motivos de tenis en verde.": "White sweatshirt with green tennis graphics.",
  "Logotipo de Drive Bierzo Tennis Academy en negro y verde.": "Black-and-green Drive Bierzo Tennis Academy logo.",
  "Sudadera de la academia con una ilustración en el frontal.": "Academy sweatshirt with an illustration on the front.",
  "Detalle del logotipo y de la manga de una sudadera blanca.": "Logo and sleeve detail on a white sweatshirt.",
  "Logotipo y secuencia ilustrada de un golpe de tenis.": "Logo and illustrated sequence of a tennis stroke.",
  "Galería de Visto de Revista": "Visto de Revista gallery",
  "Visto de Revista, nombre del proyecto sobre un escaparate.": "Visto de Revista project name on a shop window.",
  "Fotografía de archivo de Visto de Revista con reflejos y texturas.": "Visto de Revista archive photograph with reflections and textures.",
  "Composición de manos y tipografía de Visto de Revista.": "Composition of hands and Visto de Revista typography.",
  "Label & Tags, diseños de etiquetas para las prendas de Visto de Revista.": "Label & Tags, label designs for Visto de Revista garments.",
  "Intervención gráfica con el nombre de Visto de Revista.": "Graphic treatment of the Visto de Revista name.",
  "Sistema gráfico de Visto de Revista en violeta.": "Visto de Revista graphic system in violet.",
  "Retrato en tonos violetas con camiseta gráfica.": "Violet-toned portrait in a graphic T-shirt.",
  "Cubierta amarilla del portfolio de Blanca Pascua.": "Yellow cover of Blanca Pascua’s portfolio.",
  "Firma de Visto de Revista sobre una fotografía en tonos dorados.": "Visto de Revista signature over a gold-toned photograph.",
  "Galería de Las Blondies": "Las Blondies gallery",
  "Cazadora universitaria roja de Las Blondies, frontal y espalda.": "Red Las Blondies varsity jacket, front and back.",
  "Aplicación de Las Blondies en el lateral de un vehículo.": "Las Blondies identity on the side of a vehicle.",
  "Composición tipográfica de Las Blondies en rosa y azul.": "Las Blondies typographic composition in pink and blue.",
  "Cartel de Las Blondies con tres figuras de uniforme rosa en un taller.": "Las Blondies poster with three figures in pink uniforms in a workshop.",
  "Logotipo de Las Blondies en rosa, amarillo y azul.": "Las Blondies logo in pink, yellow and blue.",
  "Presentación de la identidad visual de Las Blondies.": "Presentation of the Las Blondies visual identity.",
  "Página de la identidad de Las Blondies con prendas, logotipo y vehículo.": "Las Blondies identity page with clothing, logo and vehicle.",
  "Galería de Me": "Me gallery",
  "Selección de prendas y accesorios en una tienda.": "Selection of clothes and accessories in a shop.",
  "Retrato en el exterior con un look blanco y un bolso negro.": "Outdoor portrait in a white look with a black bag.",
  "Galería de Referencias": "References gallery",
  "Página de referencias musicales y fotográficas en blanco y negro.": "Black-and-white page of musical and photographic references.",
  "Referencias de moda, fotografía, discos y cine.": "References from fashion, photography, records and film.",
  "Página de referencias de la edición fanzine.": "Reference page from the fanzine edition.",
  "Composición de referencias de música y fotografía con acentos rosas.": "Music and photography reference layout with pink accents.",
  "Galería de School Project": "School Project gallery",
  "School Project, composición editorial de estilismo con los looks y las localizaciones del proyecto.": "School Project styling editorial with the project’s looks and locations.",
  "Modelo con gafas crema, chaqueta negra con ribete claro y falda de cuadros, con un zapato en la mano.": "Model in cream glasses, a black jacket with pale trim and a checked skirt, holding a shoe.",
  "Modelo rubia con vestido de pata de gallo reflejada en un espejo con luces redondas.": "Blonde model in a houndstooth outfit reflected in a mirror with round lights.",
  "School Project, dos looks fotografiados en una tienda de discos.": "School Project, two looks photographed in a record shop.",
  "El tacón de un zapato negro se clava en una hamburguesa sobre un mantel de cuadros verdes y blancos.": "The heel of a black shoe presses into a burger on a green-and-white checked tablecloth.",
  "Galería de Some Snaps": "Some Snaps gallery",
  "Retrato en blanco y negro de Blanca Pascua con gafas de sol y bufanda, tomando una foto con una Pentax K1000.": "Black-and-white portrait of Blanca Pascua in sunglasses and a scarf, taking a photo with a Pentax K1000.",
  "Cinco músicos tocan ante una cortina de flecos plateados. En primer plano, una pandereta, un teclado y una guitarra roja.": "Five musicians play in front of silver fringe. A tambourine, keyboard and red guitar are in the foreground.",
  "El público de espaldas en una foto de concierto en sepia. En el margen de la Polaroid se lee a mano «Smiths Westerns, London 2011».": "Sepia concert photograph with the crowd seen from behind. The Polaroid margin reads “Smiths Westerns, London 2011” by hand.",
  "Dos bolsos amarillos, un plátano y un busto de maniquí con gafas de sol. En el marco de la Polaroid se lee «Loriblu, Tenerife 2016».": "Two yellow bags, a banana and a mannequin bust in sunglasses. The Polaroid frame reads “Loriblu, Tenerife 2016”.",
  "Un rostro se superpone al reflejo de una calle con peatones, farolas y un letrero rojo bajo un cielo turquesa.": "A face is superimposed over the reflection of a street with pedestrians, lamps and a red sign under a turquoise sky.",
  "Cactus, flores y hojas de palmera rodean una hornacina de piedra con una figura en su interior.": "Cacti, flowers and palm leaves surround a stone niche containing a figure.",
  "Timón de madera y palanca de mando en la cabina de un barco con paneles rojizos.": "Wooden wheel and throttle in a boat cabin with reddish panelling.",
  "Un rostro de perfil asoma de la arena, con el pelo rizado y la orilla de la playa al fondo.": "A face in profile emerges from the sand, with curly hair and the shoreline behind.",
  "Una persona con camisa de cuadros rosas y jersey anudado apoya el brazo en un banco con la inscripción «ZOO YORK».": "Someone in a pink checked shirt with a sweater tied around them leans on a bench marked “ZOO YORK”.",
  "Manos sobre una guitarra eléctrica y el reflejo de un amplificador Marshall.": "Hands on an electric guitar and the reflection of a Marshall amplifier.",
  "Una torre de piedra se alza entre tejados y chimeneas, con una colina arbolada al fondo.": "A stone tower rises between rooftops and chimneys, with a wooded hill behind.",
  "Un poste de señales en silueta frente a una plaza y la fachada gótica de una iglesia.": "A silhouetted signpost in front of a square and a Gothic church façade.",
  "Una bicicleta y dos paseantes junto a una barandilla, entre reflejos de luz naranja.": "A bicycle and two pedestrians beside a railing, amid orange light reflections.",
  "Figuras desenfocadas junto a una valla, con árboles al fondo y un reflejo anaranjado.": "Blurred figures beside a fence, with trees behind and an orange reflection.",
  "Una mujer con gafas de sol y auriculares sentada en un vagón, junto a una barra azul.": "A woman in sunglasses and headphones sits in a train carriage beside a blue rail.",
  "Una mano blanca de maniquí sobre una prenda turquesa. En el pie de la Polaroid se lee «Joseph Ribkoff, Tenerife 2016» con letra irregular en tinta azul.": "A white mannequin hand on a turquoise garment. The Polaroid margin reads “Joseph Ribkoff, Tenerife 2016” in irregular blue lettering.",
  "Una mano tatuada guía el taco sobre el tapete verde de una mesa de billar. La bola blanca queda en primer plano.": "A tattooed hand guides the cue across green pool-table felt. The white ball is in the foreground.",
  "Un niño sonríe con gafas de sol de carey en un retrato de luz dorada.": "A smiling child in tortoiseshell sunglasses in golden light.",
  "Galería de Vestuario en televisión": "Television wardrobe gallery",
  "Vestuario en televisión, composición con fotografías de plató.": "Television wardrobe layout with photographs from the set.",
  "Presentadora en el sillón del plató con chaqueta oscura y blusa roja.": "Presenter in a studio armchair wearing a dark jacket and red blouse.",
  "Vestido azul sin mangas en un plató de televisión.": "Sleeveless blue dress in a television studio.",
  "Presentadora con una prenda roja en el sillón del programa.": "Presenter in red in the programme’s armchair.",
  "Vestido estampado y botas altas en plató.": "Printed dress and tall boots on set.",
  "Vestido coral fotografiado en el interior del estudio.": "Coral dress photographed in the studio.",
  "Composición de vestuario de un programa deportivo.": "Wardrobe layout for a sports programme.",
  "Detalle del vestido azul durante la preparación del programa.": "Detail of the blue dress during preparations for the programme.",
  "Pantalón negro y top blanco ante el croma verde.": "Black trousers and a white top in front of a green screen.",
  "Jersey claro y pantalón de talle alto entre bastidores.": "Light jumper and high-waisted trousers backstage.",
  "Vestuario del equipo en un plató deportivo.": "Wardrobe for the team on a sports set.",
  "Traje claro en un programa deportivo de televisión.": "Light suit on a television sports programme.",
  "Galería de Visual merchandising": "Visual merchandising gallery",
  "Conjunto en blanco, negro y amarillo en un maniquí de tienda.": "White, black and yellow look on a shop mannequin.",
  "Maniquí con camiseta gráfica y complementos de color.": "Mannequin in a graphic tee with colourful accessories.",
  "Maniquíes con piezas estampadas y sombreros.": "Mannequins in printed garments and hats.",
  "Página de visual merchandising con varias vistas del espacio de venta.": "Visual merchandising page with several views of the retail space.",
  "Detalle del montaje de producto con suelo de damero.": "Product display detail with a checkerboard floor.",
  "Estilismo, composición de looks, maniquíes y espacios de tienda.": "Styling, outfit compositions, mannequins and shop interiors.",
  "Reproducir": "Play",
  "Reproducir carrusel": "Play carousel"
};
  const atributos = ['aria-label', 'alt', 'title'];
  const memoria = 'visto-de-revista-idioma';
  const normalizar = valor => valor.trim().replace(/\s+/gu, ' ');
  const traducir = valor => {
    const clave = normalizar(valor);
    if (Object.hasOwn(dictionario, clave)) return dictionario[clave];
    const ampliar = 'Ampliar imagen. ';
    if (clave.startsWith(ampliar)) {
      const foto = clave.slice(ampliar.length);
      return 'Enlarge image. ' + (Object.hasOwn(dictionario, foto) ? dictionario[foto] : foto);
    }
    return null;
  };
  const omitidos = 'script,style,noscript,textarea,code,[data-selector-idioma]';
  const originalesTexto = new WeakMap();
  const originalesAtributos = new WeakMap();
  let idioma = 'es';

  function actualizarTexto(nodo) {
    if (!nodo.parentElement || nodo.parentElement.closest(omitidos)) return;
    let registro = originalesTexto.get(nodo);
    if (!registro || registro.ultimo !== nodo.data) {
      registro = { original: nodo.data, ultimo: nodo.data };
    }
    const original = registro.original;
    const traduccion = idioma === 'en' ? traducir(original) : null;
    const valor = traduccion === null ? original : original.replace(/\S[\s\S]*\S|\S/u, () => traduccion);
    if (valor !== nodo.data) nodo.data = valor;
    registro.ultimo = valor;
    // Do not store whitespace or unchanged proper names.
    if (valor !== original || originalesTexto.has(nodo)) originalesTexto.set(nodo, registro);
  }

  function actualizarAtributo(nodo, nombre) {
    if (!nodo.hasAttribute(nombre) || nodo.closest(omitidos)) return;
    const registros = originalesAtributos.get(nodo) || new Map();
    const actual = nodo.getAttribute(nombre);
    let registro = registros.get(nombre);
    if (!registro || registro.ultimo !== actual) registro = { original: actual, ultimo: actual };
    const valor = (idioma === 'en' ? traducir(registro.original) : null) ?? registro.original;
    if (valor !== actual) nodo.setAttribute(nombre, valor);
    registro.ultimo = valor;
    if (valor !== registro.original || registros.has(nombre)) {
      registros.set(nombre, registro);
      originalesAtributos.set(nodo, registros);
    }
  }

  function leerRama(raiz) {
    if (raiz.nodeType === Node.TEXT_NODE) {
      actualizarTexto(raiz);
      return;
    }
    if (raiz.nodeType !== Node.ELEMENT_NODE || raiz.closest(omitidos)) return;
    for (const nombre of atributos) actualizarAtributo(raiz, nombre);
    for (const nodo of raiz.querySelectorAll('[aria-label],[alt],[title]')) {
      for (const nombre of atributos) actualizarAtributo(nodo, nombre);
    }
    const textos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    while (textos.nextNode()) actualizarTexto(textos.currentNode);
  }

  const observar = new MutationObserver(cambios => {
    for (const cambio of cambios) {
      if (cambio.type === 'characterData') actualizarTexto(cambio.target);
      else if (cambio.type === 'attributes') actualizarAtributo(cambio.target, cambio.attributeName);
      else for (const nodo of cambio.addedNodes) leerRama(nodo);
    }
  });
  const estilo = document.createElement('style');
  estilo.textContent = "[data-selector-idioma]{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;white-space:nowrap;flex-shrink:0}\n[data-selector-idioma] .idioma-corto{display:none}\n[data-selector-idioma] button[data-idioma]{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.2rem .15rem;color:inherit;background:none;border:0;border-radius:0;text-transform:none;letter-spacing:0;font:400 .78rem/1.1 \"Courier New\",monospace;white-space:nowrap;cursor:pointer}\n[data-selector-idioma] button[data-idioma]:hover,[data-selector-idioma] button[data-idioma][aria-pressed=\"true\"]{text-decoration:underline;text-underline-offset:.2em}\n[data-selector-idioma] button[data-idioma]:focus-visible{outline:2px solid currentColor;outline-offset:1px}\n.cabecera-edicion .accesos-edicion:has([data-selector-idioma]){align-items:center;gap:clamp(.65rem,1.4vw,1.4rem)}\n.cabecera-con-idioma{flex-wrap:wrap;column-gap:1rem}\n.cabecera-portfolio.cabecera-con-idioma [data-selector-idioma]{margin-inline-start:auto}\n.probador-shell nav.cabecera-con-idioma{justify-content:space-between}\n@media(max-width:46rem){\n  .cabecera-edicion .accesos-edicion:has([data-selector-idioma]) a[href=\"#sumario\"]{display:none}\n  .cabecera-edicion [data-selector-idioma]{gap:0}\n  .cabecera-edicion [data-selector-idioma] .idioma-completo{display:none}\n  .cabecera-edicion [data-selector-idioma] .idioma-corto{display:inline}\n  .cabecera-edicion [data-selector-idioma] button[data-idioma]{min-width:32px}\n}\n@media(max-width:25rem){\n  .cabecera-portfolio.cabecera-con-idioma .vuelta{order:2;flex-basis:100%}\n}\nhtml[lang=\"en\"] [data-look=\"4\"]:has(#metaverse-look-04[data-titulo=\"Abrigo negro y bufanda\"]) [data-titulo-actual]::before{content:\"Layers and a graphic accent\"}\nhtml[lang=\"en\"] [data-look=\"4\"]:has(#metaverse-look-04[data-titulo=\"Abrigo negro y bufanda\"]) [data-texto-actual]::before{content:\"Relaxed fit\"}\nhtml[lang=\"en\"] [data-look=\"5\"]:has(#metaverse-look-05[data-texto=\"Camiseta de Visto de Revista. Estilismo de Blanca Pascua.\"]) [data-titulo-actual]::after{content:\"Visto de Revista T-shirt. Trousers and trainers from the stylist’s own wardrobe.\"}\n";
  document.head.append(estilo);
  const control = document.createElement('div');
  control.dataset.selectorIdioma = '';
  control.setAttribute('role', 'group');
  for (const [codigo, nombre] of [['es','Español'], ['en','English']]) {
    const boton = document.createElement('button');
    boton.setAttribute('type','button');
    boton.setAttribute('lang', codigo);
    boton.setAttribute('aria-label', nombre);
    boton.setAttribute('title', nombre);
    boton.dataset.idioma = codigo;
    const largo = document.createElement('span');
    largo.className = 'idioma-completo';
    largo.textContent = nombre;
    const corto = document.createElement('span');
    corto.className = 'idioma-corto';
    corto.setAttribute('aria-hidden','true');
    corto.textContent = codigo.toUpperCase();
    boton.replaceChildren(largo,corto);
    boton.addEventListener('click', () => elegir(codigo, true));
    control.append(boton);
  }
  const encabezado = document.querySelector('.probador-shell nav') ||
    document.querySelector('.cabecera-edicion .accesos-edicion') ||
    document.querySelector('.cabecera-portfolio');
  if (!encabezado) return;
  encabezado.append(control);
  if (encabezado.matches('.cabecera-portfolio, .probador-shell nav')) encabezado.classList.add('cabecera-con-idioma');

  function preferido() {
    const explicito = new URL(location.href).searchParams.get('lang');
    if (explicito === 'en' || explicito === 'es') return explicito;
    try { return localStorage.getItem(memoria) === 'en' ? 'en' : 'es'; }
    catch (_) { return 'es'; }
  }

  function elegir(valor, escribir) {
    observar.disconnect();
    idioma = valor;
    document.documentElement.lang = valor;
    control.setAttribute('aria-label', valor === 'en' ? 'Language' : 'Idioma');
    for (const b of control.children) b.setAttribute('aria-pressed', String(b.dataset.idioma === valor));
    if (escribir || new URL(location.href).searchParams.has('lang')) {
      try { localStorage.setItem(memoria, valor); } catch (_) {}
    }
    if (escribir) {
      const direccion = new URL(location.href);
      if (valor === 'en') direccion.searchParams.set('lang', 'en');
      else direccion.searchParams.delete('lang');
      if (direccion.href !== location.href) history.replaceState(history.state,'',direccion.href);
    }
    const titulo = document.querySelector('title');
    if (titulo) leerRama(titulo);
    const descripcion = document.querySelector('meta[name="description"]');
    if (descripcion) actualizarAtributo(descripcion, 'content');
    leerRama(document.body);
    if (valor === 'en') observar.observe(document.body, {
      subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:atributos
    });
  }
  elegir(preferido(), false);
  window.addEventListener('pageshow', () => {
    if (preferido() !== idioma) elegir(preferido(), false);
  });
})();
