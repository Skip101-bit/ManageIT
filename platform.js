(function () {
  const ua = navigator.userAgent || "";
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

  function stepsFor(kind) {
    if (kind === "ios") {
      return [
        "Open this app in Safari. Chrome on iPhone and iPad cannot add it to the home screen.",
        "Tap the Share button.",
        "Tap Add to Home Screen, then Add.",
        "Open LMS Scope of Work from the home screen. It opens full screen, like an installed app.",
      ];
    }
    if (kind === "android") {
      return [
        "Open this app in Chrome.",
        "Tap Install on this device, or Install App in the header when it appears.",
        "If those are not shown, open the Chrome menu and tap Install app or Add to Home screen.",
        "The icon is then listed with your other apps. A Blackview tablet uses this same step.",
      ];
    }
    if (kind === "windows") {
      return [
        "In Chrome or Edge, click Install App in the header, or the install icon in the address bar.",
        "That puts LMS Scope of Work on this PC without the large setup file.",
        "The Windows setup file is only for the separate desktop program.",
      ];
    }
    if (kind === "mac") {
      return [
        "In Chrome or Edge, click Install App in the header, or the install icon in the address bar.",
        "The app is added to Launchpad and the Dock.",
        "In Safari, choose File, then Add to Dock.",
      ];
    }
    return [
      "In Chrome or Edge, click Install App in the header, or the install icon in the address bar.",
      "Confirm the install. The app is added to your application menu.",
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
    sheet.innerHTML =
      '<div class="lms-platform-card" role="dialog" aria-modal="true" aria-labelledby="lms-platform-title">' +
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
    const prompt = window.deferredInstallPrompt;
    if (prompt && typeof prompt.prompt === "function") {
      await prompt.prompt();
      return;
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
      '<a class="download-btn" href="./index.html">Open the app</a>' +
      '<button type="button" class="download-btn download-btn-secondary" id="lms-install-now">Install on this device</button>' +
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
