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
    let temporizador;

    function programar() {
      clearTimeout(temporizador);
      if (enMarcha && visible && !pulsando && !document.hidden) {
        temporizador = setTimeout(() => {
          avanzar(!menosMovimiento.matches);
          programar();
        }, intervalo);
      }
    }

    function reproducir(estado) {
      enMarcha = estado;
      boton.textContent = estado ? 'Pausar' : 'Reproducir';
      boton.setAttribute('aria-label', boton.textContent + ' carrusel');
      folio.setAttribute('aria-live', estado ? 'off' : 'polite');
      programar();
    }

    function soltar() {
      if (!pulsando) return;
      pulsando = false;
      programar();
    }

    boton.addEventListener('click', () => reproducir(!enMarcha));
    menosMovimiento.addEventListener('change', () => {
      if (menosMovimiento.matches) reproducir(false);
    });
    pista.closest('[data-lector]').addEventListener('focusin', evento => {
      if (evento.target !== boton && evento.target.matches(':focus-visible')) reproducir(false);
    });
    pista.addEventListener('pointerdown', () => { pulsando = true; programar(); });
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    window.addEventListener('blur', soltar);
    pista.addEventListener('scroll', programar, { passive: true });
    document.addEventListener('visibilitychange', programar);
    new IntersectionObserver(([entrada]) => {
      visible = entrada.intersectionRatio >= 0.3;
      programar();
    }, { threshold: 0.3 }).observe(pista);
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
    const ultimo = paginas.length - 1;
    let actual = -1;
    let fotograma = 0;

    function limitar(indice) {
      return Math.max(0, Math.min(indice, ultimo));
    }

    function mostrar(indice) {
      if (indice === actual) return;
      const foco = document.activeElement;
      if (actual >= 0) paginas[actual].querySelector('.ampliar')?.setAttribute('tabindex', '-1');
      actual = indice;
      const pagina = paginas[actual];
      pagina.querySelector('.ampliar')?.setAttribute('tabindex', '0');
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

    anterior?.addEventListener('click', () => ir(actual - 1));
    siguiente?.addEventListener('click', () => ir(actual + 1));
    lector.addEventListener('keydown', evento => {
      if (evento.altKey || evento.ctrlKey || evento.metaKey) return;
      if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
        evento.preventDefault();
        ir(actual + (evento.key === 'ArrowRight' ? 1 : -1));
      }
    });
    pista.addEventListener('scroll', () => {
      if (!fotograma) fotograma = requestAnimationFrame(() => {
        fotograma = 0;
        leerPosicion();
      });
    }, { passive: true });

    pista.querySelectorAll('.ampliar').forEach(boton => { boton.tabIndex = -1; });
    mostrar(0);
    leerPosicion();
    if (rotacion) prepararRotacion(pista, rotacion, folio, animar => ir(actual + 1, animar));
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
        control.ir(control.paginas.indexOf(destino));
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
