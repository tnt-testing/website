/* TNT — progressive enhancement for inline RFQ forms (.rfq-form). */
(function () {
  "use strict";

  var FS_ENDPOINT = "https://formsubmit.co/ajax/quotes@tnt-labs.com";
  var MAIL = "quotes@tnt-labs.com";
  var REQUEST_TIMEOUT = 15000;
  var statusId = 0;

  function normalize(value) {
    return String(value || "").toLowerCase().replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  function dispatchChange(field) {
    var event;
    if (typeof window.Event === "function") {
      event = new window.Event("change", { bubbles: true });
    } else {
      event = document.createEvent("Event");
      event.initEvent("change", true, false);
    }
    field.dispatchEvent(event);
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

  function setupRequestNda(form) {
    if (!form.hasAttribute("data-request-form")) return;
    var select = form.elements.namedItem("nda");
    var details = form.elements.namedItem("details");
    var field = document.getElementById("requestDetailsField");
    var label = document.getElementById("requestDetailsLabel");
    var notice = document.getElementById("ndaFirstNotice");
    if (!select || !details || !field || !notice) return;

    function update() {
      var ndaFirst = normalize(select.value).indexOf("yes") === 0;
      field.hidden = ndaFirst;
      details.disabled = ndaFirst;
      details.required = !ndaFirst;
      if (label) label.textContent = ndaFirst ? "DETAILS — OPTIONAL UNTIL NDA" : "DETAILS *";
      notice.hidden = !ndaFirst;
      form.classList.toggle("nda-first", ndaFirst);
      if (ndaFirst) form.setAttribute("data-nda-first", "true");
      else form.removeAttribute("data-nda-first");
    }

    select.addEventListener("change", update);
    update();
  }

  function prefill(form) {
    if (typeof window.URLSearchParams !== "function") return;
    var params;
    try {
      params = new window.URLSearchParams(window.location.search);
    } catch (error) {
      return;
    }

    ["sector", "service", "material", "quantity", "timeline"].forEach(function (name) {
      var value = params.get(name);
      if (name === "material" && !value) value = params.get("sample");
      if (!value) return;
      var field = form.elements.namedItem(name);
      if (!field || !field.tagName) return;
      if (field.tagName === "SELECT") {
        if (selectOption(field, value)) dispatchChange(field);
      } else if (field.tagName === "INPUT" || field.tagName === "TEXTAREA") {
        field.value = value;
      }
    });

    if (form.hasAttribute("data-request-form")) {
      var nda = form.elements.namedItem("nda");
      var requestedNda = normalize(params.get("nda"));
      if (nda && nda.tagName === "SELECT") {
        if (/^(1|true|yes|y|required|mutual|nda)$/.test(requestedNda)) {
          if (selectOption(nda, "YES")) dispatchChange(nda);
        } else if (/^(0|false|no|n)$/.test(requestedNda)) {
          if (selectOption(nda, "NO")) dispatchChange(nda);
        }
      }
    }
  }

  function makeStatus(form) {
    var status = document.createElement("div");
    status.className = "rfq-note rfq-error";
    status.id = "rfqStatus" + (++statusId);
    status.setAttribute("role", "alert");
    status.setAttribute("aria-live", "assertive");
    status.setAttribute("aria-atomic", "true");
    status.setAttribute("tabindex", "-1");
    status.hidden = true;
    form.appendChild(status);
    return status;
  }

  function clearStatus(status) {
    status.hidden = true;
    status.textContent = "";
    status.removeAttribute("data-kind");
  }

  function showValidation(status, message, kind) {
    clearStatus(status);
    status.textContent = message;
    status.setAttribute("data-kind", kind || "validation");
    status.hidden = false;
  }

  function fieldLabel(form, name) {
    var field = form.elements.namedItem(name);
    if (field && !field.tagName && field.length) field = field[0];
    if (field) {
      var container = field.closest(".rfq-fieldset");
      var label = field.closest("label");
      var labelElement;
      if (field.type === "checkbox" && container) {
        labelElement = container.querySelector("span, legend");
      } else if (label) {
        labelElement = label.querySelector("span");
        if (!labelElement) return label.textContent.replace(/\s*\*\s*$/, "").replace(/^\s+|\s+$/g, "");
      } else if (container) {
        labelElement = container.querySelector("span, legend");
      }
      if (labelElement) return labelElement.textContent.replace(/\s*\*\s*$/, "").replace(/^\s+|\s+$/g, "");
    }
    return name.replace(/_/g, " ").toUpperCase();
  }

  function readableSummary(form, data) {
    var lines = [
      "TNT WEBSITE REQUEST — UNCONFIRMED",
      "The website did not confirm delivery. This email draft must be sent manually.",
      ""
    ];
    Object.keys(data).forEach(function (key) {
      if (key.charAt(0) === "_") return;
      var value = Array.isArray(data[key]) ? data[key].join("; ") : data[key];
      lines.push(fieldLabel(form, key) + ": " + value);
    });
    lines.push("", "STATUS: UNCONFIRMED — no website submission was acknowledged.");
    return lines.join("\n");
  }

  function mailtoHref(form, data) {
    var subject = (data._subject || "TNT Website RFQ") + " — UNCONFIRMED EMAIL FALLBACK";
    return "mailto:" + MAIL + "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(readableSummary(form, data));
  }

  function showFailure(form, status, data, message, retry) {
    clearStatus(status);
    form.setAttribute("data-unconfirmed", "true");
    status.setAttribute("data-kind", "submission");
    status.appendChild(document.createTextNode(message + " Your request is UNCONFIRMED and has not been sent. "));

    var retryButton = document.createElement("button");
    retryButton.type = "button";
    retryButton.className = "rfq-retry";
    retryButton.textContent = "RETRY";
    retryButton.addEventListener("click", retry);
    status.appendChild(retryButton);

    status.appendChild(document.createTextNode(" or "));
    var mailLink = document.createElement("a");
    mailLink.className = "rfq-mailto";
    mailLink.href = mailtoHref(form, data);
    mailLink.textContent = "OPEN EMAIL DRAFT";
    status.appendChild(mailLink);
    status.appendChild(document.createTextNode(". You must send the email to complete your request."));
    status.hidden = false;
    if (!form.hidden) status.focus();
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
      if (!value) return;
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        data[key] = Array.isArray(data[key]) ? data[key].concat(value) : [data[key], value];
      } else {
        data[key] = value;
      }
    });
    return data;
  }

  function requiredGroupLabel(group) {
    var explicit = group.getAttribute("data-group-label");
    var attributeValue = group.getAttribute("data-required-group");
    var label = group.querySelector("legend, span");
    return explicit || (attributeValue && attributeValue !== "true" && attributeValue) ||
      (label && label.textContent.replace(/\s*\*\s*$/, "").replace(/^\s+|\s+$/g, "")) || "this section";
  }

  function validateRequiredGroups(form) {
    var result = { valid: true, message: "", first: null };
    Array.prototype.forEach.call(form.querySelectorAll("[data-required-group]"), function (group) {
      var boxes = group.querySelectorAll('input[type="checkbox"]');
      if (!boxes.length) return;
      var checked = false;
      Array.prototype.forEach.call(boxes, function (box) {
        box.setCustomValidity("");
        if (box.checked) checked = true;
      });
      group.removeAttribute("aria-invalid");
      if (checked) return;

      var message = group.getAttribute("data-required-message") ||
        "Select at least one option for " + requiredGroupLabel(group) + ".";
      boxes[0].setCustomValidity(message);
      group.setAttribute("aria-invalid", "true");
      if (result.valid) {
        result.valid = false;
        result.message = message;
        result.first = boxes[0];
      }
    });
    return result;
  }

  function watchRequiredGroups(form, status) {
    Array.prototype.forEach.call(form.querySelectorAll("[data-required-group]"), function (group) {
      group.addEventListener("change", function () {
        Array.prototype.forEach.call(group.querySelectorAll('input[type="checkbox"]'), function (box) {
          box.setCustomValidity("");
        });
        group.removeAttribute("aria-invalid");
        if (status.getAttribute("data-kind") === "group") clearStatus(status);
      });
    });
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

  function setPending(form, state, pending) {
    state.pending = pending;
    var button = state.button;
    if (button) {
      button.disabled = pending;
      if (pending) {
        button.setAttribute("aria-disabled", "true");
        button.setAttribute("data-pending", "true");
        if (button.tagName === "INPUT") button.value = "SENDING…";
        else button.textContent = "SENDING…";
      } else {
        button.removeAttribute("aria-disabled");
        button.removeAttribute("data-pending");
        if (button.tagName === "INPUT") button.value = state.originalLabel;
        else button.textContent = state.originalLabel;
      }
    }
    if (pending) form.setAttribute("aria-busy", "true");
    else form.removeAttribute("aria-busy");
  }

  function bind(form) {
    if (form.getAttribute("data-rfq-enhanced") === "true") return;
    form.setAttribute("data-rfq-enhanced", "true");

    var status = makeStatus(form);
    var done = form.parentNode ? form.parentNode.querySelector(".rfq-done") : null;
    var button = form.querySelector('.mm-submit, button[type="submit"], input[type="submit"]');
    var state = {
      pending: false,
      button: button,
      originalLabel: button ? (button.tagName === "INPUT" ? button.value : button.textContent) : ""
    };
    if (done) {
      done.setAttribute("role", "status");
      done.setAttribute("aria-live", "polite");
      done.setAttribute("aria-atomic", "true");
      done.setAttribute("tabindex", "-1");
    }

    setupRequestNda(form);
    watchRequiredGroups(form, status);
    prefill(form);

    function attempt() {
      if (state.pending) return;
      clearStatus(status);
      form.removeAttribute("data-unconfirmed");

      var honey = form.elements.namedItem("_honey");
      if (honey && String(honey.value || "").replace(/^\s+|\s+$/g, "")) {
        showValidation(status, "Submission blocked by spam protection. Reload the page and try again.", "honeypot");
        return;
      }

      var groups = validateRequiredGroups(form);
      if (!groups.valid) showValidation(status, groups.message, "group");
      if (!form.reportValidity()) return;

      var data = collect(form);
      data._subject = form.getAttribute("data-subject") || "TNT Website RFQ";
      setPending(form, state, true);

      postWithTimeout(data).then(function () {
        form.hidden = true;
        form.removeAttribute("aria-busy");
        if (done) {
          done.hidden = false;
          done.focus();
        }
      }).catch(function (error) {
        setPending(form, state, false);
        var message = error && error.code === "TIMEOUT" ?
          "The request timed out; delivery could not be confirmed." :
          "The website could not confirm delivery.";
        showFailure(form, status, data, message, attempt);
      });
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      attempt();
    });
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll(".rfq-form"), bind);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
