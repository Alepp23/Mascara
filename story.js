(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const bell = document.querySelector(".bell");
  const burst = document.querySelector(".hero-art .burst");
  const ring = new Audio("./assets/films/bell.mp3");
  bell.addEventListener("click", () => {
    ring.currentTime = 0;
    ring.play().catch(() => {});
    if (motion.matches) return;
    for (const effect of [burst, ...bell.querySelectorAll(".hammer,.echo")]) {
      effect.getAnimations().forEach(animation => animation.cancel());
    }
    const strikes = {duration:380, iterations:3, easing:"ease-out"};
    burst.animate([{scale:1},{scale:1.056,offset:.22},{scale:1}], strikes);
    bell.querySelector(".hammer").animate(
      [{rotate:"0deg"},{rotate:"-30deg",offset:.22},{rotate:"8deg"},{rotate:"0deg"}], strikes);
    bell.querySelector(".echo").animate(
      [{opacity:0,scale:1},{opacity:1,scale:1,offset:.22},{opacity:0,scale:1.55}], strikes);
  });

  // Derive the reverse face from the visible crop, including new portraits.
  const sample = document.createElement("canvas");
  sample.width = sample.height = 16;
  const ctx = sample.getContext("2d", {willReadFrequently:true});
  for (const img of document.querySelectorAll(".mask-front img")) {
    function tint() {
      if (!img.naturalWidth) return;
      if (img.dataset.crop) {
        const [x,y,size] = img.dataset.crop.split(",").map(Number);
        const height = 16500 / size;
        const width = height * img.naturalWidth / img.naturalHeight * 316 / 264;
        img.style.width = width+"%";
        img.style.height = height+"%";
        img.style.left = Math.max(100-width,Math.min(0,50-x*width/165))+"%";
        img.style.top = Math.max(100-height,Math.min(0,50-y*height/165))+"%";
      }
      const {width,height,top,left} = img.style;
      const w = parseFloat(width) || 100, h = parseFloat(height) || 100;
      ctx.drawImage(img, (parseFloat(left)||0)*.16, (parseFloat(top)||0)*.16, w*.16,h*.16);
      const pixels = ctx.getImageData(0,0,16,16).data;
      const rgb = [0,1,2].map(channel => {
        let sum = 0;
        for (let y=0;y<16;y++) for (const x of [0,1,14,15]) sum += pixels[(y*16+x)*4+channel];
        return Math.round(sum/64);
      });
      const [r,g,b] = rgb.map(v => ((v/255+.055)/1.055)**2.4);
      const back = img.parentElement.nextElementSibling;
      back.style.setProperty("--card-bg", "rgb("+rgb.join(",")+")");
      back.style.setProperty("--card-text", r*.2126+g*.7152+b*.0722 > .179 ? "#000" : "#fff");
    }
    if (img.complete) tint();
    else img.addEventListener("load",tint,{once:true});
  }

  // All three frames change on the same beat. Keep the current photo if the next is still loading.
  const timers = new Map();
  function advance(group) {
    if (document.hidden || motion.matches) return;
    for (const frame of group.querySelectorAll(".slide")) {
      const current = frame.querySelector(".showing");
      const next = current.nextElementSibling || frame.firstElementChild;
      if (!next.naturalWidth) continue;
      frame.querySelector(".previous")?.classList.remove("previous");
      current.classList.replace("showing","previous");
      current.setAttribute("aria-hidden","true");
      next.classList.add("showing");
      next.removeAttribute("aria-hidden");
    }
  }
  const cycle = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      clearInterval(timers.get(target));
      timers.delete(target);
      if (isIntersecting) timers.set(target,setInterval(() => advance(target),3000));
    }
  });
  document.querySelectorAll(".slides,.triptych").forEach(group => cycle.observe(group));

  // Two complete laps keep every glyph on the path, even across the seam.
  const path = document.querySelector("#orbit");
  const label = document.querySelector(".studio-orbit textPath");
  const lap = path.getTotalLength()/2;
  const phrase = label.textContent;
  label.textContent = phrase.repeat(5);
  label.setAttribute("textLength",lap);
  label.setAttribute("lengthAdjust","spacingAndGlyphs");
  label.setAttribute("spacing","exact");
  const loop = document.createElementNS("http://www.w3.org/2000/svg","animate");
  for (const [attr,value] of Object.entries({attributeName:"startOffset",from:0,to:lap,dur:"36s",repeatCount:"indefinite"}))
    loop.setAttribute(attr,value);
  const orbit = label.ownerSVGElement;
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) orbit.unpauseAnimations();
    else orbit.pauseAnimations();
  }).observe(orbit);
  function motionChanged() {
    if (motion.matches) loop.remove();
    else label.append(loop);
  }
  motionChanged();
  motion.addEventListener("change",motionChanged);

  const deck = document.querySelector(".feature-film");
  const stage = deck.querySelector(".film-stage");
  const films = [...stage.querySelectorAll(".film")];
  let current = -1, queued = false;
  const videos = films.map(film => film.querySelector("video"));
  const sound = document.createElement("button");
  sound.className = "moment-sound";
  sound.type = "button";
  stage.append(sound);
  let audible = true;
  function showSound() {
    sound.textContent = audible ? "Mute" : "Sound on";
    sound.hidden = current < 0;
  }
  function start(video) {
    video.muted = !audible;
    video.play().catch(error => {
      if (videos[current] !== video || error.name !== "NotAllowedError" || video.muted) return;
      audible = false;
      video.muted = true;
      showSound();
      video.play().catch(() => {});
    });
  }
  sound.onclick = () => {
    if (current < 0) return;
    audible = !audible;
    start(videos[current]);
    showSound();
  };
  videos.forEach(video => video.addEventListener("volumechange", () => {
    if (videos[current] !== video) return;
    audible = !video.muted;
    showSound();
  }));
  showSound();
  function activate(next) {
    if (next === current) return;
    if (current >= 0) {
      videos[current].pause();
      films[current].inert = true;
    }
    current = next;
    showSound();
    if (next < 0) return;

    const video = videos[next];
    films[next].inert = false;
    if (video.readyState >= 1) video.currentTime = 0;
    start(video);
    const upcoming = videos[next+1];
    if (upcoming && !navigator.connection?.saveData) upcoming.preload = "metadata";
  }
  const steps = document.createElement("div");
  steps.className = "film-steps";
  steps.setAttribute("role","group");
  steps.setAttribute("aria-label","Choose highlight");
  stage.append(steps);
  const buttons = films.map((film,i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.title = film.querySelector("strong").textContent;
    button.setAttribute("aria-label",(i+1) + ". " + button.title);
    button.onclick = () => {
      const target = deck.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(stage).top)
        + (deck.offsetHeight - stage.offsetHeight) * (i+.5) / films.length;
      window.scrollTo({top: target, behavior: "instant"});
    };
    steps.append(button);
    return button;
  });
  let shown = -1;
  let nearby = false;
  let playTimer;
  let requested = -1;
  function drawStack() {
    queued = false;
    if (!nearby || document.hidden) return;
    const bounds = deck.getBoundingClientRect();
    const rect = stage.getBoundingClientRect();
    const progress = (rect.top - bounds.top) / Math.max(1,bounds.height-rect.height);
    const index = Math.min(films.length-1, Math.max(0,Math.floor(progress * films.length)));
    // Settle on a whole card, even when the wheel stops between two highlights.
    if (shown !== index) {
      shown = index;
      films.forEach((film,i) => {
        film.style.setProperty("--depth", Math.min(4, Math.max(0,index-i)));
        film.classList.toggle("past", i < index);
        film.classList.toggle("upcoming", i > index);
        film.classList.toggle("buried", i < index-4 || i > index+1);
        buttons[i].setAttribute("aria-current", String(i === index));
      });
    }
    const next = rect.top < innerHeight*.62 && rect.bottom > innerHeight*.38 ? index : -1;
    if (next !== requested) {
      requested = next;
      clearTimeout(playTimer);
      activate(-1);
      // Don't start a dozen audio tracks while jumping to a distant section.
      if (next >= 0) playTimer = setTimeout(() => {
        if (nearby && !document.hidden) activate(next);
      }, 85);
    }
  }
  function schedule() {
    if (!nearby || queued) return;
    queued = true;
    requestAnimationFrame(drawStack);
  }
  function stopHighlights() { requested = -1; clearTimeout(playTimer); activate(-1); }
  new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    if (nearby) schedule();
    else stopHighlights();
  }, {rootMargin:"250px 0px"}).observe(deck);
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",schedule);
  document.addEventListener("visibilitychange",() => document.hidden ? stopHighlights() : schedule());
})();
