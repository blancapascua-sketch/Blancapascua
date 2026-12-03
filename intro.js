(() => {
  const intro = document.getElementById('intro-revista');
  const esPortada = !location.hash || ['#portada', '#inicio'].includes(location.hash);
  const vuelveDesdeLaRevista = location.hash && document.referrer.startsWith(location.origin + '/');
  if (!document.documentElement.classList.contains('lectura') || !esPortada || vuelveDesdeLaRevista) return;
  if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;

  const marca = intro.querySelector('.marca-intro');
  if (!marca) return;
  const logo = marca.querySelector('img');
  const eventos = new AbortController();
  const opciones = { signal: eventos.signal };
  let limite = window.setTimeout(cerrar, 4000);
  let observador;

  function cerrar() {
    clearTimeout(limite);
    observador?.disconnect();
    eventos.abort();
    intro.remove();
  }

  function empezar(clase) {
    clearTimeout(limite);
    intro.classList.add(clase);
    limite = window.setTimeout(cerrar, 3600);
  }

  function mostrarFirmaEstatica() {
    if (logo.complete) {
      if (logo.naturalWidth) empezar('firma-estatica');
      else cerrar();
    } else {
      logo.addEventListener('load', () => empezar('firma-estatica'), opciones);
      logo.addEventListener('error', cerrar, opciones);
    }
  }

  function animar(hoja) {
    // Caja en el logotipo original, posición en la hoja de letras y giro de cada pieza.
    const letras = [
      [208, 212, 175, 325, 4, -9],        // Visto
      [355, 271, 71, 234, 187, 13],
      [415, 270, 143, 248, 266, -8],
      [532, 218, 120, 286, 417, 8],
      [634, 284, 131, 194, 545, 12],
      [822, 209, 139, 317, 684, -8],      // de
      [949, 297, 141, 222, 831, 9],
      [1139, 212, 187, 313, 980, -10],    // Revista
      [1310, 296, 142, 223, 1175, 8],
      [1430, 256, 139, 261, 1325, -7],
      [1546, 272, 70, 233, 1472, 13],
      [1605, 270, 143, 247, 1550, -9],
      [1722, 218, 121, 288, 1701, 7],
      [1825, 273, 139, 237, 1830, 10]
    ];
    const anchoLogo = Number(logo.getAttribute('width'));
    const altoLogo = Number(logo.getAttribute('height'));
    const porcentaje = (valor, total) => (valor / total * 100) + '%';
    const fragmento = document.createDocumentFragment();
    marca.style.setProperty('--imagen-letras', 'url("' + hoja.src + '")');
    const piezas = letras.map(([x, y, ancho, alto, inicio, giro]) => {
      const letra = document.createElement('span');
      letra.className = 'letra-intro';
      Object.assign(letra.style, {
        left: porcentaje(x, anchoLogo),
        top: porcentaje(y, altoLogo),
        width: porcentaje(ancho, anchoLogo),
        height: porcentaje(alto, altoLogo),
        backgroundSize: porcentaje(hoja.naturalWidth, ancho) + ' ' + porcentaje(hoja.naturalHeight, alto),
        backgroundPosition: porcentaje(inicio, hoja.naturalWidth - ancho) + ' ' + porcentaje(4, hoja.naturalHeight - alto)
      });
      letra.style.setProperty('--giro', giro + 'deg');
      letra.style.setProperty('--vaiven', (giro * 1.4) + '%');
      fragmento.append(letra);
      return { letra, base: y + alto };
    });
    marca.append(fragmento);

    function ajustarSuelo() {
      const escala = marca.getBoundingClientRect().width / anchoLogo;
      const centro = intro.getBoundingClientRect().height / 2;
      for (const { letra, base } of piezas) {
        letra.style.setProperty('--recorrido', (centro + (altoLogo / 2 - base) * escala) + 'px');
      }
    }
    ajustarSuelo();
    observador = new ResizeObserver(ajustarSuelo);
    observador.observe(intro);
    observador.observe(marca);
    empezar('firma-animada');
  }

  intro.hidden = false;
  intro.addEventListener('animationend', evento => {
    if (evento.target === intro && evento.animationName === 'abrir-revista') cerrar();
  }, opciones);
  intro.addEventListener('click', cerrar, opciones);
  window.addEventListener('keydown', cerrar, opciones);
  window.addEventListener('hashchange', cerrar, opciones);
  window.addEventListener('pagehide', cerrar, opciones);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !window.ResizeObserver) {
    mostrarFirmaEstatica();
    return;
  }
  const hoja = new Image();
  hoja.fetchPriority = 'high';
  hoja.addEventListener('load', () => animar(hoja), opciones);
  hoja.addEventListener('error', mostrarFirmaEstatica, opciones);
  hoja.src = new URL('letras-intro.webp', logo.src).href;
})();
