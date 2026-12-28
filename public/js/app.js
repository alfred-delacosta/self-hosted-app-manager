(function () {
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  var select = document.getElementById("theme-select");
  var pref = "system";
  try { pref = localStorage.getItem("theme") || "system"; } catch (e) {}
  if (select) {
    select.value = pref;
    select.addEventListener("change", function () {
      var next = select.value;
      try { localStorage.setItem("theme", next); } catch (e) {}
      if (next === "light" || next === "dark") document.documentElement.setAttribute("data-theme", next);
      else document.documentElement.removeAttribute("data-theme");
      document.documentElement.setAttribute("data-theme-pref", next);
    });
  }

  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      var current = "system";
      try { current = localStorage.getItem("theme") || "system"; } catch (e) {}
      if (current === "system") document.documentElement.removeAttribute("data-theme");
    });
  }

  document.querySelectorAll("form[data-confirm]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      var message = form.getAttribute("data-confirm") || "Continue?";
      if (!window.confirm(message)) event.preventDefault();
    });
  });

  var browse = document.getElementById("browse-folder");
  var folder = document.getElementById("cwd");
  var browseStatus = document.getElementById("browse-status");
  if (browse && folder) {
    browse.addEventListener("click", function () {
      var csrfInput = document.querySelector('form.stack input[name="csrf"]');
      browse.disabled = true;
      if (browseStatus) {
        browseStatus.hidden = false;
        browseStatus.textContent = "Choose a folder in the system dialog.";
      }
      fetch("/api/browse-folder", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrf: csrfInput ? csrfInput.value : "" }),
      })
        .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
        .then(function (result) {
          if (result.data && typeof result.data.path === "string" && result.data.path) {
            folder.value = result.data.path;
            if (browseStatus) browseStatus.hidden = true;
            return;
          }
          if (browseStatus) {
            browseStatus.hidden = false;
            browseStatus.textContent = (result.data && result.data.error) || "No folder was selected.";
          }
        })
        .catch(function () {
          if (browseStatus) {
            browseStatus.hidden = false;
            browseStatus.textContent = "Could not open the folder picker. Type the folder path instead.";
          }
        })
        .finally(function () {
          browse.disabled = false;
        });
    });
  }

  var logs = document.getElementById("logs");
  if (logs) {
    var appId = logs.getAttribute("data-app");
    setInterval(function () {
      fetch("/api/apps/" + appId + "/logs", { credentials: "same-origin" })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          if (data && typeof data.logs === "string") logs.textContent = data.logs || "No logs yet.";
        })
        .catch(function () {});
    }, 3000);
  }

  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  }
})();
