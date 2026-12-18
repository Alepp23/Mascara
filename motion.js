(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover:hover) and (pointer:fine)");
  let smooth;
  function setupScroll() {
    smooth?.destroy();
    smooth = undefined;
    if (reduce.matches || !fine.matches || !window.Lenis) return;
    smooth = new Lenis({
      autoRaf:true, lerp:.16, allowNestedScroll:true,
      prevent:element => element.matches("dialog,textarea,select,[contenteditable]")
    });
  }
  setupScroll();
  reduce.addEventListener("change",setupScroll);
  fine.addEventListener("change",setupScroll);

  document.addEventListener("click",event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || reduce.matches || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null,"",link.hash);
    const focusTarget = () => {
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({preventScroll:true});
    };
    if (!smooth) {
      target.scrollIntoView({behavior:"smooth"});
      focusTarget();
      return;
    }
    smooth.scrollTo(target, {
      duration:.88, easing:t => t<.5 ? 4*t*t*t : 1-4*(1-t)**3,
      onComplete:focusTarget
    });
  });

  const reveal = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.classList.add("seen");
      reveal.unobserve(target);
    }
  },{rootMargin:"0px 0px -4% 0px"});
  function watch(element) {
    element.classList.add("pending");
    reveal.observe(element);
  }
  document.querySelectorAll(".rise,.mask-marquee,.archives-toolbar,.archives-status,.site-footer,.archive-card").forEach(watch);
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      node.querySelectorAll?.(".archive-card").forEach(watch);
    }
  }).observe(document.querySelector("#archives-grid"), {childList:true});

  const credits = document.getElementById("credits");
  document.querySelector('[aria-controls="credits"]').addEventListener("click", () => {
    credits.showModal();
    credits.scrollTop = 0;
  });
  credits.addEventListener("click", event => {
    if (event.target !== credits) return;
    const box = credits.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) credits.close();
  });

  for (const link of document.querySelectorAll(".nav-label,.site-footer nav :is(a,button)")) {
    const label = document.createElement("span");
    label.textContent = label.dataset.label = link.textContent;
    link.setAttribute("aria-label",link.textContent);
    link.replaceChildren(label);
  }
  for (const heading of document.querySelectorAll(".footer-type")) {
    heading.setAttribute("aria-label",heading.textContent);
    heading.replaceChildren(...Array.from(heading.textContent,(char,i) => {
      const span = document.createElement("span");
      span.textContent = char;
      span.setAttribute("aria-hidden","true");
      span.style.setProperty("--letter",i);
      return span;
    }));
  }

  // Track only the pointer within the wordmark. Reuse existing portraits.
  const home = document.querySelector(".footer-home");
  const card = home.querySelector(".footer-print");
  const photos = [...document.querySelectorAll(".mask-front img")].slice(0,10);
  let lastPhoto;
  home.addEventListener("pointermove",event => {
    if (event.pointerType !== "mouse" || reduce.matches) return;
    const bounds = home.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const photo = photos[Math.min(photos.length-1,Math.floor(x / bounds.width * photos.length))];
    if (photo && lastPhoto !== photo) {
      lastPhoto = photo;
      const image = photo.cloneNode();
      image.loading = "eager";
      card.replaceChildren(image);
    }
    card.style.transform = "translate3d(" + x + "px," + (event.clientY-bounds.top) + "px,0) rotate(" + (x/bounds.width*18-9) + "deg)";
  });
  // Keep the picture still. The two faces of the lettering sit at different depths.
  const hero = document.querySelector(".hero-intro");
  const logo = hero.querySelector(".brand-plate");
  const flyer = hero.querySelector(".dive");
  let aimFrame;
  hero.addEventListener("pointermove",event => {
    if (event.pointerType !== "mouse" || reduce.matches || aimFrame) return;
    aimFrame = requestAnimationFrame(() => {
      aimFrame = undefined;
      const box = hero.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - .5;
      const y = (event.clientY - box.top) / box.height - .5;
      flyer.style.translate = (-x*4)+"% "+(-y*5)+"%";
      logo.style.transform = "rotateY("+ (x*24) +"deg) rotateX("+ (-y*18) +"deg)";
    });
  });
  hero.addEventListener("pointerleave", () => {
    cancelAnimationFrame(aimFrame);
    aimFrame = undefined;
    flyer.style.removeProperty("translate");
    logo.style.removeProperty("transform");
  });
  const bell = document.querySelector(".bell");
  bell.addEventListener("pointermove",event => {
    if (reduce.matches || event.pointerType !== "mouse") return;
    const bounds = bell.getBoundingClientRect();
    bell.style.translate = (event.clientX-bounds.left-bounds.width/2)*.12+"px "+(event.clientY-bounds.top-bounds.height/2)*.24+"px";
  });
  bell.addEventListener("pointerleave",()=>bell.style.removeProperty("translate"));
})();
