// Quick controls
(function () {
    var sections = ["newAnime", "ongoingAnime", "movieSongs", "specialSongs", "insertSongs"];
    var dataRequests = {};
    var latestRequest = 0;
    var activeSiteSearch = false;
    var loadingTimer;
    var titleMeasure = document.createElement("canvas").getContext("2d");

    // Data loading and site-wide search
    function loadDataFile(fileName, allowMissing) {
        var url = document.querySelector(".quick-data-controls").dataset.directory + fileName;
        if (!dataRequests[url]) {
            dataRequests[url] = fetch(url).then(function (response) {
                if (response.status === 404 && allowMissing) {
                    return null;
                }
                if (!response.ok) {
                    throw new Error("Failed to load " + fileName + ": " + response.status);
                }
                return response.json();
            }).catch(function (error) {
                delete dataRequests[url];
                throw error;
            });
        }
        return dataRequests[url];
    }

    function fullYear(year) {
        var yearNumber = Number(year);
        return yearNumber < 50 ? yearNumber + 2000 : yearNumber + 1900;
    }

    function matchesSiteSearch(row, search) {
        if (!search.query) {
            return true;
        }
        var term = search.query.toLowerCase();
        return search.columns.some(function (column) {
            var value = String(row[column] == null ? "" : row[column]).toLowerCase();
            if (search.exact) {
                return value === term;
            }
            return value.indexOf(term) >= 0 || (column === 4 &&
                term.split(/\s+/).every(function (word) {
                    return value.indexOf(word) >= 0;
                }));
        });
    }

    function currentSearch() {
        var columns = [];
        if (document.getElementById("searchAnime").checked) columns.push(0);
        if (document.getElementById("searchTitle").checked) columns.push(3);
        if (document.getElementById("searchArtist").checked) columns.push(4);
        return {
            query: document.getElementById("searchBox").value.trim(),
            exact: document.getElementById("siteSearchExact").checked,
            columns: columns
        };
    }

    function prepareData(data, year, season, isFullData, search) {
        var result = {};
        sections.forEach(function (section) {
            if (!data || !Array.isArray(data[section])) {
                throw new Error("Invalid data for " + section);
            }
            result[section] = data[section].filter(function (row) {
                if (!Array.isArray(row) || row.length < (isFullData ? 7 : 5)) {
                    throw new Error("Invalid row in " + section);
                }
                return matchesSiteSearch(row, search) &&
                    (search.query || year !== "All" || season === "Year" ||
                        ChartFilters.getSeasonKey(row) === season.toLowerCase());
            }).map(function (row) {
                if (isFullData || season !== "Year") {
                    return row;
                }
                return row.slice(0, 5).concat([
                    String(year),
                    row[5]
                ]);
            });
        });
        return result;
    }

    function emptyData() {
        var data = {};
        sections.forEach(function (section) {
            data[section] = [];
        });
        return data;
    }

    // Loading status
    function showStatus(message) {
        var status = document.getElementById("siteSearchStatus");
        status.textContent = message;
        status.hidden = !message;
    }

    function setLoading(loading) {
        clearTimeout(loadingTimer);
        document.getElementById("tableContainer").setAttribute("aria-busy", String(loading));
        if (loading) {
            loadingTimer = setTimeout(function () {
                document.getElementById("siteSearchLoading").hidden = false;
            }, 150);
        } else {
            document.getElementById("siteSearchLoading").hidden = true;
        }
    }

    // Responsive title and control layout
    function updateTitle(year, season, search) {
        var title = search.query ? "Search" :
            year === "All" ? (season === "Year" ? "All years" : season + " (all years)") :
                season === "Year" ? String(fullYear(year)) : season + " " + fullYear(year);
        document.querySelector(".chart-title h1").textContent = title;
        updateTitleLayout();
    }

    function updateTitleLayout() {
        var container = document.getElementById("content");
        var title = container.querySelector(".quick-chart-title");
        var heading = title.querySelector("h1");
        var headingStyle = getComputedStyle(heading);
        titleMeasure.font = headingStyle.font;
        var headingWidth = titleMeasure.measureText(heading.textContent).width +
            parseFloat(headingStyle.marginLeft) + parseFloat(headingStyle.marginRight);
        var toolbarWidth = document.getElementById("chartControls").getBoundingClientRect().width;
        var titleStyle = getComputedStyle(title);
        var sourceWidth = parseFloat(titleStyle.getPropertyValue("--quick-source-width"));
        var browseWidth = parseFloat(titleStyle.getPropertyValue("--quick-browse-width"));
        var browseMinWidth = parseFloat(titleStyle.getPropertyValue("--quick-browse-min-width"));
        var gap = parseFloat(getComputedStyle(title.querySelector(".quick-data-grid")).columnGap);
        var contentBounds = container.getBoundingClientRect();
        var nav = document.getElementById("myTopnav");
        var navBounds = nav.querySelector(".topnav-centered").getBoundingClientRect();
        var seasonsHidden = !!nav.querySelector(".topnav-centered > .nav-hidden");
        var animeHidden = !!nav.querySelector('.topnav-right a[href$="/anime/"].nav-hidden');
        var preferredCenter = seasonsHidden || animeHidden ?
            (contentBounds.left + headingWidth + contentBounds.right - toolbarWidth) / 2 :
            (navBounds.left + navBounds.right) / 2;
        var availableWidth = contentBounds.width - headingWidth - toolbarWidth - 8;
        var inlineWidth = Math.max(browseMinWidth + gap + 48, Math.min(sourceWidth, availableWidth));
        var leftLimit = contentBounds.left + headingWidth + 4 + inlineWidth / 2;
        var rightLimit = contentBounds.right - toolbarWidth - 4 - inlineWidth / 2;
        var inlineCenter = leftLimit <= rightLimit ?
            Math.max(leftLimit, Math.min(preferredCenter, rightLimit)) : preferredCenter;
        title.style.setProperty("--quick-source-start", (inlineCenter - inlineWidth / 2 - contentBounds.left) + "px");
        title.style.setProperty("--quick-inline-source-width", inlineWidth + "px");
        title.classList.toggle("controls-stacked", seasonsHidden && availableWidth < browseWidth + gap + 48);
    }

    // Chart data updates
    function reloadData(search) {
        activeSiteSearch = !!search.query;
        var year = document.getElementById("year").value;
        var season = document.getElementById("season").value;
        var isFullData = !!search.query || year === "All";
        var fileName = isFullData ? "full.json" :
            season === "Year" ? fullYear(year) + ".json" :
                season.toLowerCase() + "-" + fullYear(year) + ".json";
        var request = ++latestRequest;
        showStatus("");
        setLoading(true);
        loadDataFile(fileName, !isFullData).then(function (data) {
            if (request !== latestRequest) {
                return;
            }
            var seasonData = !isFullData && season !== "Year";
            var unavailableColumns = isFullData ? [] :
                seasonData ? ["season", "year"] : ["year"];
            if (!data) {
                setChartData(emptyData(), unavailableColumns, seasonData);
                updateTitle(year, season, search);
                showStatus("No data is available for the selected year and season.");
                return;
            }
            var results = prepareData(data, year, season, isFullData, search);
            setChartData(results, unavailableColumns, seasonData);
            updateTitle(year, season, search);
            var hasResults = sections.some(function (section) {
                return results[section].length > 0;
            });
            showStatus(search.query && !hasResults ?
                "No songs found. Try a different search or adjust your search options." : "");
        }).catch(function (error) {
            if (request !== latestRequest) {
                return;
            }
            console.error(error);
            showStatus("Could not load data. Previous results, if any, are still shown.");
        }).finally(function () {
            if (request === latestRequest) {
                setLoading(false);
            }
        });
    }

    // Control initialization and events
    window.addEventListener("load", function () {
        var resizeObserver = new ResizeObserver(updateTitleLayout);
        resizeObserver.observe(document.getElementById("content"));
        resizeObserver.observe(document.getElementById("chartControls"));
        resizeObserver.observe(document.querySelector(".topnav-centered"));
        resizeObserver.observe(document.querySelector(".topnav-container"));
        new MutationObserver(updateTitleLayout).observe(document.getElementById("myTopnav"), {
            attributes: true,
            subtree: true,
            attributeFilter: ["class"]
        });
        updateTitleLayout();
        document.getElementById("siteSearchExact").checked =
            typeof Storage !== "undefined" && localStorage.getItem("exactMatch") === "true";
        var options = document.getElementById("siteSearchOptions");
        var optionsToggle = document.getElementById("siteSearchOptionsToggle");
        var optionsContainer = optionsToggle.parentElement;
        var searchInput = document.getElementById("searchBox");
        function setOptionsOpen(open) {
            options.hidden = !open;
            optionsToggle.setAttribute("aria-expanded", String(open));
        }
        optionsToggle.addEventListener("click", function () {
            setOptionsOpen(options.hidden);
        });
        function closeOptionsOutside(event) {
            if (!optionsContainer.contains(event.target)) {
                setOptionsOpen(false);
            }
        }
        document.addEventListener("click", closeOptionsOutside);
        document.addEventListener("focusin", closeOptionsOutside);
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !options.hidden) {
                setOptionsOpen(false);
                optionsToggle.focus();
            }
        });
        document.getElementById("searchForm").addEventListener("submit", function (event) {
            event.preventDefault();
            reloadData(currentSearch());
        });
        searchInput.addEventListener("input", function () {
            if (!searchInput.value && activeSiteSearch) {
                reloadData(currentSearch());
            }
        });
        ["year", "season"].forEach(function (id) {
            document.getElementById(id).addEventListener("change", function () {
                if (id === "year" && this.value === "All") {
                    document.getElementById("season").value = "Year";
                }
                searchInput.value = "";
                reloadData(currentSearch());
            });
        });
        reloadData(currentSearch());
    });
})();
