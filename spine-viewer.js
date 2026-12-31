/**
 * ZeroERA Spine 4.2 Viewer Script
 * Works both on GitHub Pages (zeroera-asset-archive) and on zeroera.wiki (MediaWiki Common.js).
 * Note: ZeroERA uses Spine 4.2 rigs (.skel / .json + .atlas + .png), not Live2D Cubism (.moc3).
 */
(function (global) {
  "use strict";

  var DEFAULT_CDN_BASE = "https://cdn.jsdelivr.net/gh/Ajikora/zeroera-asset-archive@main";
  var SPINE_PLAYER_VER = "4.2.43";
  var SPINE_JS = "https://cdn.jsdelivr.net/npm/@esotericsoftware/spine-player@" + SPINE_PLAYER_VER + "/dist/iife/spine-player.js";
  var SPINE_CSS = "https://cdn.jsdelivr.net/npm/@esotericsoftware/spine-player@" + SPINE_PLAYER_VER + "/dist/spine-player.css";

  var spineLoadPromise = null;

  function ensureSpinePlayer() {
    if (global.spine && global.spine.SpinePlayer) {
      return Promise.resolve(global.spine);
    }
    if (spineLoadPromise) return spineLoadPromise;

    spineLoadPromise = new Promise(function (resolve, reject) {
      if (!document.querySelector('link[href*="spine-player.css"]')) {
        var link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = SPINE_CSS;
        document.head.appendChild(link);
      }

      var existing = document.querySelector('script[src*="spine-player.js"]');
      if (existing) {
        existing.addEventListener("load", function () { resolve(global.spine); });
        existing.addEventListener("error", function () { reject(new Error("Failed to load spine-player.js")); });
        return;
      }

      var s = document.createElement("script");
      s.src = SPINE_JS;
      s.async = true;
      s.onload = function () {
        if (global.spine && global.spine.SpinePlayer) {
          resolve(global.spine);
        } else {
          reject(new Error("spine-player loaded without global.spine"));
        }
      };
      s.onerror = function () {
        reject(new Error("Failed to load Spine 4.2 runtime from jsDelivr"));
      };
      document.head.appendChild(s);
    });

    return spineLoadPromise;
  }

  function pickDefaultAnim(names, preferredName) {
    if (!names || !names.length) return "";
    if (preferredName && names.indexOf(preferredName) !== -1) return preferredName;
    var preferred = ["idle-down-diagonal", "idle", "Idle", "daiji", "animation"];
    for (var i = 0; i < preferred.length; i++) {
      if (names.indexOf(preferred[i]) !== -1) return preferred[i];
    }
    for (var j = 0; j < names.length; j++) {
      if (names[j].toLowerCase().indexOf("idle") !== -1) return names[j];
    }
    return names[0];
  }

  function resolveUrl(baseUrl, type, slug, file) {
    if (!file) return "";
    if (/^https?:\/\//i.test(file) || file.indexOf("./") === 0 || file.indexOf("/") === 0) {
      return file;
    }
    var cleanBase = (baseUrl || DEFAULT_CDN_BASE).replace(/\/+$/, "");
    return cleanBase + "/" + encodeURIComponent(type) + "/" + encodeURIComponent(slug) + "/" + encodeURIComponent(file);
  }

  function isJsonFile(url, explicitFormat) {
    if (explicitFormat === "json") return true;
    if (explicitFormat === "binary") return false;
    return /\.json(\?|$)/i.test(url);
  }

  function detectJsonOrBinary(url, explicitFormat) {
    if (explicitFormat === "json") return Promise.resolve("json");
    if (explicitFormat === "binary") return Promise.resolve("binary");
    if (/\.json(\?|$)/i.test(url)) return Promise.resolve("json");
    return fetch(url, { headers: { Range: "bytes=0-31" } })
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (buf) {
        var bytes = new Uint8Array(buf);
        for (var i = 0; i < bytes.length; i++) {
          var b = bytes[i];
          if (b === 32 || b === 9 || b === 10 || b === 13) continue;
          return b === 123 ? "json" : "binary";
        }
        return "binary";
      })
      .catch(function () {
        return isJsonFile(url, explicitFormat) ? "json" : "binary";
      });
  }

  function mount(container, opts) {
    if (!container) return Promise.reject(new Error("Missing container element"));
    opts = opts || {};

    var baseUrl = opts.baseUrl || container.getAttribute("data-base") || DEFAULT_CDN_BASE;
    var type = opts.type || container.getAttribute("data-type") || "tachie";
    var slug = opts.char || container.getAttribute("data-char") || "";
    var jsonOrSkel = opts.json || opts.skel || container.getAttribute("data-json") || container.getAttribute("data-skel") || "";
    var atlas = opts.atlas || container.getAttribute("data-atlas") || "";
    var pmaAttr = container.getAttribute("data-pma");
    var pma = typeof opts.pma === "boolean" ? opts.pma : (pmaAttr === null ? true : pmaAttr !== "false");
    var defaultAnim = opts.anim || container.getAttribute("data-anim") || "";
    var defaultSkin = opts.skin || container.getAttribute("data-skin") || "";
    var format = opts.format || container.getAttribute("data-format") || "";

    if (!slug || !jsonOrSkel || !atlas) {
      container.textContent = "Spine viewer missing required data-char, data-json, or data-atlas.";
      return Promise.reject(new Error("Missing required Spine attributes"));
    }

    var skelUrl = resolveUrl(baseUrl, type, slug, jsonOrSkel);
    var atlasUrl = resolveUrl(baseUrl, type, slug, atlas);

    container.classList.add("ze-spine-widget");
    container.innerHTML = "";

    var stage = document.createElement("div");
    stage.className = "ze-spine-stage";

    var bar = document.createElement("div");
    bar.className = "ze-spine-bar";

    var animSelect = document.createElement("select");
    animSelect.title = "Animation";

    var skinSelect = document.createElement("select");
    skinSelect.title = "Skin";
    skinSelect.style.display = "none";

    var pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "ze-primary";
    pauseBtn.textContent = "Pause";

    var bgSelect = document.createElement("select");
    bgSelect.title = "Background";
    bgSelect.innerHTML =
      '<option value="">Checker</option>' +
      '<option value="bg-dark">Dark</option>' +
      '<option value="bg-light">Light</option>' +
      '<option value="bg-green">Green</option>';

    var status = document.createElement("span");
    status.className = "ze-spine-status";
    status.textContent = "Loading Spine 4.2...";

    bar.append(animSelect, skinSelect, pauseBtn, bgSelect, status);
    container.append(stage, bar);

    var playerInstance = null;

    bgSelect.addEventListener("change", function () {
      stage.className = "ze-spine-stage" + (bgSelect.value ? " " + bgSelect.value : "");
    });

    return Promise.all([
      ensureSpinePlayer(),
      detectJsonOrBinary(skelUrl, format)
    ]).then(function (results) {
      var spine = results[0];
      var detectedFormat = results[1];

      var playerOpts = {
        atlasUrl: atlasUrl,
        alpha: true,
        premultipliedAlpha: pma,
        showControls: false,
        backgroundColor: "#00000000",
        success: function (p) {
          var anims = (p.skeleton.data.animations || []).map(function (a) { return a.name; });
          var chosen = pickDefaultAnim(anims, defaultAnim);
          animSelect.innerHTML = "";
          anims.forEach(function (name) {
            var opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            if (name === chosen) opt.selected = true;
            animSelect.appendChild(opt);
          });
          if (chosen) {
            p.setAnimation(chosen, true);
            p.play();
          }

          var skins = (p.skeleton.data.skins || []).map(function (s) { return s.name; });
          if (skins.length > 1) {
            skinSelect.innerHTML = "";
            skins.forEach(function (name) {
              var opt = document.createElement("option");
              opt.value = name;
              opt.textContent = name;
              if (name === defaultSkin) opt.selected = true;
              skinSelect.appendChild(opt);
            });
            if (defaultSkin && skins.indexOf(defaultSkin) !== -1) {
              p.skeleton.setSkinByName(defaultSkin);
              p.skeleton.setSlotsToSetupPose();
            }
            skinSelect.style.display = "";
          }

          status.textContent = slug + " (" + anims.length + " anim" + (anims.length === 1 ? "" : "s") + ")";
        },
        error: function (p, msg) {
          status.textContent = "Error: " + (msg || "Failed to load rig");
        }
      };

      if (detectedFormat === "json") {
        playerOpts.jsonUrl = skelUrl;
      } else {
        playerOpts.binaryUrl = skelUrl;
      }

      playerInstance = new spine.SpinePlayer(stage, playerOpts);

      animSelect.addEventListener("change", function () {
        if (playerInstance && animSelect.value) {
          playerInstance.setAnimation(animSelect.value, true);
          playerInstance.play();
          pauseBtn.textContent = "Pause";
        }
      });

      skinSelect.addEventListener("change", function () {
        if (playerInstance && playerInstance.skeleton && skinSelect.value) {
          playerInstance.skeleton.setSkinByName(skinSelect.value);
          playerInstance.skeleton.setSlotsToSetupPose();
        }
      });

      pauseBtn.addEventListener("click", function () {
        if (!playerInstance) return;
        if (playerInstance.paused) {
          playerInstance.play();
        } else {
          playerInstance.pause();
        }
        pauseBtn.textContent = playerInstance.paused ? "Play" : "Pause";
      });

      return playerInstance;
    }).catch(function (err) {
      status.textContent = err.message || "Failed to initialize Spine viewer";
      throw err;
    });
  }

  function autoMount(root) {
    var nodes = (root || document).querySelectorAll(".spine-viewer[data-char]:not([data-spine-mounted])");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute("data-spine-mounted", "1");
      mount(nodes[i]).catch(function () {});
    }
  }

  global.ZeroERASpineViewer = {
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
