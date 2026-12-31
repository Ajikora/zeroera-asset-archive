/**
 * ZeroERA Live2D Cubism 4 Viewer Script
 * Loads PixiJS + Live2D Cubism Core + pixi-live2d-display (cubism4) and renders .moc3 / .model3.json rigs.
 * Works on GitHub Pages (zeroera-asset-archive) and on zeroera.wiki (MediaWiki Common.js).
 */
(function (global) {
  "use strict";

  var DEFAULT_CDN_BASE = "https://cdn.jsdelivr.net/gh/Ajikora/zeroera-asset-archive@main";
  var runtimePromise = null;

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute("data-loaded") === "1") {
          resolve();
        } else {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", function () { reject(new Error("Failed to load " + src)); }, { once: true });
        }
        return;
      }
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = function () {
        s.setAttribute("data-loaded", "1");
        resolve();
      };
      s.onerror = function () {
        reject(new Error("Failed to load " + src));
      };
      document.head.appendChild(s);
    });
  }

  function ensureLive2DRuntime(baseUrl) {
    if (global.PIXI && global.PIXI.live2d && global.Live2DCubismCore) {
      return Promise.resolve();
    }
    if (runtimePromise) return runtimePromise;

    var cleanBase = (baseUrl || DEFAULT_CDN_BASE).replace(/\/+$/, "");
    runtimePromise = Promise.resolve()
      .then(function () {
        return global.PIXI ? null : loadScriptOnce(cleanBase + "/lib/pixi.min.js");
      })
      .then(function () {
        return global.Live2DCubismCore ? null : loadScriptOnce(cleanBase + "/lib/live2dcubismcore.min.js");
      })
      .then(function () {
        return (global.PIXI && global.PIXI.live2d) ? null : loadScriptOnce(cleanBase + "/lib/cubism4.min.js");
      });

    return runtimePromise;
  }

  function resolveModelUrl(baseUrl, modelName, file) {
    if (file && (/^https?:\/\//i.test(file) || file.indexOf("./") === 0 || file.indexOf("/") === 0)) {
      return file;
    }
    var cleanBase = (baseUrl || DEFAULT_CDN_BASE).replace(/\/+$/, "");
    var modelFile = file || (modelName + ".model3.json");
    return cleanBase + "/live2d/" + encodeURIComponent(modelName) + "/" + encodeURIComponent(modelFile);
  }

  function mount(container, opts) {
    if (!container) return Promise.reject(new Error("Missing container element"));
    opts = opts || {};

    var baseUrl = opts.baseUrl || container.getAttribute("data-base") || DEFAULT_CDN_BASE;
    var modelName = opts.model || container.getAttribute("data-model") || "";
    var modelFile = opts.file || container.getAttribute("data-file") || "";

    if (!modelName) {
      container.textContent = "Live2D viewer missing required data-model attribute.";
      return Promise.reject(new Error("Missing data-model"));
    }

    container.classList.add("ze-l2d-widget");
    container.innerHTML = "";

    var stage = document.createElement("div");
    stage.className = "ze-l2d-stage";

    var bar = document.createElement("div");
    bar.className = "ze-l2d-bar";

    var motionBtn = document.createElement("button");
    motionBtn.type = "button";
    motionBtn.className = "ze-primary";
    motionBtn.textContent = "Play Idle";

    var resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.textContent = "Reset";

    var zoomInBtn = document.createElement("button");
    zoomInBtn.type = "button";
    zoomInBtn.textContent = "Zoom +";

    var zoomOutBtn = document.createElement("button");
    zoomOutBtn.type = "button";
    zoomOutBtn.textContent = "Zoom -";

    var bgSelect = document.createElement("select");
    bgSelect.title = "Background";
    bgSelect.innerHTML =
      '<option value="">Checker</option>' +
      '<option value="bg-dark">Dark</option>' +
      '<option value="bg-light">Light</option>' +
      '<option value="bg-green">Green</option>';

    var status = document.createElement("span");
    status.className = "ze-l2d-status";
    status.textContent = "Loading Live2D runtime...";

    bar.append(motionBtn, resetBtn, zoomInBtn, zoomOutBtn, bgSelect, status);
    container.append(stage, bar);

    bgSelect.addEventListener("change", function () {
      stage.className = "ze-l2d-stage" + (bgSelect.value ? " " + bgSelect.value : "");
    });

    var app = null;
    var model = null;

    function fitModel() {
      if (!app || !model) return;
      var w = app.renderer.width;
      var h = app.renderer.height;
      model.scale.set(1);
      model.position.set(0, 0);
      var b = model.getLocalBounds();
      if (!b.width || !b.height) return;
      var scale = Math.min((w * 0.92) / b.width, (h * 0.92) / b.height);
      model.scale.set(scale);
      model.x = w / 2 - (b.x + b.width / 2) * scale;
      model.y = h / 2 - (b.y + b.height / 2) * scale;
    }

    var idlePending = false;
    function playIdle() {
      if (!model || idlePending) return;
      idlePending = true;
      try {
        var prio = global.PIXI && global.PIXI.live2d && global.PIXI.live2d.MotionPriority
          ? global.PIXI.live2d.MotionPriority.FORCE
          : 3;
        var p = model.motion("Idle", 0, prio);
        if (p && typeof p.then === "function") {
          p.then(function () { idlePending = false; }, function () { idlePending = false; });
        } else {
          idlePending = false;
        }
      } catch (e) {
        idlePending = false;
      }
    }

    return ensureLive2DRuntime(baseUrl)
      .then(function () {
        status.textContent = "Loading " + modelName + "...";
        app = new global.PIXI.Application({
          resizeTo: stage,
          backgroundAlpha: 0,
          antialias: true,
          preserveDrawingBuffer: true
        });
        stage.appendChild(app.view);
        var url = resolveModelUrl(baseUrl, modelName, modelFile);
        return global.PIXI.live2d.Live2DModel.from(url, { autoInteract: true });
      })
      .then(function (m) {
        model = m;
        app.stage.addChild(m);
        fitModel();
        playIdle();

        var mm = model.internalModel && model.internalModel.motionManager;
        if (mm && typeof mm.on === "function") {
          mm.on("motionFinish", function () {
            playIdle();
          });
        }
        if (app.ticker) {
          app.ticker.add(function () {
            if (!model || idlePending) return;
            var mgr = model.internalModel && model.internalModel.motionManager;
            if (mgr && typeof mgr.isFinished === "function" && mgr.isFinished()) {
              playIdle();
            }
          });
        }

        status.textContent = modelName + " (Cubism 4)";

        motionBtn.addEventListener("click", playIdle);
        resetBtn.addEventListener("click", function () {
          if (model && model.internalModel && model.internalModel.coreModel) {
            try { model.internalModel.coreModel.setParameterValueById("ParamAngleX", 0); } catch (e) {}
          }
          fitModel();
        });
        zoomInBtn.addEventListener("click", function () {
          if (model) model.scale.set(model.scale.x * 1.15);
        });
        zoomOutBtn.addEventListener("click", function () {
          if (model) model.scale.set(model.scale.x / 1.15);
        });
        global.addEventListener("resize", function () { setTimeout(fitModel, 60); });

        return { app: app, model: model, fit: fitModel };
      })
      .catch(function (err) {
        status.textContent = "Error: " + (err && err.message ? err.message : "Failed to load Live2D model");
        throw err;
      });
  }

  function autoMount(root) {
    var nodes = (root || document).querySelectorAll(".live2d-viewer[data-model]:not([data-l2d-mounted])");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute("data-l2d-mounted", "1");
      mount(nodes[i]).catch(function () {});
    }
  }

  global.ZeroERALive2DViewer = {
    mount: mount,
    autoMount: autoMount,
    cdnBase: DEFAULT_CDN_BASE
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { autoMount(document); });
  } else {
    autoMount(document);
  }

  if (global.mw && global.mw.hook) {
    global.mw.hook("wikipage.content").add(function ($content) {
      autoMount($content && $content[0] ? $content[0] : document);
    });
  }
})(window);
