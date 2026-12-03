/* ============================================================
   TNT — main.js
   Nav state · mobile menu · scroll reveals · footer year
   ============================================================ */

(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js");

  if (window.__TNT_BOOTED) return;
  window.__TNT_BOOTED = true;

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

  function init() {
    /* --- footer copyright year --- */
    var year = String(new Date().getFullYear());
    document.querySelectorAll(".footer-copy").forEach(function (el) {
      el.textContent = el.textContent.replace(/20\d{2}/, year);
    });

    /* --- nav state on scroll --- */
    var nav = document.querySelector(".nav");
    if (nav) {
      var onScroll = function () {
        nav.classList.toggle("scrolled", window.scrollY > 24);
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    /* --- active page state for desktop and mobile navigation --- */
    var currentPage = window.location.pathname.split("/").pop().toLowerCase();
    if (!currentPage) currentPage = "index.html";
    document.querySelectorAll(".nav-links a[href], .mobile-menu a[href]").forEach(function (link) {
      var rawHref = link.getAttribute("href") || "";
      if (!rawHref || rawHref.indexOf(":") !== -1) return;
      var hashIndex = rawHref.indexOf("#");
      var targetHash = hashIndex >= 0 ? rawHref.slice(hashIndex + 1).split("?")[0].toLowerCase() : "";
      var targetPath = (hashIndex >= 0 ? rawHref.slice(0, hashIndex) : rawHref).split("?")[0];
      var targetPage = targetPath.split("/").pop().toLowerCase();
      if (!targetPage) targetPage = "index.html";
      var hashMatches = !targetHash || targetHash === window.location.hash.slice(1).toLowerCase();
      if (targetPage === currentPage && hashMatches) {
        link.setAttribute("aria-current", "page");
        link.classList.add("is-current");
      } else {
        link.removeAttribute("aria-current");
        link.classList.remove("is-current");
      }
    });
    /* --- mobile menu --- */
    var toggle = document.querySelector(".nav-toggle");
    var menu = document.getElementById("mobileMenu");
    var menuOpen = false;
    if (toggle && menu) {
      var setMenu = function (open, restoreFocus) {
        if (open === menuOpen) return;
        menuOpen = open;
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        toggle.setAttribute("aria-label", open ? "Close menu" : "Menu");
        toggle.classList.toggle("is-active", open);
        menu.classList.toggle("open", open);
        menu.hidden = !open;
        document.body.classList.toggle("menu-open", open);
        document.body.classList.toggle("nav-menu-open", open);
        emit("tnt:menuchange", { open: open });
        emit(open ? "tnt:menu-open" : "tnt:menu-close", { open: open });

        if (open) {
          window.requestAnimationFrame(function () {
            if (!menuOpen) return;
            var firstLink = menu.querySelector("a");
            if (firstLink) firstLink.focus();
          });
        } else if (restoreFocus) {
          toggle.focus();
        }
      };

      toggle.addEventListener("click", function () {
        setMenu(!menuOpen, true);
      });
      menu.querySelectorAll("a").forEach(function (link) {
        link.addEventListener("click", function () { setMenu(false, false); });
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && menuOpen && !document.body.classList.contains("contact-open")) {
          event.preventDefault();
          setMenu(false, true);
        }
      });
      document.addEventListener("click", function (event) {
        if (menuOpen && !menu.contains(event.target) && !toggle.contains(event.target)) {
          setMenu(false, false);
        }
      });
      document.addEventListener("tnt:contact-open", function () {
        if (menuOpen) setMenu(false, false);
      });
      window.addEventListener("resize", function () {
        if (window.innerWidth > 1150) setMenu(false, false);
      });
    }

    /* --- scroll reveals: content stays visible unless observation is ready --- */
    var els = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
      try {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
        root.classList.add("reveal-ready");
        els.forEach(function (el) { io.observe(el); });
      } catch (error) {
        root.classList.remove("reveal-ready");
        els.forEach(function (el) { el.classList.add("in"); });
      }
    } else {
      root.classList.remove("reveal-ready");
      els.forEach(function (el) { el.classList.add("in"); });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
