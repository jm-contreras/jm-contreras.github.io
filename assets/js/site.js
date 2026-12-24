// Minimal JS: nav toggle, year, small enhancements
(function(){
  // year
  const y = new Date().getFullYear();document.getElementById('year')&&(document.getElementById('year').textContent = y);

  // mobile nav
  const nav = document.getElementById('site-nav');
  const toggle = document.getElementById('nav-toggle');
  toggle && toggle.addEventListener('click', ()=>{
    const isOpen = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', isOpen);
  });

  // Escape closes the mobile menu and returns focus to its button
  document.addEventListener('keydown', (e)=>{
    if(e.key === 'Escape' && nav && nav.classList.contains('open')){nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.focus()}
  });

  // close nav on link click (mobile)
  nav && nav.addEventListener('click', (e)=>{
    if(e.target.tagName === 'A' && window.innerWidth < 820){nav.classList.remove('open');toggle && toggle.setAttribute('aria-expanded','false')}
  });

  // theme toggle (initial value set pre-paint by inline <head> script)
  const themeToggle = document.getElementById('theme-toggle');
  themeToggle && themeToggle.addEventListener('click', ()=>{
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try{ localStorage.setItem('theme', next); }catch(e){}
  });
  // keep following the OS until the visitor makes an explicit choice
  try{
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change', (e)=>{
      if(!localStorage.getItem('theme')) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
    });
  }catch(e){}

  // smooth hash scroll fallback for browsers without CSS smooth scroll
  function offsetScrollToHash(){
    if(location.hash){
      const el = document.querySelector(location.hash);
      if(el){
        const top = el.getBoundingClientRect().top + window.scrollY - 64; // account for header
        window.scrollTo({top, behavior:'smooth'});
      }
    }
  }
  window.addEventListener('load', ()=>{setTimeout(offsetScrollToHash, 50)});
  window.addEventListener('hashchange', offsetScrollToHash);

  // Contact form: submit via fetch and show inline status
  const T = document.documentElement.lang === 'es' ? {
    sending: 'Enviando…',
    sent: 'Gracias. Tu mensaje fue enviado.',
    failed: 'Algo salió mal. Inténtalo de nuevo o escríbeme por correo.',
    network: 'Error de conexión. Inténtalo de nuevo o escríbeme por correo.'
  } : {
    sending: 'Sending…',
    sent: 'Thanks — your message was sent.',
    failed: 'Something went wrong. Please try again or email directly.',
    network: 'Network error. Please try again or email directly.'
  };
  function initContactForm(){
    const form = document.getElementById('contact-form');
    const status = document.getElementById('contact-status');
    if(!form || !status) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = T.sending;
      status.hidden = true;
      status.classList.remove('error','success');
      try{
        const resp = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: {'Accept': 'application/json'}
        });
        const data = await resp.json().catch(() => ({}));
        if(resp.ok && data.success !== false){
          status.textContent = T.sent;
          status.classList.add('success');
          form.reset();
        } else {
          status.textContent = (document.documentElement.lang === 'en' && data && data.message) || T.failed;
          status.classList.add('error');
        }
      }catch(err){
        status.textContent = T.network;
        status.classList.add('error');
      }finally{
        status.hidden = false;
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  initContactForm(); // script is deferred, so the DOM is ready
})();
