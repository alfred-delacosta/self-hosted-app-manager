(function () {
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  var pref = "system";
  try { pref = localStorage.getItem("theme") || "system"; } catch (e) {}
  document.querySelectorAll('input[name="theme"]').forEach(function (radio) {
    radio.checked = radio.value === pref;
    radio.addEventListener("change", function () {
      if (!radio.checked) return;
      var next = radio.value;
      try { localStorage.setItem("theme", next); } catch (e) {}
      if (next === "light" || next === "dark") document.documentElement.setAttribute("data-theme", next);
      else document.documentElement.removeAttribute("data-theme");
      document.documentElement.setAttribute("data-theme-pref", next);
    });
  });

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

  document.querySelectorAll("[data-open-dialog]").forEach(function (trigger) {
    trigger.addEventListener("click", function () {
      var dialog = document.getElementById(trigger.getAttribute("data-open-dialog"));
      if (!dialog) return;
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
        return;
      }
      var form = dialog.querySelector("form");
      if (form && window.confirm("Delete this app from App Manager? Files on disk are not deleted.")) form.submit();
    });
  });

  function wireBrowse(buttonId, inputId, statusId, endpoint, noun) {
    var browse = document.getElementById(buttonId);
    var target = document.getElementById(inputId);
    var status = document.getElementById(statusId);
    if (!browse || !target) return;
    function say(message) {
      if (!status) return;
      status.hidden = !message;
      status.textContent = message || "";
    }
    browse.addEventListener("click", function () {
      var csrfInput = document.querySelector('form.stack input[name="csrf"]');
      browse.disabled = true;
      say("Choose a " + noun + " in the system dialog.");
      fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrf: csrfInput ? csrfInput.value : "" }),
      })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data && typeof data.path === "string" && data.path) {
            target.value = data.path;
            say("");
            return;
          }
          say((data && data.error) || "No " + noun + " was selected.");
        })
        .catch(function () {
          say("Could not open the " + noun + " picker. Type the " + noun + " path instead.");
        })
        .finally(function () {
          browse.disabled = false;
        });
    });
  }

  wireBrowse("browse-folder", "cwd", "browse-status", "/api/browse-folder", "folder");
  wireBrowse("browse-icon", "iconPath", "icon-status", "/api/browse-icon", "icon");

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
