/* TNT — accessible contact dialog, inquiry enhancement and email fallback. */
(function () {
  "use strict";

  var FS_ENDPOINT = "https://formsubmit.co/ajax/quotes@tnt-labs.com";
  var MAIL = "quotes@tnt-labs.com";
  var REQUEST_TIMEOUT = 15000;
  var SAMPLE_MAP = {
    "analytical sample": "ANALYTICAL / GENERAL SAMPLE",
    "botanical biomass": "BOTANICAL / BIOMASS",
    "r and d program": "R&D / INNOVATION PROGRAM"
  };
  var SUMMARY_LABELS = {
    name: "Name",
    company: "Company",
    email: "Email",
    phone: "Phone",
    sample_type: "Sample type",
    quantity: "Sample count",
    details: "Testing needed"
  };

  function normalize(value) {
    return String(value || "").toLowerCase().replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  function emit(name, detail) {
    var event;
    if (typeof window.CustomEvent === "function") {
      event = new window.CustomEvent(name, { detail: detail });
    } else {
      event = document.createEvent("CustomEvent");
      event.initCustomEvent(name, false, false, detail);
    }
    document.dispatchEvent(event);
  }

  function selectOption(select, requested) {
    var target = normalize(requested);
    if (!target) return false;
    var options = select.options;
    var i;
    for (i = 0; i < options.length; i++) {
      if (normalize(options[i].value) === target || normalize(options[i].text) === target) {
        select.selectedIndex = i;
        return true;
      }
    }
    for (i = 0; i < options.length; i++) {
      if (normalize(options[i].text).indexOf(target) !== -1) {
        select.selectedIndex = i;
        return true;
      }
    }
    return false;
  }

  function collect(form) {
    var data = {};
    Array.prototype.forEach.call(new FormData(form).entries(), function (entry) {
      var key = entry[0];
      var value = String(entry[1]);
      if (key === "_honey") {
        data._honey = "";
        return;
      }
      if (value) data[key] = value;
    });
    return data;
  }

  function readableSummary(data) {
    var lines = [
      "TNT WEBSITE INQUIRY — UNCONFIRMED",
      "The website did not confirm delivery. This email draft must be sent manually.",
      ""
    ];
    Object.keys(data).forEach(function (key) {
      if (key.charAt(0) === "_") return;
      lines.push((SUMMARY_LABELS[key] || key.replace(/_/g, " ")) + ": " + data[key]);
    });
    lines.push("", "STATUS: UNCONFIRMED — no website submission was acknowledged.");
    return lines.join("\n");
  }

  function mailtoHref(data) {
    var subject = (data._subject || "TNT Website Inquiry") + " — UNCONFIRMED EMAIL FALLBACK";
    return "mailto:" + MAIL + "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(readableSummary(data));
  }

  function postWithTimeout(data) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var controller = typeof window.AbortController === "function" ? new window.AbortController() : null;
      var timer;

      function finish(error, value) {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (error) reject(error);
        else resolve(value);
      }

      if (typeof window.fetch !== "function") {
        finish(new Error("Fetch is unavailable"));
        return;
      }

      timer = window.setTimeout(function () {
        var error = new Error("Request timed out");
        error.code = "TIMEOUT";
        if (controller) controller.abort();
        finish(error);
      }, REQUEST_TIMEOUT);

      var options = {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(data)
      };
      if (controller) options.signal = controller.signal;

      try {
        window.fetch(FS_ENDPOINT, options).then(function (response) {
          return response.text().then(function (text) {
            var body;
            try {
              body = JSON.parse(text);
            } catch (error) {
              finish(new Error("Provider returned a non-JSON response"));
              return;
            }
            var success = body && (body.success === true || body.success === 1 ||
              body.success === "1" || String(body.success).toLowerCase() === "true");
            if (!response.ok || !success) {
              finish(new Error("Provider did not confirm the submission"));
              return;
            }
            finish(null, body);
          });
        }).catch(function (error) {
          finish(error);
        });
      } catch (error) {
        finish(error);
      }
    });
  }

  function build() {
    if (window.__TNT_CONTACT_BUILT) return;
    window.__TNT_CONTACT_BUILT = true;

    var fab = document.createElement("button");
    fab.className = "contact-fab";
    fab.type = "button";
    fab.textContent = "CONTACT US";
    fab.setAttribute("aria-haspopup", "dialog");
    fab.setAttribute("aria-controls", "tntContactDialog");
    fab.setAttribute("aria-expanded", "false");
    document.body.appendChild(fab);

    var modal = document.createElement("div");
    modal.className = "tnt-modal";
    modal.id = "tntContactDialog";
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "tntContactTitle");
    modal.innerHTML =
      '<div class="tnt-modal-back"></div>' +
      '<div class="tnt-modal-card">' +
        '<div class="tnt-modal-head"><b id="tntContactTitle">CONTACT THE LAB</b><button type="button" class="tnt-modal-x" aria-label="Close contact dialog">✕</button></div>' +
        '<div class="tnt-modal-body">' +
          '<p class="mm-note">TELL US ABOUT THE SAMPLE — RESPONSE WITHIN 1 BUSINESS HOUR</p>' +
          '<form class="mm-form" novalidate>' +
            '<div class="mm-grid">' +
              '<label class="mm-field"><span>NAME *</span><input type="text" name="name" required autocomplete="name"></label>' +
              '<label class="mm-field"><span>COMPANY</span><input type="text" name="company" autocomplete="organization"></label>' +
              '<label class="mm-field"><span>EMAIL *</span><input type="email" name="email" required autocomplete="email"></label>' +
              '<label class="mm-field"><span>PHONE</span><input type="tel" name="phone" autocomplete="tel"></label>' +
              '<label class="mm-field"><span>SAMPLE TYPE *</span>' +
                '<select name="sample_type" required>' +
                  '<option value="">SELECT…</option>' +
                  '<option>ANALYTICAL / GENERAL SAMPLE</option>' +
                  '<option>BOTANICAL / BIOMASS</option>' +
                  '<option>R&amp;D / INNOVATION PROGRAM</option>' +
                  '<option>SUPPLEMENT / NUTRACEUTICAL</option>' +
                  '<option>FOOD / INGREDIENT</option>' +
                  '<option>BEVERAGE</option>' +
                  '<option>COSMETIC / PERSONAL CARE</option>' +
                  '<option>WATER / WASTEWATER</option>' +
                  '<option>OIL &amp; GAS / PETROLEUM</option>' +
                  '<option>SOIL / ENVIRONMENTAL</option>' +
                  '<option>PHARMA / OTC LOT</option>' +
                  '<option>UNKNOWN / OTHER</option>' +
                '</select></label>' +
              '<label class="mm-field"><span>SAMPLE COUNT</span><input type="number" name="quantity" min="1" value="1"></label>' +
              '<label class="mm-field full"><span>WHAT DO YOU NEED TESTED? *</span><textarea name="details" rows="3" required spellcheck="false"></textarea></label>' +
            '</div>' +
            '<button type="submit" class="mm-submit">SEND INQUIRY</button>' +
            '<input type="text" name="_honey" style="display:none" tabindex="-1" autocomplete="off">' +
            '<div class="mm-note mm-error" role="alert" aria-live="assertive" aria-atomic="true" tabindex="-1" hidden></div>' +
          '</form>' +
          '<div class="mm-done" role="status" aria-live="polite" aria-atomic="true" tabindex="-1" hidden>INQUIRY RECEIVED<br><b>RESPONSE WITHIN 1 BUSINESS HOUR</b><br>OR REACH US AT (817) 384-7003</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    var form = modal.querySelector(".mm-form");
    var note = modal.querySelector(".mm-note:not(.mm-error)");
    var done = modal.querySelector(".mm-done");
    var status = modal.querySelector(".mm-error");
    var button = form.querySelector(".mm-submit");
    var originalButtonLabel = button.textContent;
    var isOpen = false;
    var pending = false;
    var returnFocus = null;
    var previousOverflow = "";
    var backgroundState = [];

    function updateFab() {
      var hidden = isOpen || document.body.classList.contains("menu-open");
      fab.hidden = hidden;
      fab.classList.toggle("is-hidden", hidden);
      fab.classList.toggle("contact-fab--hidden", hidden);
    }

    function clearStatus() {
      status.hidden = true;
      status.textContent = "";
      status.removeAttribute("data-kind");
    }

    function showValidation(message) {
      clearStatus();
      status.textContent = message;
      status.setAttribute("data-kind", "validation");
      status.hidden = false;
    }

    function showFailure(data, message, retry) {
      clearStatus();
      form.setAttribute("data-unconfirmed", "true");
      status.setAttribute("data-kind", "submission");
      status.appendChild(document.createTextNode(message + " Your inquiry is UNCONFIRMED and has not been sent. "));

      var retryButton = document.createElement("button");
      retryButton.type = "button";
      retryButton.className = "mm-retry";
      retryButton.textContent = "RETRY";
      retryButton.addEventListener("click", retry);
      status.appendChild(retryButton);

      status.appendChild(document.createTextNode(" or "));
      var mailLink = document.createElement("a");
      mailLink.className = "mm-mailto";
      mailLink.href = mailtoHref(data);
      mailLink.textContent = "OPEN EMAIL DRAFT";
      status.appendChild(mailLink);
      status.appendChild(document.createTextNode(". You must send the email to complete your inquiry."));
      status.hidden = false;
      if (isOpen) status.focus();
    }

    function setPending(value) {
      pending = value;
      button.disabled = value;
      if (value) {
        button.setAttribute("aria-disabled", "true");
        button.setAttribute("data-pending", "true");
        button.textContent = "SENDING…";
        form.setAttribute("aria-busy", "true");
      } else {
        button.removeAttribute("aria-disabled");
        button.removeAttribute("data-pending");
        button.textContent = originalButtonLabel;
        form.removeAttribute("aria-busy");
      }
    }

    function focusableElements() {
      var selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
        'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.prototype.filter.call(modal.querySelectorAll(selector), function (element) {
        return !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0;
      });
    }

    function initialFocus() {
      var target = form.hidden ? done : form.querySelector('input[name="name"]');
      if (!target || target.disabled || target.hidden) target = modal.querySelector(".tnt-modal-x");
      target.focus();
    }

    function setBackgroundInert() {
      backgroundState = [];
      Array.prototype.forEach.call(document.body.children, function (element) {
        if (element === modal || element.tagName === "SCRIPT") return;
        backgroundState.push({
          element: element,
          hadInert: element.hasAttribute("inert"),
          hadAriaHidden: element.hasAttribute("aria-hidden"),
          ariaHidden: element.getAttribute("aria-hidden")
        });
        element.setAttribute("inert", "");
        element.setAttribute("aria-hidden", "true");
      });
    }

    function restoreBackground() {
      backgroundState.forEach(function (state) {
        if (!state.hadInert) state.element.removeAttribute("inert");
        if (state.hadAriaHidden) state.element.setAttribute("aria-hidden", state.ariaHidden);
        else state.element.removeAttribute("aria-hidden");
      });
      backgroundState = [];
    }

    function open() {
      if (isOpen) return;
      var active = document.activeElement;
      returnFocus = active && !modal.contains(active) ? active : fab;
      isOpen = true;
      previousOverflow = document.body.style.overflow;
      modal.hidden = false;
      modal.removeAttribute("aria-hidden");
      modal.classList.add("open");
      document.body.classList.add("contact-open", "tnt-modal-open");
      document.body.style.overflow = "hidden";
      fab.setAttribute("aria-expanded", "true");
      updateFab();
      setBackgroundInert();
      emit("tnt:contact-open", { open: true });
      emit("tnt:contactchange", { open: true });
      window.requestAnimationFrame(function () {
        if (isOpen) initialFocus();
      });
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      modal.classList.remove("open");
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("contact-open", "tnt-modal-open");
      document.body.style.overflow = previousOverflow;
      fab.setAttribute("aria-expanded", "false");
      restoreBackground();
      updateFab();
      emit("tnt:contact-close", { open: false });
      emit("tnt:contactchange", { open: false });

      var target = returnFocus;
      returnFocus = null;
      if (target && document.documentElement.contains(target) && !target.disabled && target.getClientRects().length) {
        target.focus();
      } else if (!fab.hidden) {
        fab.focus();
      } else {
        var toggle = document.querySelector(".nav-toggle");
        if (toggle) toggle.focus();
      }
    }

    function applySample(value) {
      if (!value) return;
      var select = form.elements.namedItem("sample_type");
      var mapped = SAMPLE_MAP[normalize(value)] || value;
      selectOption(select, mapped);
    }

    applySample(document.body.getAttribute("data-sample"));
    if (typeof window.URLSearchParams === "function") {
      try {
        var params = new window.URLSearchParams(window.location.search);
        var sample = params.get("sample_type") || params.get("sample");
        var details = params.get("details");
        if (sample) applySample(sample);
        if (details) form.elements.namedItem("details").value = details;
      } catch (error) {
        /* Invalid query strings simply leave the form at its defaults. */
      }
    }

    function attempt() {
      if (pending) return;
      clearStatus();
      form.removeAttribute("data-unconfirmed");
      var honey = form.elements.namedItem("_honey");
      if (honey && String(honey.value || "").replace(/^\s+|\s+$/g, "")) {
        showValidation("Submission blocked by spam protection. Reload the page and try again.");
        return;
      }
      if (!form.reportValidity()) return;

      var data = collect(form);
      data._subject = "TNT Website Inquiry — " + (data.sample_type || "General");
      setPending(true);
      postWithTimeout(data).then(function () {
        form.hidden = true;
        note.hidden = true;
        form.removeAttribute("aria-busy");
        done.hidden = false;
        if (isOpen) done.focus();
      }).catch(function (error) {
        setPending(false);
        var message = error && error.code === "TIMEOUT" ?
          "The request timed out; delivery could not be confirmed." :
          "The website could not confirm delivery.";
        showFailure(data, message, attempt);
      });
    }

    window.tntContact = open;
    fab.addEventListener("click", open);
    modal.querySelector(".tnt-modal-back").addEventListener("click", close);
    modal.querySelector(".tnt-modal-x").addEventListener("click", close);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      attempt();
    });

    document.addEventListener("keydown", function (event) {
      if (!isOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      var focusable = focusableElements();
      if (!focusable.length) {
        event.preventDefault();
        initialFocus();
        return;
      }
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      var active = document.activeElement;
      if (event.shiftKey && (active === first || !modal.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !modal.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    });

    document.addEventListener("tnt:menuchange", function (event) {
      var menuOpen = !!(event.detail && event.detail.open);
      if (!menuOpen && returnFocus && returnFocus.closest && returnFocus.closest("#mobileMenu")) {
        returnFocus = document.querySelector(".nav-toggle");
      }
      updateFab();
    });
    updateFab();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
