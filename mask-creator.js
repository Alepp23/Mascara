(() => {
  const panel = document.querySelector(".mask-creator");
  const studio = panel.closest(".mask-studio");
  const paper = panel.querySelector("canvas");
  const context = paper.getContext("2d");
  const texture = document.createElement("canvas");
  const paint = document.createElement("canvas");
  const regions = document.createElement("canvas");
  const strokeLayer = document.createElement("canvas");
  const strokeBase = document.createElement("canvas");
  for (const canvas of [texture, paint, regions, strokeLayer, strokeBase]) canvas.width = canvas.height = 512;
  const ctx = texture.getContext("2d");
  const paintContext = paint.getContext("2d", { willReadFrequently: true });
  const regionContext = regions.getContext("2d", { willReadFrequently: true });
  const strokeContext = strokeLayer.getContext("2d");
  const baseContext = strokeBase.getContext("2d");
  const outline = new Path2D("M 256 20 C 138 14 72 100 72 220 C 76 357 141 459 256 483 C 371 459 436 357 440 220 C 440 100 374 14 256 20 Z");
  const undo = [];
  const redo = [];
  const hint = panel.querySelector(".creator-hint");
  let tool = "pen";
  let stroke;
  let pending;
  let eye;
  let mouth;
  let exportRenderer;
  const exportSurface = document.createElement("canvas");
  const exportStatus = panel.querySelector(".export-status");
  const saveButton = panel.querySelector('[data-action="save-jpg"]');
  const shareDialog = document.querySelector("#share-mask-dialog");
  const shareSave = document.querySelector("#share-save-jpg");
  const shareForm = document.querySelector("#guest-share-form");
  const publishButton = document.querySelector("#publish-mask");
  const shareStatus = document.querySelector("#share-export-status");
  const publishedLink = document.querySelector("#view-published-mask");
  const sharePreview = document.querySelector("#guest-mask-preview");
  let shareImage;
  let sharePreviewURL;
  let shareGeneration = 0;
  let publishing = false;

  function maskName() {
    return panel.querySelector("#created-mask-name").value.trim() || "Untitled mask";
  }

  async function makeJPG() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      refresh();
      const output = document.createElement("canvas");
      output.width = output.height = 1024;
      const image = output.getContext("2d");
      image.fillStyle = "#101115";
      image.fillRect(0, 0, 1024, 1024);
      // Render the design separately, so camera frames never enter an export.
      let rendered3D = false;
      try {
        exportRenderer ??= createStudioRenderer(exportSurface, { width: 1024, height: 1024 });
        if (exportRenderer) {
          exportRenderer.updateCustom(texture);
          exportRenderer.preview(0.14, 0.015, 0, 1);
          image.drawImage(exportSurface, 0, 0);
          rendered3D = true;
        }
      } catch (error) {
        console.warn("Saving the flat artwork because the 3D export is unavailable.", error);
      }
      if (!rendered3D) image.drawImage(paper, 0, 0, 1024, 1024);
      const blob = await new Promise(resolve => output.toBlob(resolve, "image/jpeg", 0.95));
      if (!blob) throw new Error("JPEG encoding failed");
      return blob;
  }

  async function saveJPG() {
    if (saveButton.disabled) return;
    saveButton.disabled = shareSave.disabled = true;
    exportStatus.textContent = "Preparing your JPG…";
    shareStatus.textContent = "Preparing your JPG…";
    try {
      const blob = shareDialog.open && shareImage ? shareImage : await makeJPG();
      const url = URL.createObjectURL(blob);
      const download = document.createElement("a");
      const filename = maskName().normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 70) || "my-mask";
      download.href = url;
      download.download = `mascara-${filename.toLowerCase()}.jpg`;
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      exportStatus.textContent = shareStatus.textContent = "JPG ready. Check your downloads.";
    } catch (error) {
      console.warn("Mask export failed", error);
      exportStatus.textContent = shareStatus.textContent = "Couldn't save your JPG. Please try again.";
    } finally {
      saveButton.disabled = shareSave.disabled = false;
    }
  }

  saveButton.addEventListener("click", saveJPG);
  shareSave.addEventListener("click", saveJPG);
  panel.querySelector('[data-action="share-mask"]').addEventListener("click", async () => {
    if (publishing) { shareDialog.showModal(); return; }
    const generation = ++shareGeneration;
    shareImage = undefined;
    publishButton.disabled = true;
    shareForm.hidden = false;
    publishedLink.hidden = true;
    sharePreview.hidden = true;
    document.querySelector("#share-mask-name").value = maskName();
    shareStatus.textContent = "Preparing your mask…";
    shareDialog.showModal();
    try {
      const blob = await makeJPG();
      if (generation !== shareGeneration || !shareDialog.open) return;
      shareImage = blob;
      if (sharePreviewURL) URL.revokeObjectURL(sharePreviewURL);
      sharePreviewURL = URL.createObjectURL(blob);
      sharePreview.src = sharePreviewURL;
      sharePreview.hidden = false;
      publishButton.disabled = false;
      shareStatus.textContent = "Ready to share. No login needed.";
    } catch { shareStatus.textContent = "Couldn't prepare your mask. Close this window and try again."; }
  });
  shareDialog.addEventListener("close", () => { if (!publishing) shareGeneration++; });
  publishedLink.addEventListener("click", () => shareDialog.close());
  shareForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!shareImage || publishing) return;
    publishing = true;
    publishButton.disabled = true;
    publishButton.textContent = "Publishing…";
    shareStatus.textContent = "Sharing your mask with the community…";
    const values = new FormData(shareForm);
    try {
      const { publishMask } = await import("./archive-data.mjs?v=guest-1");
      const mask = await publishMask({ image: shareImage, name: values.get("name"), author: values.get("author"), description: values.get("description"), website: values.get("website") });
      shareStatus.textContent = "Your mask is live in the Archives.";
      shareForm.hidden = true;
      publishedLink.hidden = false;
      document.dispatchEvent(new CustomEvent("mask-published", { detail: mask }));
    } catch (error) {
      shareStatus.textContent = error.name === "TimeoutError" ? "The upload took too long. Refresh Archives before trying again." : error.message || "Couldn't publish your mask. Please try again.";
    } finally {
      publishing = false;
      publishButton.disabled = false;
      publishButton.textContent = "Publish mask";
    }
  });

  function value(name) { return panel.querySelector('[name="' + name + '"]').value; }
  function number(name) { return Number(value(name)); }

  function updateHistory() {
    panel.querySelector('[data-action="undo"]').disabled = !undo.length || Boolean(stroke);
    panel.querySelector('[data-action="redo"]').disabled = !redo.length || Boolean(stroke);
    panel.querySelector('[data-action="clear"]').disabled = !undo.length || Boolean(stroke);
  }

  function remember() {
    undo.push(paintContext.getImageData(0, 0, 512, 512));
    if (undo.length > 24) undo.shift();
    redo.length = 0;
    updateHistory();
  }

  function makeEye() {
    const shape = new Path2D();
    switch (value("eyes")) {
      case "angular":
        shape.moveTo(-40, -8); shape.lineTo(8, -18); shape.lineTo(42, 5); shape.lineTo(-4, 17); shape.closePath();
        break;
      case "round":
        shape.ellipse(0, 0, 37, 19, -0.06, 0, Math.PI * 2);
        break;
      case "cat":
        shape.moveTo(-43, -19); shape.quadraticCurveTo(-3, -8, 40, 0);
        shape.quadraticCurveTo(5, 26, -27, 9); shape.closePath();
        break;
      case "diamond":
        shape.moveTo(-42, 0); shape.lineTo(0, -22); shape.lineTo(42, 0); shape.lineTo(0, 22); shape.closePath();
        break;
      default:
        shape.moveTo(-39, -1); shape.bezierCurveTo(-21, -22, 21, -20, 39, 0);
        shape.bezierCurveTo(22, 22, -24, 20, -39, 5); shape.closePath();
    }
    const transform = new DOMMatrix()
      .translate(169 - number("eye-spacing"), 205)
      .rotate(number("eye-tilt"))
      .scale(number("eye-width") / 100, number("eye-height") / 100);
    const result = new Path2D();
    result.addPath(shape, transform);
    result.addPath(shape, new DOMMatrix([-1, 0, 0, 1, 512, 0]).multiply(transform));
    return result;
  }

  function makeMouth() {
    const shape = new Path2D();
    if (value("mouth-shape") === "angular") {
      shape.moveTo(-68, -25); shape.lineTo(68, -25); shape.lineTo(58, 29);
      shape.quadraticCurveTo(0, 52, -58, 29); shape.closePath();
    } else {
      shape.ellipse(0, 0, value("mouth-shape") === "round" ? 45 : 71, 38, 0, 0, Math.PI * 2);
    }
    const result = new Path2D();
    result.addPath(shape, new DOMMatrix().translate(256, 365).scale(number("mouth-width") / 100, number("mouth-height") / 100));
    return result;
  }

  function drawEmblem(target) {
    target.save();
    target.translate(256 + number("emblem-x"), number("emblem-y"));
    target.rotate(number("emblem-angle") * Math.PI / 180);
    target.scale(number("emblem-size") / 100, number("emblem-size") / 100);
    target.fillStyle = value("symbol");
    const symbol = new Path2D();
    switch (value("emblem")) {
      case "star":
        for (let i = 0; i < 10; i++) {
          const angle = i * Math.PI / 5 - Math.PI / 2;
          const radius = i % 2 ? 19 : 44;
          symbol.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        }
        symbol.closePath();
        break;
      case "bolt":
        symbol.addPath(new Path2D("M 5 -48 L -32 9 L -7 8 L -15 53 L 35 -13 L 7 -11 L 24 -48 Z"));
        break;
      case "cross":
        symbol.rect(-12, -44, 24, 88); symbol.rect(-36, -21, 72, 22);
        break;
      case "flame":
        symbol.addPath(new Path2D("M 0 45 C -55 31 -37 -5 -13 -21 Q -5 -32 -10 -52 C 35 -28 13 -5 31 -20 C 65 27 30 48 0 45 Z"));
        break;
      case "diamond":
        symbol.addPath(new Path2D("M 0 -45 L 34 0 L 0 45 L -34 0 Z"));
        break;
      case "crown":
        symbol.addPath(new Path2D("M -45 -26 L -20 -9 L 0 -39 L 20 -9 L 45 -26 L 33 30 L -33 30 Z"));
        break;
      case "heart":
        symbol.addPath(new Path2D("M 0 37 C -90 -12 -26 -66 0 -29 C 26 -66 90 -12 0 37 Z"));
        break;
    }
    target.fill(symbol);
    target.restore();
  }

  function cutOpenings(target) {
    target.save();
    target.globalCompositeOperation = "destination-out";
    target.fillStyle = "#000";
    target.fill(eye);
    if (value("coverage") === "mouth") target.fill(mouth);
    if (value("coverage") === "half") target.fillRect(0, number("cutoff"), 512, 512);
    if (value("coverage") === "domino") {
      target.fillRect(0, 0, 512, 162);
      target.fillRect(0, 263, 512, 249);
    }
    target.restore();
  }

  function drawDetails(target) {
    target.lineJoin = "round";
    target.lineWidth = number("eye-trim");
    target.strokeStyle = value("trim");
    if (target.lineWidth > 0 && number("eye-trim") > 0) {
      target.stroke(eye);
      if (value("coverage") === "mouth") target.stroke(mouth);
    }
    drawEmblem(target);
  }

  // One half of the pattern, mirrored around the centre seam.
  const patterns = {
    wings: new Path2D("M68 84 Q140 153 207 151 L232 188 Q159 178 68 116Z M50 135 Q84 166 128 179 L109 197 Q76 179 50 167Z M48 195 Q98 228 152 243 Q138 291 177 325 Q113 299 109 251Z M100 282 Q119 314 164 337 L196 428 Q142 391 100 282"),
    rays: new Path2D("M40 14 L115 14 L201 156Z M137 5 L190 5 L222 157Z M50 96 L154 162 L64 140Z M51 244 L185 237 L79 276Z M92 305 L195 247 L136 371Z M153 396 L218 269 L199 462Z"),
    strike: new Path2D("M111 8 L224 143 L184 139 L218 168 L119 141 L158 138 L59 30Z M62 182 L165 249 L131 252 L219 393 L74 235 L103 233Z")
  };
  function drawPattern(target) {
    const pattern = patterns[value("pattern")];
    if (!pattern) return;
    target.save();
    target.fillStyle = value("trim");
    target.strokeStyle = "#191119";
    target.lineWidth = 6;
    target.lineJoin = "round";
    for (let side = 0; side < 2; side++) {
      target.stroke(pattern);
      target.fill(pattern);
      target.translate(512,0);
      target.scale(-1,1);
    }
    target.restore();
  }

  function fabric() {
    const material = value("material");
    const strength = number("finish") / 100;
    if (material === "matte") return;
    ctx.save();
    const shine = ctx.createLinearGradient(80, 0, 410, 512);
    shine.addColorStop(0, "#00000065");
    shine.addColorStop(0.38, value("surface"));
    shine.addColorStop(0.54, "#00000020");
    shine.addColorStop(0.75, value("surface"));
    shine.addColorStop(1, "#00000090");
    const intensity = { metallic: 1.15, satin: 0.52, leather: 0.25, mesh: 0.22, carbon: 0.38 };
    ctx.globalAlpha = Math.min(1, strength * intensity[material]);
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = strength * 0.5;
    ctx.fillStyle = value("surface");
    const spacing = number("texture-scale");
    for (let y = 0; y < 512; y += spacing) {
      if (material === "satin" || material === "metallic") {
        ctx.fillRect(0, y, 512, 0.5);
        continue;
      }
      for (let x = 0; x < 512; x += spacing) {
        if (material === "carbon") ctx.fillRect(x + (y % (spacing * 2) ? spacing / 2 : 0), y, spacing * 0.64, spacing * 0.38);
        else ctx.fillRect(x + (material === "leather" ? y % 3 : 0), y, material === "mesh" ? 2 : 1, 2);
      }
    }
    ctx.restore();
  }

  function refresh() {
    pending = undefined;
    for (const name of ["mouth-shape", "mouth-width", "mouth-height"]) {
      panel.querySelector('[name="' + name + '"]').closest("label").hidden = value("coverage") !== "mouth";
    }
    panel.querySelector('[name="cutoff"]').closest("label").hidden = value("coverage") !== "half";
    eye = makeEye();
    mouth = makeMouth();
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = value("base");
    ctx.fillRect(0, 0, 512, 512);
    drawPattern(ctx);
    fabric();
    drawDetails(ctx);
    ctx.drawImage(paint, 0, 0);
    cutOpenings(ctx);

    // The fill map omits fabric grain and lighting so a bucket reaches the whole section.
    regionContext.clearRect(0, 0, 512, 512);
    regionContext.fillStyle = value("base");
    regionContext.fillRect(0, 0, 512, 512);
    drawPattern(regionContext);
    drawDetails(regionContext);
    regionContext.drawImage(paint, 0, 0);
    cutOpenings(regionContext);
    regionContext.save();
    regionContext.globalCompositeOperation = "destination-in";
    regionContext.fill(outline);
    regionContext.restore();

    context.clearRect(0, 0, 512, 512);
    context.save();
    context.clip(outline);
    context.drawImage(texture, 0, 0);
    context.restore();
    context.strokeStyle = "#b8becb";
    context.lineWidth = 1.5;
    context.stroke(outline);
    studio.dispatchEvent(new CustomEvent("mask-design-change", { detail: { canvas: texture } }));
    updateHistory();
  }

  function schedule() { pending ??= requestAnimationFrame(refresh); }

  function fillArea(at) {
    if (pending !== undefined) cancelAnimationFrame(pending);
    refresh();
    const x = Math.max(0, Math.min(511, Math.floor(at.x)));
    const y = Math.max(0, Math.min(511, Math.floor(at.y)));
    const image = regionContext.getImageData(0, 0, 512, 512);
    const pixels = image.data;
    const seed = y * 512 + x;
    if (pixels[seed * 4 + 3] < 128) return;
    const target = pixels.slice(seed * 4, seed * 4 + 3);
    const color = value("brush").match(/[a-f\d]{2}/gi).map(hex => parseInt(hex, 16));
    const alpha = number("opacity") / 100;
    const tolerance = number("tolerance");
    const queue = new Uint32Array(512 * 512);
    const visited = new Uint8Array(512 * 512);
    const artwork = paintContext.getImageData(0, 0, 512, 512);
    const output = artwork.data;
    let head = 0;
    let tail = 1;
    queue[0] = seed;
    visited[seed] = 1;
    remember();

    while (head < tail) {
      const index = queue[head++];
      const offset = index * 4;
      if (pixels[offset + 3] < 128 ||
        Math.max(Math.abs(pixels[offset] - target[0]), Math.abs(pixels[offset + 1] - target[1]), Math.abs(pixels[offset + 2] - target[2])) > tolerance) continue;
      const oldAlpha = output[offset + 3] / 255;
      const combined = alpha + oldAlpha * (1 - alpha);
      for (let channel = 0; channel < 3; channel++) {
        output[offset + channel] = (color[channel] * alpha + output[offset + channel] * oldAlpha * (1 - alpha)) / combined;
      }
      output[offset + 3] = combined * 255;
      const neighbors = [];
      if (index % 512 > 0) neighbors.push(index - 1);
      if (index % 512 < 511) neighbors.push(index + 1);
      if (index >= 512) neighbors.push(index - 512);
      if (index < 512 * 511) neighbors.push(index + 512);
      for (const neighbor of neighbors) {
        if (visited[neighbor]) continue;
        visited[neighbor] = 1;
        queue[tail++] = neighbor;
      }
    }
    paintContext.putImageData(artwork, 0, 0);
    hint.textContent = "Area filled. Undo brings back the previous color.";
    schedule();
  }

  function dab(at, settings) {
    strokeContext.save();
    strokeContext.fillStyle = settings.color;
    if (settings.tool === "airbrush") {
      const radius = settings.size / 2;
      const fade = strokeContext.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
      fade.addColorStop(0, settings.color + "45");
      fade.addColorStop(1, settings.color + "00");
      strokeContext.fillStyle = fade;
    }
    strokeContext.beginPath();
    if (settings.tool === "marker") {
      strokeContext.translate(at.x, at.y);
      strokeContext.rotate(-Math.PI / 6);
      strokeContext.rect(-settings.size / 2, -settings.size / 5, settings.size, settings.size / 2.5);
    } else {
      strokeContext.arc(at.x, at.y, settings.size / 2, 0, Math.PI * 2);
    }
    strokeContext.fill();
    strokeContext.restore();
  }

  function compositeStroke() {
    paintContext.clearRect(0, 0, 512, 512);
    paintContext.drawImage(strokeBase, 0, 0);
    paintContext.save();
    paintContext.globalAlpha = stroke.opacity;
    paintContext.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
    paintContext.drawImage(strokeLayer, 0, 0);
    paintContext.restore();
    schedule();
  }

  function drawTo(at) {
    const distance = Math.hypot(at.x - stroke.last.x, at.y - stroke.last.y);
    const spacing = stroke.tool === "marker" ? 0.65 : Math.max(0.7, stroke.size / 9);
    const steps = Math.max(1, Math.ceil(distance / spacing));
    for (let step = 1; step <= steps; step++) {
      const progress = step / steps;
      dab({ x: stroke.last.x + (at.x - stroke.last.x) * progress, y: stroke.last.y + (at.y - stroke.last.y) * progress }, stroke);
    }
    stroke.last = at;
  }

  function point(event) {
    const bounds = paper.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * 512 / bounds.width, y: (event.clientY - bounds.top) * 512 / bounds.height };
  }

  function finishStroke(event) {
    if (!stroke || event.pointerId !== stroke.pointer) return;
    stroke = undefined;
    if (paper.hasPointerCapture(event.pointerId)) paper.releasePointerCapture(event.pointerId);
    updateHistory();
  }

  paper.addEventListener("pointerdown", event => {
    if (event.button !== 0 || stroke) return;
    const at = point(event);
    if (!context.isPointInPath(outline, at.x, at.y)) return;
    if (tool === "fill") { fillArea(at); return; }
    remember();
    baseContext.clearRect(0, 0, 512, 512);
    baseContext.drawImage(paint, 0, 0);
    strokeContext.clearRect(0, 0, 512, 512);
    paper.setPointerCapture(event.pointerId);
    stroke = { tool, color: value("brush"), size: number("size"), opacity: number("opacity") / 100, last: at, pointer: event.pointerId };
    dab(at, stroke);
    updateHistory();
    compositeStroke();
  });
  paper.addEventListener("pointermove", event => {
    if (!stroke || event.pointerId !== stroke.pointer) return;
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) drawTo(point(sample));
    compositeStroke();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) paper.addEventListener(event, finishStroke);

  panel.querySelectorAll("[data-tool]").forEach(button => button.addEventListener("click", () => {
    tool = button.dataset.tool;
    panel.querySelectorAll("[data-tool]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    paper.dataset.tool = tool;
    panel.querySelector('[name="tolerance"]').closest("label").hidden = tool !== "fill";
    panel.querySelector('[name="size"]').closest("label").hidden = tool === "fill";
    hint.textContent = tool === "fill" ? "Click inside a closed outline to fill that area with the paint color." :
      tool === "eraser" ? "Erase painted areas to reveal the mask underneath." : "Draw an outline, then choose Fill to color the enclosed area.";
  }));
  panel.querySelectorAll("[data-color]").forEach(button => button.addEventListener("click", () => {
    panel.querySelector('[name="brush"]').value = button.dataset.color;
    panel.querySelectorAll("[data-color]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  }));
  panel.addEventListener("input", event => {
    const control = event.target;
    if (control.id === "created-mask-name") return;
    if (control.type === "range") control.previousElementSibling.querySelector("output").textContent = control.value + control.dataset.unit;
    if (control.name === "brush") {
      panel.querySelectorAll("[data-color]").forEach(item => item.setAttribute("aria-pressed", String(item.dataset.color === control.value)));
    }
    schedule();
  });
  panel.querySelector('[data-action="undo"]').addEventListener("click", () => {
    if (!undo.length || stroke) return;
    redo.push(paintContext.getImageData(0, 0, 512, 512));
    paintContext.putImageData(undo.pop(), 0, 0);
    schedule();
  });
  panel.querySelector('[data-action="redo"]').addEventListener("click", () => {
    if (!redo.length || stroke) return;
    undo.push(paintContext.getImageData(0, 0, 512, 512));
    paintContext.putImageData(redo.pop(), 0, 0);
    schedule();
  });
  panel.querySelector('[data-action="clear"]').addEventListener("click", () => {
    remember();
    paintContext.clearRect(0, 0, 512, 512);
    schedule();
  });
  panel.querySelector('[name="tolerance"]').closest("label").hidden = true;
  refresh();
})();

/* One visible tool group keeps the canvas, export controls and preview in place. */
(() => {
  const panel = document.querySelector("#create-panel");
  const tabs = [...panel.querySelectorAll(".design-tabs button")];
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      tab.parentElement.style.setProperty("--index",index);
      for (const item of tabs) {
        const selected = item === tab;
        item.tabIndex = selected ? 0 : -1;
        item.setAttribute("aria-selected", String(selected));
        document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
      }
    });
    tab.addEventListener("keydown", event => {
      const next = { ArrowLeft:(index+tabs.length-1)%tabs.length, ArrowRight:(index+1)%tabs.length,
        Home:0, End:tabs.length-1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    });
  });

  const face = "M4 10C4 -1 20 -1 20 10L19 17Q12 27 5 17Z";
  const holes = "M6 9l5 1v2H7ZM18 9l-5 1v2h4Z";
  const icons = {
    full:face+holes, mouth:face+holes+"M9 18Q12 12 15 18Z",
    half:"M4 10C4 -1 20 -1 20 10L19 16L12 14L5 16Z"+holes,
    domino:"M1 7L12 9L23 7L21 14L16 16L12 13L8 16L3 14Z"+holes,
    classic:"M1 12Q12 1 23 12Q12 23 1 12Z", angular:"M1 6L20 11L23 17L5 15Z",
    round:"M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0",
    cat:"M1 16Q5 6 23 5Q18 19 1 16Z", diamond:"M1 12L12 2L23 12L12 22Z",
    star:"M12 1L15 9H23L16 14L19 23L12 17L5 23L8 14L1 9H9Z",
    bolt:"M13 1L3 14H11L9 23L21 9H13L16 1Z", cross:"M9 2H15V9H22V15H15V22H9V15H2V9H9Z",
    flame:"M12 1Q15 5 14 11L19 7C26 28 -2 26 5 9L8 13Z",
    crown:"M2 5L8 11L12 3L16 11L22 5L20 19H4Z", heart:"M12 7C6 -3 -7 8 12 22C31 8 18 -3 12 7Z",
    none:"M3 11H21V13H3Z"
  };
  // Keep the original selects as the data source for drawing and JPG export.
  for (const select of panel.querySelectorAll("select:is([name=coverage],[name=eyes],[name=emblem])")) {
    const row = document.createElement("div");
    row.className = "shape-row " + select.name;
    row.setAttribute("role","group");
    row.setAttribute("aria-label", select.parentNode.firstChild.textContent.trim());
    const buttons = [...select.options].map(option => {
      const item = document.createElement("button");
      item.type = "button";
      item.title = option.textContent;
      item.setAttribute("aria-label", item.title);
      item.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+icons[option.value]+'"/></svg>';
      if (select.name !== "emblem") item.append(option.value === "mouth" ? "Open mouth" : option.textContent);
      item.setAttribute("aria-pressed", String(option.selected));
      item.onclick = () => {
        select.value = option.value;
        select.dispatchEvent(new Event("input", {bubbles:true}));
        buttons.forEach(b => b.setAttribute("aria-pressed", String(item === b)));
      };
      row.append(item);
      return item;
    });
    const label = select.closest("label");
    label.hidden = true;
    label.after(row);
  }
  for (const input of panel.querySelectorAll(".editor-section-body [type=color]")) {
    const label = input.closest("label");
    const row = document.createElement("div");
    row.className = "color-line";
    label.before(row);
    row.append(label);
    const palette = ["#ed1829", "#ff9d00", "#f1d70c", "#52da9f", "#4778ff", "#8d52f4", "#f4e8ca", "#141316", "#fc518f"];
    const colors = [...new Set([input.value, ...palette])].slice(0, 9);
    const chips = colors.map(color => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.style.background = color;
      chip.setAttribute("aria-label", label.textContent.trim() + " " + color);
      chip.title = color;
      chip.onclick = () => {
        input.value = color;
        input.dispatchEvent(new Event("input",{bubbles:true}));
      };
      row.append(chip);
      return chip;
    });
    const update = () => chips.forEach((chip,i) => chip.setAttribute("aria-pressed", String(input.value === colors[i])));
    input.addEventListener("input", update);
    update();
  }
})();
