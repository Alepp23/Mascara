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
  const slides = document.querySelector(".slides");
  let timer;
  new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (entry.isIntersecting) timer = setInterval(() => {
      if (!document.hidden) slides.classList.toggle("alternate");
    }, 3000);
  }).observe(slides);

  for (const button of document.querySelectorAll("[data-video]")) {
    button.onclick = () => {
      const player = document.createElement("iframe");
      player.title = button.getAttribute("aria-label");
      player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      player.allowFullscreen = true;
      player.src = "https://www.youtube-nocookie.com/embed/" + button.dataset.video + "?autoplay=1&playsinline=1";
      button.replaceWith(player);
    };
  }

  // Derive the reverse face from the visible crop, including new portraits.
  const sample = document.createElement("canvas");
  sample.width = sample.height = 16;
  const ctx = sample.getContext("2d", {willReadFrequently:true});
  for (const img of document.querySelectorAll(".mask-front img")) {
    function tint() {
      if (!img.naturalWidth) return;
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

  const orbit = document.querySelector("#orbit");
  const label = document.querySelector(".studio-orbit textPath");
  const circumference = orbit.getTotalLength();
  label.setAttribute("textLength", circumference * 2);
  const loop = document.createElementNS("http://www.w3.org/2000/svg","animate");
  for (const [attr,value] of Object.entries({attributeName:"startOffset",from:-circumference,to:0,dur:"36s",repeatCount:"indefinite"}))
    loop.setAttribute(attr,value);
  function setMotion() {
    if (motion.matches) loop.remove();
    else label.append(loop);
  }
  setMotion();
  motion.addEventListener("change",setMotion);
})();
document.querySelector("#create-tab").addEventListener("click", () => {
  document.querySelector("#try-on").scrollIntoView({block:"start"});
});
document.querySelector("#preset-tab").addEventListener("click", () => {
  document.querySelector(".studio-controls").scrollIntoView({block:"center"});
});
