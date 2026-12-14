(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const bell = document.querySelector(".bell");
  let audio;
  bell.addEventListener("click", async () => {
    audio ??= new AudioContext();
    await audio.resume();
    const start = audio.currentTime + .015;
    for (const offset of [0, .46, .92]) {
      const time = start + offset;
      for (const [hz, volume, duration] of [[745,.14,1.8],[1192,.09,1.4],[1965,.06,.85],[3040,.04,.42],[4715,.03,.11]]) {
        const partial = audio.createOscillator();
        const envelope = audio.createGain();
        partial.frequency.value = hz;
        envelope.gain.setValueAtTime(0, time);
        envelope.gain.linearRampToValueAtTime(volume, time + .003);
        envelope.gain.exponentialRampToValueAtTime(.00001, time + duration);
        partial.connect(envelope).connect(audio.destination);
        partial.start(time);
        partial.stop(time + duration);
      }
    }
    if (!motion.matches) bell.querySelector("img").animate(
      [{rotate:"0deg"},{rotate:"-22deg"},{rotate:"12deg"},{rotate:"0deg"}],
      {duration:460,iterations:3});
  });

  const reveal = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.classList.add("seen");
      reveal.unobserve(target);
    }
  }, {rootMargin:"0px 0px -6%"});
  document.querySelectorAll(".rise").forEach(el => reveal.observe(el));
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

  const cycle = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      clearInterval(target.timer);
      if (isIntersecting) target.timer = setInterval(() => {
        if (!document.hidden) target.classList.toggle("alternate");
      },3000);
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
  let player, api, timeout, pending;
  function loadPlayer() {
    if (!api) api = new Promise(resolve => {
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.append(script);
    });
    return api;
  }
  function stopPlayer() {
    clearTimeout(pending);
    clearTimeout(timeout);
    player?.destroy();
    player = null;
  }
  function activate(next) {
    if (next === current) return;
    const old = films[current];
    old?.querySelector("video")?.pause();
    stopPlayer();
    current = next;
    films.forEach((film,index) => film.inert = index !== next);
    const active = films[next];
    if (!active) return;
    const local = active.querySelector("video");
    if (local) {
      local.muted = true;
      local.play().catch(() => {});
      return;
    }
    const screen = active.querySelector(".screen");
    pending = setTimeout(() => loadPlayer().then(YT => {
      if (current !== next || player) return;
      const mount = document.createElement("div");
      screen.append(mount);
      player = new YT.Player(mount, {
        videoId:screen.dataset.id,
        playerVars:{playsinline:1,rel:0,origin:location.origin},
        events:{
          onReady({target}) {
            if (target !== player) return;
            target.mute();
            target.playVideo();
          },
          onStateChange({target,data}) {
            if (target !== player) return;
            if (data === YT.PlayerState.PLAYING) {
              clearTimeout(timeout);
              target.getIframe().classList.add("playing");
            }
            if (data === YT.PlayerState.ENDED) target.playVideo();
          },
          onError({target}) { if (target === player) stopPlayer(); },
          onAutoplayBlocked({target}) {
            if (target !== player) return;
            clearTimeout(timeout);
            target.getIframe().classList.add("playing");
          }
        }
      });
      timeout = setTimeout(stopPlayer,12000);
    }),180);
  }
  function drawStack() {
    queued = false;
    const bounds = deck.getBoundingClientRect();
    const rect = stage.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1, (parseFloat(getComputedStyle(stage).top)-bounds.top) / Math.max(1,bounds.height-rect.height)));
    const position = Math.max(0, progress * films.length - .55);
    const index = Math.min(films.length-1, Math.floor(position+.25));
    films.forEach((film,i) => {
      const entry = Math.min(1,Math.max(0, (i-position)*1.7));
      const depth = Math.min(5,Math.max(0,position-i-.15));
      film.style.transform = motion.matches ? "none" :
        "translateY("+ (entry*116-depth*2.7) +"%) scale("+(1-depth*.045)+")";
      film.style.opacity = motion.matches ? Number(i===index) : Math.min(1,(1-entry)*3);
      film.classList.toggle("past",i<index);
      film.style.pointerEvents = i===index ? "auto" : "none";
    });
    activate(!document.hidden && rect.top < innerHeight*.8 && rect.bottom > innerHeight*.25 ? index : -1);
  }
  function schedule() {
    if (!queued) requestAnimationFrame(drawStack);
    queued = true;
  }
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",schedule);
  document.addEventListener("visibilitychange",() => document.hidden ? activate(-1) : schedule());
  drawStack();
})();
