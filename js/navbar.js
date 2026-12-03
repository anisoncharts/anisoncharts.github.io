// Theme preference
var darkModePreference = null;
var darkModeMedia = window.matchMedia("(prefers-color-scheme: dark)");

function isDarkReaderActive() {
  return document.documentElement.hasAttribute("data-darkreader-mode");
}

function isDarkMode() {
  if (darkModePreference !== null) {
      return darkModePreference;
  }
  return isDarkReaderActive() ?
      document.documentElement.getAttribute("data-darkreader-scheme") !== "dimmed" :
      darkModeMedia.matches;
}

function updateDarkMode() {
  var enabled = isDarkMode();
  var useSiteTheme = enabled && (darkModePreference !== null || !isDarkReaderActive());
  document.documentElement.classList.toggle("dark-mode", useSiteTheme);

  var lock = document.getElementById("site-darkreader-lock");
  if (darkModePreference !== null && !lock) {
      lock = document.createElement("meta");
      lock.id = "site-darkreader-lock";
      lock.name = "darkreader-lock";
      document.head.appendChild(lock);
  } else if (darkModePreference === null && lock) {
      lock.remove();
  }

  var checkbox = document.getElementById("darkMode");
  if (checkbox) {
      checkbox.checked = enabled;
  }
}

function setDarkMode(enabled) {
  darkModePreference = enabled;
  updateDarkMode();
}

function showThemeError(message) {
  function show() {
      var status = document.getElementById("themeStatus");
      status.textContent = message;
      status.hidden = false;
  }
  if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", show, { once: true });
  } else {
      show();
  }
}

try {
  var savedDarkMode = localStorage.getItem("darkMode");
  if (savedDarkMode === "true" || savedDarkMode === "false") {
      darkModePreference = savedDarkMode === "true";
  }
} catch (error) {
  showThemeError("Could not load your saved dark mode setting. Your browser or extension preference is being used.");
}
updateDarkMode();
darkModeMedia.addEventListener("change", updateDarkMode);
new MutationObserver(updateDarkMode).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-darkreader-mode", "data-darkreader-scheme"]
});

// Responsive navigation layout
function fitTopNav() {
  var nav = document.getElementById("topnav");
  if (!nav) {
      return;
  }

  var container = nav.querySelector(".topnav-container");
  var heading = nav.querySelector(".topnav-heading");
  var icon = nav.querySelector(".topnav-container > .icon");
  var dropdown = nav.querySelector(".topnav-dropdown");
  var seasonGroup = nav.querySelector(".topnav-centered");
  if (!container || !heading || !icon || !dropdown || !seasonGroup) {
      return;
  }

  var seasonLinks = Array.prototype.slice.call(nav.querySelectorAll(".topnav-centered > a"));
  var secondaryLinks = Array.prototype.slice.call(nav.querySelectorAll(".topnav-right > a:not(.icon)"));
  var navLinks = seasonLinks.concat(secondaryLinks);
  var wasResponsive = nav.classList.contains("responsive");
  var availableWidth = container.clientWidth;

  nav.classList.remove("responsive", "compact");
  navLinks.forEach(function(link) {
      link.classList.remove("nav-hidden");
  });

  function linksWidth(links) {
      return links.reduce(function(width, link) {
          return width + (link.classList.contains("nav-hidden") ? 0 : link.getBoundingClientRect().width);
      }, 0);
  }

  function linksFit() {
      var headingWidth = heading.getBoundingClientRect().width;
      var seasonWidth = linksWidth(seasonLinks);
      var rightWidth = linksWidth(secondaryLinks);
      if (nav.classList.contains("compact")) {
          rightWidth += icon.getBoundingClientRect().width;
      }
      return headingWidth + seasonWidth + rightWidth <= availableWidth;
  }

  if (!linksFit()) {
      nav.classList.add("compact");

      for (var i = 0; i < secondaryLinks.length && !linksFit(); i++) {
          secondaryLinks[i].classList.add("nav-hidden");
      }

      if (!linksFit()) {
          seasonLinks.forEach(function(link) {
              link.classList.add("nav-hidden");
          });
      }

      if (wasResponsive) {
          nav.classList.add("responsive");
      }
  }

  dropdown.innerHTML = "";
  navLinks.forEach(function(link) {
      if (link.classList.contains("nav-hidden")) {
          var menuLink = link.cloneNode(true);
          menuLink.classList.remove("nav-hidden");
          dropdown.appendChild(menuLink);
      }
  });
}

// Navigation toggle and initialization
function collapseTopNav() {
  var nav = document.getElementById("topnav");
  nav.classList.toggle("responsive");
}

function initializeTopNav() {
  var topnavContainer = document.querySelector("#topnav .topnav-container");
  if (!topnavContainer) {
      return;
  }

  fitTopNav();
  window.addEventListener("load", fitTopNav);

  if (typeof ResizeObserver !== "undefined") {
      var lastTopnavWidth = topnavContainer.clientWidth;
      var topnavResizeObserver = new ResizeObserver(function() {
          var width = topnavContainer.clientWidth;
          if (width !== lastTopnavWidth) {
              lastTopnavWidth = width;
              fitTopNav();
          }
      });
      topnavResizeObserver.observe(topnavContainer);
  } else {
      window.addEventListener("resize", fitTopNav);
  }
}
