"use strict";

(() => {
  function formatTime(seconds) {
    const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    const minutes = Math.floor(total / 60);
    const remainder = String(total % 60).padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function create(video, ui, options = {}) {
    if (!video || !ui) throw new Error("播放器缺少必要元素");
    const requireFullscreen = options.requireFullscreen !== false;
    let pendingSeek = null;
    let frameId = 0;
    let enhanced = false;
    let recovery = null;
    let activeObjectUrl = "";
    let disposed = false;

    function revokeObjectUrl(url) {
      if (!url) return;
      window.URL.revokeObjectURL(url);
      if (activeObjectUrl === url) activeObjectUrl = "";
    }

    function canRecoverWithBlob(source) {
      if (typeof window.fetch !== "function" || !window.URL?.createObjectURL) return false;
      if (!["http:", "https:"].includes(window.location.protocol)) return false;
      try {
        return new URL(source, window.location.href).origin === window.location.origin;
      } catch {
        return false;
      }
    }

    function cancelFrames() {
      if (frameId && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameId);
      }
      frameId = 0;
    }

    function updateProgress() {
      const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const time = formatTime(video.ended ? Math.round(current) : current);
      ui.current.textContent = time;
      ui.seek.value = String(current);
      ui.seek.setAttribute("aria-valuetext", time);
    }

    function updateDuration() {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      ui.duration.textContent = duration ? formatTime(Math.round(duration)) : "–:––";
      ui.seek.max = String(duration);
      updateProgress();
    }

    function setStatus(message, state) {
      if (window.JiangchengStatus) {
        window.JiangchengStatus.set(ui.status, { state, message });
      } else {
        ui.status.textContent = message;
        ui.status.dataset.state = state;
      }
      ui.root.dataset.playerState = state;
    }

    function restoreNative(message) {
      cancelFrames();
      enhanced = false;
      video.controls = true;
      ui.controls.hidden = true;
      if (message) setStatus(message, "fallback");
    }

    function scheduleFrame() {
      if (frameId || typeof video.requestVideoFrameCallback !== "function" || video.paused || video.ended) return;
      frameId = video.requestVideoFrameCallback(() => {
        frameId = 0;
        updateProgress();
        scheduleFrame();
      });
    }

    function togglePlay() {
      if (video.paused || video.ended) {
        setStatus("正在加载影像", "loading");
        const result = video.play();
        if (result && typeof result.catch === "function") {
          result.catch(error => {
            if (error.name !== "AbortError" && !video.error) setStatus("浏览器阻止了播放，请再次点击播放。", "error");
          });
        }
      } else {
        video.pause();
      }
    }

    function seek() {
      const target = Number(ui.seek.value);
      if (recovery) {
        recovery.target = target;
        pendingSeek = null;
        return;
      }
      pendingSeek = target;
      video.currentTime = target;
    }

    function failRecovery(message) {
      const current = recovery;
      recovery = null;
      if (current) {
        current.controller.abort();
        revokeObjectUrl(current.objectUrl);
      }
      revokeObjectUrl(activeObjectUrl);
      if (current?.originalSource) video.src = current.originalSource;
      video.load();
      restoreNative(message || "无法恢复定位，已恢复浏览器原生控件。");
    }

    function recoverSeek(target) {
      const originalSource = video.currentSrc || video.src;
      if (!canRecoverWithBlob(originalSource)) {
        ui.seek.disabled = true;
        restoreNative("当前环境无法准确定位，已恢复浏览器原生控件。");
        return;
      }
      if (recovery) {
        recovery.target = target;
        return;
      }
      const controller = new AbortController();
      recovery = { controller, objectUrl: "", originalSource, target };
      ui.seek.disabled = false;
      setStatus("正在下载影像以恢复定位", "loading");
      window.fetch(originalSource, { signal: controller.signal })
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.blob();
        })
        .then(blob => {
          if (disposed || !recovery || recovery.controller !== controller) return;
          recovery.objectUrl = window.URL.createObjectURL(blob);
          video.src = recovery.objectUrl;
          video.load();
          setStatus("正在重新加载影像以恢复定位", "loading");
        })
        .catch(() => {
          if (disposed || !recovery || recovery.controller !== controller) return;
          failRecovery("影像下载失败，已恢复浏览器原生控件。");
        });
    }

    function onLoadedMetadata() {
      updateDuration();
      ui.seek.disabled = false;
      if (video.paused && !recovery?.objectUrl) setStatus("影像已就绪", "ready");
      if (!recovery?.objectUrl) return;
      pendingSeek = recovery.target;
      video.currentTime = recovery.target;
    }

    function verifySeek() {
      if (pendingSeek === null) return;
      const target = pendingSeek;
      pendingSeek = null;
      if (Math.abs(video.currentTime - target) > 0.3) {
        recoverSeek(target);
        return;
      }
      if (recovery) {
        activeObjectUrl = recovery.objectUrl;
        recovery = null;
      }
      if (video.paused) setStatus("影像已就绪", "ready");
      updateProgress();
    }

    function onPlay() {
      ui.play.textContent = "暂停";
      ui.root.dataset.playing = "true";
      setStatus("正在播放", "playing");
      scheduleFrame();
    }

    function onPause() {
      ui.play.textContent = video.ended ? "重播" : "播放";
      ui.root.dataset.playing = "false";
      setStatus(video.ended ? "播放结束" : "已暂停", video.ended ? "ended" : "paused");
      cancelFrames();
      updateProgress();
    }

    function onError() {
      cancelFrames();
      if (recovery || activeObjectUrl) {
        failRecovery("恢复定位失败，已恢复浏览器原生控件。");
        return;
      }
      ui.seek.disabled = true;
      ui.play.textContent = "播放";
      ui.retry.hidden = false;
      ui.root.dataset.playing = "false";
      setStatus("影像加载失败，可以重试或打开本地文件。", "error");
    }

    function retry() {
      ui.retry.hidden = true;
      video.load();
      togglePlay();
    }

    function chooseFilm(link, index, links) {
      if (link.getAttribute("aria-current") === "true") return;
      video.pause();
      cancelFrames();
      recovery?.controller.abort();
      revokeObjectUrl(recovery?.objectUrl);
      revokeObjectUrl(activeObjectUrl);
      recovery = null;
      pendingSeek = null;
      ui.seek.disabled = true;
      ui.retry.hidden = true;
      ui.root.dataset.playing = "false";
      ui.play.textContent = "播放";
      links.forEach(item => item.setAttribute("aria-current", String(item === link)));
      ui.root.querySelectorAll("[data-film-info]").forEach((info, i) => { info.hidden = i !== index; });
      video.poster = link.dataset.poster;
      video.setAttribute("aria-label", link.textContent);
      video.src = link.dataset.webm && !video.canPlayType("video/mp4") ? link.dataset.webm : link.dataset.filmSrc;
      video.load();
      updateDuration();
      setStatus("影像未加载", "idle");
    }

    function fullscreen() {
      if (document.fullscreenElement) return document.exitFullscreen();
      const target = ui.root.requestFullscreen ? ui.root : video;
      if (!target.requestFullscreen && !(video.webkitEnterFullscreen)) {
        restoreNative("当前浏览器无法增强全屏，已恢复浏览器原生控件。");
        return;
      }
      if (target.requestFullscreen) target.requestFullscreen()?.catch(() => setStatus("浏览器未允许全屏。", "error"));
      else video.webkitEnterFullscreen();
    }

    function onVisibility() {
      if (document.hidden && !video.paused) video.pause();
    }

    try {
      if (requireFullscreen && !ui.root.requestFullscreen && !video.webkitEnterFullscreen) {
        throw new Error("缺少全屏入口");
      }
      video.addEventListener("loadedmetadata", onLoadedMetadata);
      video.addEventListener("durationchange", updateDuration);
      video.addEventListener("timeupdate", updateProgress);
      video.addEventListener("seeked", verifySeek);
      video.addEventListener("play", () => { ui.play.textContent = "暂停"; });
      video.addEventListener("playing", onPlay);
      video.addEventListener("pause", onPause);
      video.addEventListener("ended", onPause);
      video.addEventListener("waiting", () => {
        ui.root.dataset.playing = "false";
        setStatus("正在缓冲影像", "loading");
      });
      video.addEventListener("canplay", () => {
        if (video.paused && !video.ended) setStatus("影像已就绪", "ready");
      });
      video.addEventListener("error", onError);
      for (const source of video.querySelectorAll?.("source") || []) {
        source.addEventListener("error", onError);
      }
      const films = ui.root.querySelectorAll?.("[data-film-src]") || [];
      films.forEach((link, index) => link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        chooseFilm(link, index, films);
      }));
      const start = ui.root.querySelector?.("[data-player-start]");
      if (start) {
        start.hidden = false;
        start.addEventListener("click", () => {
          ui.play.focus({ preventScroll: true });
          togglePlay();
        });
      }
      ui.play.addEventListener("click", togglePlay);
      ui.seek.addEventListener("input", seek);
      ui.fullscreen.addEventListener("click", fullscreen);
      ui.retry.addEventListener("click", retry);
      document.addEventListener("visibilitychange", onVisibility);
      ui.play.textContent = "播放";
      ui.controls.hidden = false;
      ui.seek.disabled = true;
      video.controls = false;
      enhanced = true;
      updateDuration();
      setStatus("影像未加载", "idle");
    } catch (error) {
      restoreNative();
      throw error;
    }

    return {
      get enhanced() {
        return enhanced;
      },
      restoreNative,
      dispose() {
        disposed = true;
        cancelFrames();
        if (recovery) recovery.controller.abort();
        revokeObjectUrl(recovery?.objectUrl);
        revokeObjectUrl(activeObjectUrl);
        recovery = null;
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }

  function initialize(root) {
    if (!root) return null;
    const video = root.querySelector("video");
    const ui = {
      root,
      controls: root.querySelector("[data-player-controls]"),
      play: root.querySelector("[data-player-play]"),
      seek: root.querySelector("[data-player-seek]"),
      current: root.querySelector("[data-player-current]"),
      duration: root.querySelector("[data-player-duration]"),
      fullscreen: root.querySelector("[data-player-fullscreen]"),
      status: root.querySelector("[data-player-status]"),
      retry: root.querySelector("[data-player-retry]")
    };
    try {
      return create(video, ui);
    } catch (error) {
      console.warn("播放器增强不可用，已恢复原生控件。", error);
      return null;
    }
  }

  window.JiangchengMediaPlayer = { create, initialize, formatTime };

  if (typeof document.querySelectorAll === "function") {
    for (const root of document.querySelectorAll("[data-media-player]")) initialize(root);
  }
})();
