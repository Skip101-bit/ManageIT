(function () {
  const ua = navigator.userAgent || "";

  window.deferredInstallPrompt = window.deferredInstallPrompt || null;
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    window.deferredInstallPrompt = event;
  });
  const touchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const iOS = /iPad|iPhone|iPod/.test(ua) || touchMac;
  const android = /Android/i.test(ua);
  const windows = /Windows/i.test(ua);
  const mac = /Macintosh|Mac OS X/.test(ua) && !iOS;
  const desktop = !!(window.electronApp && window.electronApp.isDesktop);

  function deviceName() {
    if (iOS) return "iPhone or iPad";
    if (android) return "Android phone or tablet";
    if (windows) return "Windows PC";
    if (mac) return "Mac";
    return "Linux computer";
  }

  function browserKind() {
    if (/Edg\//.test(ua)) return "edge";
    if (/OPR\//.test(ua)) return "opera";
    if (/Firefox\//.test(ua)) return "firefox";
    if (/SamsungBrowser\//.test(ua)) return "samsung";
    if (/Chrome\//.test(ua) || /CriOS\//.test(ua)) return "chrome";
    if (/Safari\//.test(ua)) return "safari";
    return "other";
  }

  function stepsFor(kind) {
    const browser = browserKind();
    if (kind === "ios" || (browser === "safari" && kind !== "mac")) {
      return [
        "Open this page in Safari. Chrome on iPhone and iPad cannot add it to the home screen.",
        "Tap the Share button.",
        "Tap Add to Home Screen, then Add.",
        "Open LMS Scope of Work from the home screen.",
      ];
    }
    if (kind === "android") {
      if (browser === "samsung") {
        return [
          "Tap the menu at the bottom or top of the Samsung browser.",
          "Tap Add page to, then Home screen.",
          "Tap Add. The app icon appears with your other apps.",
        ];
      }
      if (browser === "firefox") {
        return [
          "Tap the menu button in Firefox.",
          "Tap Add to Home screen, then Add.",
        ];
      }
      return [
        "Tap the three-dot menu at the top-right of Chrome.",
        "Tap Install app. If that line is missing, tap Add to Home screen.",
        "Tap Install. A Blackview tablet uses this same menu.",
      ];
    }
    if (browser === "firefox") {
      return [
        "Firefox on a computer cannot install this app.",
        "Open this same address in Microsoft Edge or Google Chrome.",
        "Click Install on this device again.",
      ];
    }
    if (browser === "edge") {
      return [
        "Click the three-dot menu at the top-right of the Edge window. That menu belongs to Edge, not to this page.",
        "Click Apps.",
        "Click Install this site as an app.",
        "Click Install. The app is added to the Start menu.",
      ];
    }
    if (browser === "safari") {
      return [
        "In Safari, open the File menu.",
        "Click Add to Dock, then Add.",
      ];
    }
    return [
      "Click the three-dot menu at the top-right of the Chrome window. That menu belongs to Chrome, not to this page.",
      "Click Cast, save, and share.",
      "Click Install page as app.",
      "Click Install. The app is added to the Start menu, Dock, or app list.",
    ];
  }

  function currentKind() {
    if (iOS) return "ios";
    if (android) return "android";
    if (windows) return "windows";
    if (mac) return "mac";
    return "linux";
  }

  function closeSheet() {
    const existing = document.getElementById("lms-platform-sheet");
    if (existing) existing.remove();
  }

  function showSheet() {
    closeSheet();
    const kind = currentKind();
    const sheet = document.createElement("div");
    sheet.id = "lms-platform-sheet";
    sheet.className = "lms-platform-sheet";
    sheet.style.cssText = "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(28,35,42,.55);";
    sheet.innerHTML =
      '<div class="lms-platform-card" role="dialog" aria-modal="true" aria-labelledby="lms-platform-title" style="width:min(520px,100%);max-height:min(85vh,720px);overflow:auto;background:#fff;color:#1a1f24;border-radius:16px;padding:1.25rem;font-family:Segoe UI,Tahoma,sans-serif;">' +
      '<h2 id="lms-platform-title">Install on this ' + deviceName() + "</h2>" +
      "<ol>" +
      stepsFor(kind)
        .map(function (step) {
          return "<li>" + step + "</li>";
        })
        .join("") +
      "</ol>" +
      '<p class="lms-platform-note">Your quotes and photos stay on this device. Installing on a phone does not copy work from the office PC. Use Backup inside the app if you need to move a job across.</p>' +
      '<button type="button" class="lms-platform-close">Close</button>' +
      "</div>";
    sheet.addEventListener("click", function (event) {
      if (event.target === sheet || event.target.classList.contains("lms-platform-close")) closeSheet();
    });
    document.body.appendChild(sheet);
  }

  async function installOnThisDevice() {
    const promptEvent = window.deferredInstallPrompt;
    if (promptEvent && typeof promptEvent.prompt === "function") {
      closeSheet();
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        window.deferredInstallPrompt = null;
        if (choice && choice.outcome === "accepted") return;
      } catch (_) {}
    }
    showSheet();
  }

  let installerAvailable = false;

  function addOtherDevicesButton(button) {
    const actions = button.parentElement;
    if (!actions || actions.querySelector(".btn-other-devices")) return;
    const other = document.createElement("button");
    other.type = "button";
    other.className = "btn-download btn-other-devices";
    other.textContent = "Phone, tablet, or other computer";
    other.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      window.location.href = "./download.html";
    });
    actions.appendChild(other);
  }

  function armDownloadButton(button) {
    const mode = windows && installerAvailable ? "exe" : "install";
    if (button.dataset.lmsArmed === mode) {
      if (button.textContent !== installLabel()) button.textContent = installLabel();
      return;
    }
    button.dataset.lmsArmed = mode;
    addOtherDevicesButton(button);
    if (mode === "exe") return;

    if (button.textContent !== installLabel()) button.textContent = installLabel();
    button.addEventListener(
      "click",
      function (event) {
        event.preventDefault();
        event.stopPropagation();
        installOnThisDevice();
      },
      true
    );
  }

  function installLabel() {
    if (windows && installerAvailable) return "Download for Windows";
    if (iOS) return "Add to Home Screen";
    if (windows) return "Install on this PC";
    return "Install on this device";
  }

  function watchInstallButtons() {
    if (desktop || !document.body) return;
    const scan = function () {
      document.querySelectorAll(".install-actions .btn-download").forEach(function (button) {
        if (button.classList.contains("btn-other-devices")) return;
        armDownloadButton(button);
      });
    };
    fetch("./downloads/LMS-Scope-of-Work-Setup.exe", { method: "HEAD" })
      .then(function (response) {
        installerAvailable = response.ok;
      })
      .catch(function () {
        installerAvailable = false;
      })
      .then(function () {
        const observer = new MutationObserver(scan);
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        scan();
      });
  }

  function renderDownloadPage() {
    const root = document.getElementById("lms-download-root");
    if (!root) return;
    const kind = currentKind();
    const windowsBlock = windows
      ? '<a class="download-btn download-btn-secondary" href="./downloads/LMS-Scope-of-Work-Setup.exe" download="LMS-Scope-of-Work-Setup.exe">Download the Windows desktop installer</a>' +
        '<p class="meta">Use this only if you want the separate Windows program. Chrome and Edge can install the app directly.</p>'
      : "";
    root.innerHTML =
      '<section class="hero">' +
      '<img src="./icons/lms-icon.png" alt="LMS logo" />' +
      "<h1>LMS Scope of Work</h1>" +
      "<p>Install the same app on this " +
      deviceName() +
      ". Phones, tablets, and computers all use this page.</p>" +
      "</section>" +
      '<section class="content">' +
      '<button type="button" class="download-btn" id="lms-install-now">Install on this device</button>' +
      '<a class="download-btn download-btn-secondary" href="./index.html">Open in the browser</a>' +
      "<ol class=\"steps\">" +
      stepsFor(kind)
        .map(function (step) {
          return "<li>" + step + "</li>";
        })
        .join("") +
      "</ol>" +
      windowsBlock +
      '<div class="note"><strong>Every platform uses the same app.</strong> Android tablets (including Blackview), iPhone, iPad, Mac, Linux, and Windows install it from the browser. Saved quotes stay on the device you installed it on.</div>' +
      "</section>";
    const installNow = document.getElementById("lms-install-now");
    if (installNow) {
      if (iOS) installNow.textContent = "Add to Home Screen";
      installNow.addEventListener("click", function () {
        installOnThisDevice();
      });
    }

    const installer = root.querySelector('a[href*="LMS-Scope-of-Work-Setup.exe"]');
    if (installer) {
      fetch(installer.getAttribute("href"), { method: "HEAD" }).then(function (response) {
        if (response.ok) return;
        installer.remove();
        const note = root.querySelector(".meta");
        if (note) note.remove();
      }).catch(function () {
        installer.remove();
      });
    }
  }

  window.LMSPlatform = {
    show: showSheet,
    install: installOnThisDevice,
  };

  function start() {
    renderDownloadPage();
    watchInstallButtons();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
