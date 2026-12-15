"use strict";

(() => {
  const card = document.querySelector("#passport-card");
  const stamp = document.querySelector("#issued-stamp");
  if (!card || !stamp) return;
  const flipper = card.querySelector(".pass-flipper");
  const front = card.querySelector(".pass-face-front");
  const back = card.querySelector(".pass-face-back");

  let cleanupTimer = 0;
  let releaseSubmit = null;

  if (flipper) flipper.style.setProperty("transform-style", "preserve-3d");
  for (const face of [front, back]) {
    if (face) face.style.setProperty("backface-visibility", "hidden");
  }
  if (back) {
    back.style.setProperty("transform", "rotateY(180deg)");
    back.inert = true;
  }

  function setFace(issued) {
    if (front) front.inert = issued;
    if (back) back.inert = !issued;
    if (flipper) flipper.style.setProperty("transform", issued ? "rotateY(180deg)" : "rotateY(0deg)");
  }

  function setReducedFade(active) {
    const target = card.classList.contains("is-issued") ? back : front;
    const hidden = target === back ? front : back;
    for (const face of [front, back]) {
      if (!face) continue;
      face.style.setProperty("transition", reducedMotion() ? "opacity 120ms linear" : "");
    }
    if (hidden) {
      hidden.style.setProperty("opacity", "1");
      hidden.dataset.reducedFade = "settled";
    }
    if (!target) return;
    target.dataset.reducedFade = active ? "active" : "settled";
    target.style.setProperty("opacity", active ? "0" : "1");
  }

  function reducedMotion() {
    return typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function finish() {
    card.classList.remove("is-flipping");
    stamp.classList.remove("is-stamping");
    if (reducedMotion() || front?.dataset.reducedFade || back?.dataset.reducedFade) setReducedFade(false);
    if (releaseSubmit) {
      releaseSubmit();
      releaseSubmit = null;
    }
  }

  function animate() {
    clearTimeout(cleanupTimer);
    card.classList.add("is-flipping");
    stamp.classList.add("is-stamping");
    if (reducedMotion()) setReducedFade(true);
    cleanupTimer = setTimeout(finish, reducedMotion() ? 120 : 900);
  }

  function setPointer(event) {
    if (reducedMotion() || event.pointerType === "touch") return;
    const bounds = card.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    card.style.setProperty("--pass-x", x.toFixed(2));
    card.style.setProperty("--pass-y", y.toFixed(2));
  }

  function resetPointer() {
    card.style.setProperty("--pass-x", "0");
    card.style.setProperty("--pass-y", "0");
  }

  window.JiangchengPass = {
    restore(issued) {
      clearTimeout(cleanupTimer);
      finish();
      card.classList.toggle("is-issued", issued);
      setFace(issued);
    },
    showIssued() {
      card.classList.add("is-issued");
      setFace(true);
      animate();
    },
    showForm() {
      card.classList.remove("is-issued");
      setFace(false);
      animate();
    },
    lockSubmit(release) {
      releaseSubmit = release || null;
    },
    isAnimating() {
      return card.classList.contains("is-flipping");
    }
  };

  card.addEventListener("pointermove", setPointer);
  card.addEventListener("pointerleave", resetPointer);
})();
