(() => {
  const header = document.querySelector('.site-header');
  const button = document.querySelector('.menu-toggle');
  const nav = document.querySelector('#section-navigation');
  const links = [...nav.querySelectorAll('a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const mobile = window.matchMedia('(max-width: 900px)');
  let frame = null;

  function closeMenu(returnFocus = false) {
    nav.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Open section menu');
    if (returnFocus) button.focus();
  }

  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    nav.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close section menu' : 'Open section menu');
  });

  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || !mobile.matches) return;
    closeMenu();
    const section = document.querySelector(link.hash);
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      closeMenu(true);
    }
  });

  document.addEventListener('click', event => {
    if (!header.contains(event.target)) closeMenu(nav.contains(document.activeElement));
  });

  header.addEventListener('focusout', event => {
    if (!header.contains(event.relatedTarget)) closeMenu();
  });

  function highlightSection() {
    frame = null;
    const readingLine = (mobile.matches ? header.getBoundingClientRect().height : 0) + 64;
    let active = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= readingLine) active = section;
    }
    // The final section may be too short to reach the reading line at the bottom of the page.
    if (Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2) {
      active = sections[sections.length - 1];
    }
    for (const link of links) {
      if (link.hash === `#${active.id}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function scheduleHighlight() {
    if (frame === null) frame = requestAnimationFrame(highlightSection);
  }

  function updateHeaderSize() {
    document.documentElement.style.setProperty('--header-height', `${header.getBoundingClientRect().height}px`);
    scheduleHighlight();
  }

  function alignFragment() {
    updateHeaderSize();
    const target = sections.find(section => `#${section.id}` === window.location.hash);
    if (target) target.scrollIntoView();
    scheduleHighlight();
  }

  mobile.addEventListener('change', () => {
    const focusInNav = nav.contains(document.activeElement);
    const focusOnButton = document.activeElement === button;
    closeMenu(mobile.matches && focusInNav);
    if (!mobile.matches && focusOnButton) links[0].focus();
    updateHeaderSize();
  });

  document.documentElement.classList.add('navigation-ready');
  new ResizeObserver(updateHeaderSize).observe(header);
  window.addEventListener('scroll', scheduleHighlight, { passive: true });
  window.addEventListener('resize', updateHeaderSize);
  // Resolve the sticky-header offset before following a fragment after a viewport change.
  window.addEventListener('hashchange', alignFragment);
  window.addEventListener('pageshow', alignFragment);
  updateHeaderSize();
})();
