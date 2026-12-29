// Alles wat de pagina doet behalve de grote squishy (die staat in jelly.js)
document.documentElement.classList.add('js');

const NL = document.documentElement.lang === 'nl';

document.addEventListener('DOMContentLoaded', () => {
  // hoe het werkt: de stap in beeld bepaalt wat de telefoon laat zien
  const stappen = [...document.querySelectorAll('.stap')];
  const schermen = [...document.querySelectorAll('.scherm img')];
  if (stappen.length && schermen.length && 'IntersectionObserver' in window) {
    const kies = i => {
      stappen.forEach(s => s.classList.toggle('aan', s.dataset.stap === i));
      schermen.forEach(s => s.classList.toggle('aan', s.dataset.stap === i));
    };
    const io = new IntersectionObserver(items => {
      for (const it of items) if (it.isIntersecting) kies(it.target.dataset.stap);
    }, {rootMargin: '-45% 0px -45% 0px'});
    stappen.forEach(s => io.observe(s));
  }

  // album: knijpen, en alles in goud
  const album = document.getElementById('album');
  const goud = document.getElementById('goud');
  const bron = (n, gezicht) => '/img/sq/' + n + gezicht + (album.classList.contains('goud') ? 'g' : '') + '.webp';
  for (const vak of album.querySelectorAll('button.vak')) {
    const img = vak.querySelector('img'), n = vak.dataset.n, naam = vak.textContent.trim();
    vak.setAttribute('aria-label', NL ? naam + ', knijp erin' : 'Squeeze the ' + naam);
    let terug;
    const knijp = () => { clearTimeout(terug); img.src = bron(n, 2); vak.classList.add('knijp'); };
    const los = () => { vak.classList.remove('knijp'); terug = setTimeout(() => { img.src = bron(n, 0); }, 650); };
    vak.addEventListener('pointerdown', knijp);
    for (const e of ['pointerup', 'pointerleave', 'pointercancel']) vak.addEventListener(e, los);
    vak.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); knijp(); } });
    vak.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') los(); });
    vak.addEventListener('pointerenter', () => { new Image().src = bron(n, 2); }, {once: true});
  }
  goud.addEventListener('click', () => {
    const aan = goud.getAttribute('aria-pressed') !== 'true';
    goud.setAttribute('aria-pressed', String(aan));
    album.classList.toggle('goud', aan);
    for (const vak of album.querySelectorAll('button.vak')) vak.querySelector('img').src = bron(vak.dataset.n, 0);
  });

  // trailer: YouTube pas laden na een klik, via het domein zonder cookies
  const knop = document.querySelector('.speler-knop');
  if (knop) knop.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/JONvqvOM3v8?autoplay=1&rel=0&playsinline=1&modestbranding=1';
    f.title = NL ? 'Trailer van Smoosh Rush' : 'Smoosh Rush trailer';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.setAttribute('allowfullscreen', '');
    knop.replaceWith(f);
    f.focus();
  });
});
