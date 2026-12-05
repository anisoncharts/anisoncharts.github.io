// Quick controls
(function () {
    var sections = ["newAnime", "ongoingAnime", "movieSongs", "specialSongs", "insertSongs"];
    var dataRequests = {};
    var latestRequest = 0;
    var activeSiteSearch = false;
    var loadingData = false;
    var filterJobs = 0;
    var loadingTimer = null;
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

    function currentSearch() {
        var selectedField = document.getElementById("searchField").value;
        var columns = {
            all: [0, 3, 4],
            anime: [0],
            artist: [4],
            song: [3]
        }[selectedField];
        return {
            query: document.getElementById("searchBox").value.trim(),
            caseSensitive: document.getElementById("siteSearchCaseSensitive").checked,
            columns: columns
        };
    }

    function updateSearchFieldIcon() {
        var selectedField = document.getElementById("searchField").value;
        var icons = {
            all: "fa-sliders",
            anime: "fa-film",
            artist: "fa-user",
            song: "fa-music"
        };
        var iconClass = icons[selectedField];
        if (!iconClass) {
            throw new Error("Unsupported search field: " + selectedField);
        }
        document.querySelector(".quick-search-field-display i").className = "fa " + iconClass;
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
                return ChartFilters.matchesSiteSearch(row, search, false) &&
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

    function seasonSourceUrl(data, seasonData) {
        var source = seasonData && data ? data.source : null;
        if (source != null && typeof source !== "string") {
            throw new Error("Invalid season source.");
        }
        return source && source.trim() ?
            "https://docs.google.com/spreadsheets/d/" + encodeURIComponent(source.trim()) + "/" : null;
    }

    function updateSeasonSource(url) {
        var container = document.getElementById("seasonSource");
        var link = container.querySelector("a");
        if (url) {
            link.href = url;
            container.hidden = false;
        } else {
            link.removeAttribute("href");
            container.hidden = true;
        }
    }

    // Loading status
    function showStatus(message) {
        var status = document.getElementById("siteSearchStatus");
        status.textContent = message;
        status.hidden = !message;
    }

    function updateLoading() {
        var loading = loadingData || filterJobs > 0;
        var indicator = document.getElementById("siteSearchLoading");
        document.getElementById("tableContainer").setAttribute("aria-busy", String(loading));
        if (!loading) {
            clearTimeout(loadingTimer);
            loadingTimer = null;
            indicator.hidden = true;
        } else if (loadingTimer === null && indicator.hidden) {
            loadingTimer = setTimeout(function () {
                loadingTimer = null;
                indicator.hidden = false;
            }, 150);
        }
    }

    function afterPaint(callback) {
        requestAnimationFrame(function () {
            setTimeout(callback, 0);
        });
    }

    window.runQuickChartWork = function (callback) {
        filterJobs += 1;
        updateLoading();
        afterPaint(function () {
            try {
                callback();
            } finally {
                filterJobs -= 1;
                updateLoading();
            }
        });
    };

    // Responsive title and control layout
    function updateTitle(year, season, search) {
        var title = search.query ? "Search" :
            year === "All" ? (season === "Year" ? "All years" : season + " (all years)") :
                season === "Year" ? String(fullYear(year)) : season + " " + fullYear(year);
        var titleElement = document.querySelector(".quick-chart-title");
        var selects = titleElement.querySelectorAll(".quick-data-selects select");
        var isSearch = !!search.query;
        if (isSearch && !titleElement.classList.contains("showing-search-results")) {
            // Preserve the intrinsic grid widths while search changes the text weight.
            var widths = Array.prototype.map.call(selects, function (select) {
                return getComputedStyle(select.parentElement).width;
            });
            Array.prototype.forEach.call(selects, function (select, index) {
                select.style.minWidth = widths[index];
            });
        }
        titleElement.querySelector("h1").textContent = title;
        titleElement.classList.toggle("showing-search-results", isSearch);
        if (!isSearch) {
            Array.prototype.forEach.call(selects, function (select) {
                select.style.removeProperty("min-width");
            });
        }
        updateTitleLayout();
    }

    function updateTitleLayout() {
        var container = document.getElementById("content");
        var title = container.querySelector(".quick-chart-title");
        var titleStyle = getComputedStyle(title);
        var toolbarWidth = document.getElementById("chartControls").getBoundingClientRect().width;
        var browseWidth = title.querySelector(".quick-data-panel").getBoundingClientRect().width;
        var gap = parseFloat(getComputedStyle(title.querySelector(".quick-data-grid")).columnGap);
        var searchMaxWidth = parseFloat(getComputedStyle(title.querySelector(".quick-search-panel")).maxWidth);
        var sourceWidth = Math.ceil(browseWidth + gap + searchMaxWidth);
        title.style.setProperty("--quick-source-width", sourceWidth + "px");
        var searchBox = document.getElementById("searchBox");
        var searchStyle = getComputedStyle(searchBox);
        titleMeasure.font = getComputedStyle(searchBox, "::placeholder").font;
        var searchMinWidth = Math.ceil(titleMeasure.measureText("Search").actualBoundingBoxRight +
            parseFloat(searchStyle.paddingLeft) + parseFloat(searchStyle.paddingRight) +
            parseFloat(searchStyle.borderLeftWidth) + parseFloat(searchStyle.borderRightWidth));
        title.style.setProperty("--quick-search-min-width", searchMinWidth + "px");
        var availableWidth = Math.max(0, title.getBoundingClientRect().width - toolbarWidth -
            parseFloat(titleStyle.paddingLeft) - parseFloat(titleStyle.paddingRight) -
            parseFloat(titleStyle.columnGap));
        title.classList.toggle("controls-stacked", availableWidth < browseWidth + gap + searchMinWidth);
        title.classList.toggle("controls-tight", availableWidth < searchMinWidth);
    }

    function updateSearchPlaceholder() {
        var input = document.getElementById("searchBox");
        var inputStyle = getComputedStyle(input);
        titleMeasure.font = getComputedStyle(input, "::placeholder").font;
        var textWidth = titleMeasure.measureText("Search all songs");
        var availableWidth = input.getBoundingClientRect().width -
            parseFloat(inputStyle.paddingLeft) - parseFloat(inputStyle.paddingRight) -
            parseFloat(inputStyle.borderLeftWidth) - parseFloat(inputStyle.borderRightWidth);
        input.placeholder = availableWidth >= Math.max(textWidth.width, textWidth.actualBoundingBoxRight) ?
            "Search all songs" : "Search";
    }

    // Chart data updates
    function reloadData(search) {
        activeSiteSearch = !!search.query;
        var year = document.getElementById("year").value;
        var season = document.getElementById("season").value;
        var isFullData = !!search.query || year === "All";
        var fileName = isFullData ? "full.json" :
            season === "Year" ? "year/" + fullYear(year) + ".json" :
                "season/" + season.toLowerCase() + "-" + fullYear(year) + ".json";
        var request = ++latestRequest;
        showStatus("");
        loadingData = true;
        updateLoading();
        loadDataFile(fileName, !isFullData).then(function (data) {
            return new Promise(function (resolve) {
                afterPaint(function () { resolve(data); });
            });
        }).then(function (data) {
            if (request !== latestRequest) {
                return;
            }
            var seasonData = !isFullData && season !== "Year";
            var unavailableColumns = isFullData ? [] :
                seasonData ? ["season", "year"] : ["year"];
            if (!data) {
                setChartData(emptyData(), unavailableColumns, seasonData, search);
                updateTitle(year, season, search);
                updateSeasonSource(null);
                showStatus("No data is available for the selected year and season.");
                return;
            }
            var results = prepareData(data, year, season, isFullData, search);
            var sourceUrl = seasonSourceUrl(data, seasonData);
            setChartData(results, unavailableColumns, seasonData, search);
            updateTitle(year, season, search);
            updateSeasonSource(sourceUrl);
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
                loadingData = false;
                updateLoading();
                document.querySelector(".quick-data-controls").style.visibility = "visible";
            }
        });
    }

    // Control initialization and events
    document.addEventListener("DOMContentLoaded", function () {
        var storage = typeof(Storage) !== "undefined" ? localStorage : {};
        var baseWidth = parseFloat(getComputedStyle(document.documentElement)
            .getPropertyValue("--content-max-width-base"));
        applyTableWidth(storage.maxTableWidth, baseWidth);
        var resizeObserver = new ResizeObserver(updateTitleLayout);
        resizeObserver.observe(document.getElementById("content"));
        resizeObserver.observe(document.getElementById("chartControls"));
        resizeObserver.observe(document.querySelector(".quick-data-selects"));
        updateTitleLayout();
        var searchInput = document.getElementById("searchBox");
        var searchResizeObserver = new ResizeObserver(updateSearchPlaceholder);
        searchResizeObserver.observe(searchInput);
        updateSearchPlaceholder();
        var searchField = document.getElementById("searchField");
        searchField.addEventListener("pointerdown", function () {
            searchField.removeAttribute("data-hover-suppressed");
            searchField.setAttribute("data-pointer-focus", "");
        });
        document.addEventListener("pointermove", function () {
            searchField.removeAttribute("data-hover-suppressed");
        });
        searchField.addEventListener("blur", function () {
            searchField.removeAttribute("data-pointer-focus");
        });
        document.addEventListener("keydown", function () {
            searchField.removeAttribute("data-pointer-focus");
        });
        searchField.addEventListener("keyup", function () {
            searchField.removeAttribute("data-pointer-focus");
            searchField.removeAttribute("data-hover-suppressed");
        });
        searchField.addEventListener("change", function () {
            // A native dropdown can leave :hover stale until the pointer moves.
            searchField.setAttribute("data-hover-suppressed", "");
            updateSearchFieldIcon();
            var search = currentSearch();
            if (search.query) {
                reloadData(search);
            }
        });
        updateSearchFieldIcon();
        document.getElementById("siteSearchCaseSensitive").addEventListener("change", function () {
            var search = currentSearch();
            if (search.query) {
                reloadData(search);
            }
        });
        var searchForm = document.getElementById("searchForm");
        searchForm.addEventListener("submit", function (event) {
            event.preventDefault();
            reloadData(currentSearch());
        });
        function resetEmptySearch() {
            if (!searchInput.value && activeSiteSearch) {
                reloadData(currentSearch());
            }
        }
        searchInput.addEventListener("blur", resetEmptySearch);
        ["year", "season"].forEach(function (id) {
            document.getElementById(id).addEventListener("change", function () {
                if (id === "year" && this.value === "All") {
                    document.getElementById("season").value = "Year";
                }
                searchInput.value = "";
                updateMatchFiltersVisibility();
                reloadData(currentSearch());
            });
        });
        reloadData(currentSearch());
    });
})();
