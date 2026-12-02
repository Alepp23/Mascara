(() => {
  const panel = document.querySelector(".mask-creator");
  const studio = panel.closest(".mask-studio");
  const paper = panel.querySelector("canvas");
  const context = paper.getContext("2d");
  const texture = document.createElement("canvas");
  texture.width = texture.height = 512;
  const ctx = texture.getContext("2d");
  const strokes = [];
  let stroke;
  let pending;
  const outline = new Path2D("M 256 20 C 138 14 72 100 72 220 C 76 357 141 459 256 483 C 371 459 436 357 440 220 C 440 100 374 14 256 20 Z");

  function value(name) { return panel.querySelector(`[name="${name}"]`).value; }

  function refresh() {
    pending = undefined;
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = value("base");
    ctx.fillRect(0, 0, 512, 512);
    ctx.save();
    const material = value("material");
    const shine = ctx.createLinearGradient(80, 0, 410, 512);
    shine.addColorStop(0, "#00000065");
    shine.addColorStop(0.38, value("surface"));
    shine.addColorStop(0.54, "#00000020");
    shine.addColorStop(0.75, value("surface"));
    shine.addColorStop(1, "#00000090");
    ctx.globalAlpha = material === "metallic" ? 0.68 : material === "satin" ? 0.28 : 0.12;
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.27;
    ctx.fillStyle = value("surface");
    if (material === "mesh") {
      for (let y = 0; y < 512; y += 6) for (let x = 0; x < 512; x += 6) ctx.fillRect(x, y, 2, 2);
    } else if (material === "leather") {
      for (let y = 0; y < 512; y += 5) for (let x = 0; x < 512; x += 7) ctx.fillRect(x + (y % 3), y, 1, 2);
    } else {
      for (let y = 0; y < 512; y += 3) ctx.fillRect(0, y, 512, 0.5);
    }
    ctx.restore();

    const eyeShape = value("eyes");
    const eye = new Path2D();
    if (eyeShape === "angular") {
      eye.moveTo(126, 197); eye.lineTo(177, 187); eye.lineTo(210, 210); eye.lineTo(164, 220); eye.closePath();
    } else if (eyeShape === "round") {
      eye.ellipse(169, 205, 37, 19, -0.06, 0, Math.PI * 2);
    } else {
      eye.moveTo(130, 204); eye.bezierCurveTo(148, 183, 190, 185, 208, 205);
      eye.bezierCurveTo(191, 227, 145, 225, 130, 210); eye.closePath();
    }
    const mouth = new Path2D();
    mouth.ellipse(256, 365, 71, 38, 0, 0, Math.PI * 2);

    ctx.lineJoin = "round";
    ctx.lineWidth = 16;
    ctx.strokeStyle = value("trim");
    ctx.stroke(eye);
    ctx.save(); ctx.translate(512, 0); ctx.scale(-1, 1); ctx.stroke(eye); ctx.restore();
    if (value("coverage") === "mouth") ctx.stroke(mouth);

    ctx.save();
    ctx.translate(256, 113);
    ctx.fillStyle = value("symbol");
    const emblem = value("emblem");
    ctx.beginPath();
    if (emblem === "star") {
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 - Math.PI / 2;
        const radius = i % 2 ? 19 : 44;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.closePath(); ctx.fill();
    } else if (emblem === "bolt") {
      ctx.fill(new Path2D("M 5 -48 L -32 9 L -7 8 L -15 53 L 35 -13 L 7 -11 L 24 -48 Z"));
    } else if (emblem === "cross") {
      ctx.fillRect(-12, -44, 24, 88); ctx.fillRect(-36, -21, 72, 22);
    }
    ctx.restore();

    ctx.lineCap = ctx.lineJoin = "round";
    for (const line of strokes) {
      ctx.strokeStyle = line.color;
      ctx.fillStyle = line.color;
      ctx.lineWidth = line.size;
      const [first, ...rest] = line.points;
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (const point of rest) ctx.lineTo(point.x, point.y);
      if (!rest.length) {
        ctx.arc(first.x, first.y, line.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.stroke();
    }

    // Cutouts are applied last so paint never obscures the wearer's eyes or mouth.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.fill(eye);
    ctx.save(); ctx.translate(512, 0); ctx.scale(-1, 1); ctx.fill(eye); ctx.restore();
    if (value("coverage") === "mouth") ctx.fill(mouth);
    if (value("coverage") === "half") ctx.fillRect(0, 290, 512, 222);
    ctx.globalCompositeOperation = "source-over";

    context.clearRect(0, 0, 512, 512);
    context.save();
    context.clip(outline);
    context.drawImage(texture, 0, 0);
    context.restore();
    context.strokeStyle = "#ffffff55";
    context.lineWidth = 2;
    context.stroke(outline);
    studio.dispatchEvent(new CustomEvent("mask-design-change", { detail: { canvas: texture } }));
    panel.querySelector('[data-action="undo"]').disabled = strokes.length === 0;
    panel.querySelector('[data-action="clear"]').disabled = strokes.length === 0;
  }

  function schedule() { pending ??= requestAnimationFrame(refresh); }
  function point(event) {
    const bounds = paper.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * 512 / bounds.width, y: (event.clientY - bounds.top) * 512 / bounds.height };
  }
  paper.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || stroke) return;
    paper.setPointerCapture(event.pointerId);
    stroke = { color: value("brush"), size: Number(value("size")), points: [point(event)], pointer: event.pointerId };
    strokes.push(stroke);
    schedule();
  });
  paper.addEventListener("pointermove", (event) => {
    if (!stroke || event.pointerId !== stroke.pointer) return;
    stroke.points.push(point(event));
    schedule();
  });
  paper.addEventListener("lostpointercapture", () => { stroke = undefined; });
  paper.addEventListener("pointerup", () => { stroke = undefined; });
  paper.addEventListener("pointercancel", () => { stroke = undefined; });
  panel.addEventListener("input", schedule);
  panel.querySelector('[data-action="undo"]').addEventListener("click", () => { strokes.pop(); schedule(); });
  panel.querySelector('[data-action="clear"]').addEventListener("click", () => { strokes.length = 0; schedule(); });
  refresh();
})();
