// Chart filter logic
var ChartFilters = (function () {
    var typeOptions = ["OP", "ED", "TM", "IN"];
    var sectionOptions = [
        "newAnime",
        "ongoingAnime",
        "movieSongs",
        "specialSongs",
        "insertSongs"
    ];
    var columnOrder = ["anime", "episode", "type", "artist", "song", "season", "year"];
    var seasonGroups = [
        { key: "winter", label: "Winter", codes: [1, 5] },
        { key: "spring", label: "Spring", codes: [2] },
        { key: "summer", label: "Summer", codes: [3] },
        { key: "fall", label: "Fall", codes: [4] }
    ];
    var seasonKeys = ["winter", "spring", "summer", "fall", "unknown"];
    // Saved settings and table widths
    function validSort(value) {
        return [
            "anime",
            "episode",
            "type",
            "artist",
            "song",
            "season",
            "year",
            "songArtist"
        ].indexOf(value) >= 0;
    }

    function loadSettings(storage, tableWidthBase) {
        storage = storage || {};
        var storedColumns = storage.visibleColumns;
        var columns = null;
        if (storedColumns) {
            try {
                var parsedColumns = JSON.parse(storedColumns);
                if (Array.isArray(parsedColumns)) {
                    columns = {
                        visible: columnOrder.filter(function (column) {
                            return column !== "episode" &&
                                parsedColumns.indexOf(column) >= 0;
                        }),
                        episode: parsedColumns.indexOf("episode") >= 0
                    };
                } else if (parsedColumns && Array.isArray(parsedColumns.visible)) {
                    columns = {
                        visible: columnOrder.filter(function (column) {
                            return column !== "episode" &&
                                parsedColumns.visible.indexOf(column) >= 0;
                        }),
                        episode: parsedColumns.episode === null ? null :
                            parsedColumns.episode === true
                    };
                }
            } catch (error) {
                if (typeof console !== "undefined" && console.error) {
                    console.error("Ignoring invalid saved table columns.", error);
                }
                columns = null;
            }
        }

        var sortColumn = validSort(storage.defaultSortColumn) ?
            storage.defaultSortColumn : "anime";
        var sortDirection = storage.defaultSortDirection === "desc" ? "desc" : "asc";
        return {
            style: storage.displayType === "simple" ? "simple" : "normal",
            alternateRows: storage.alternateRows !== "false",
            pageMatchFilter: ["word", "smart", "exact"].indexOf(storage.pageMatchFilter) >= 0 ?
                storage.pageMatchFilter : "smart",
            searchMatchFilter: ["loose", "word", "smart", "exact"].indexOf(storage.searchMatchFilter) >= 0 ?
                storage.searchMatchFilter : "loose",
            combineAnimeEpisodeType: storage.combineAnimeEpisodeType === "true",
            combineSongArtist: storage.combineSongArtist === "true",
            columns: columns,
            defaultSort: {
                column: sortColumn,
                direction: sortDirection
            },
            seasons: null,
            explicitlyUncheckedSeasons: [],
            yearRange: null,
            maxTableWidth: normalizeTableWidth(storage.maxTableWidth, tableWidthBase)
        };
    }

    function normalizeTableWidth(value, tableWidthBase) {
        if (!isFinite(tableWidthBase) || tableWidthBase <= 0) {
            throw new Error("Invalid base table width: " + tableWidthBase);
        }
        var tableWidthMin = tableWidthBase * 0.5;
        var tableWidthMax = tableWidthBase * 2;
        var tableWidthStep = tableWidthBase * 0.05;
        if (value == null || String(value).trim() === "") {
            return tableWidthBase;
        }
        var width = Number(value);
        if (!isFinite(width)) {
            return tableWidthBase;
        }
        if (width < tableWidthMin) {
            width = Math.max(50, Math.min(200, width)) * tableWidthBase / 100;
        }
        width = Math.max(tableWidthMin, Math.min(tableWidthMax, width));
        return tableWidthMin +
            Math.round((width - tableWidthMin) / tableWidthStep) * tableWidthStep;
    }

    function getTableWidthFromPercent(value, tableWidthBase) {
        var percent = Number(value);
        return isFinite(percent) ?
            normalizeTableWidth(percent * tableWidthBase / 100, tableWidthBase) :
            normalizeTableWidth(tableWidthBase, tableWidthBase);
    }

    function getTableWidthPercent(value, tableWidthBase) {
        return Math.round(normalizeTableWidth(value, tableWidthBase) * 100 / tableWidthBase);
    }

    function saveSetting(storage, key, value) {
        storage[key] = value;
    }

    // Data and date metadata
    function collectRows(dataBySection) {
        var rows = [];
        Object.keys(dataBySection || {}).forEach(function (section) {
            if (Array.isArray(dataBySection[section])) {
                rows = rows.concat(dataBySection[section]);
            }
        });
        return rows;
    }

    function hasSeasonMetadata(rows) {
        return (rows || []).some(function (row) {
            return seasonCode(row) !== null;
        });
    }

    function hasYearMetadata(rows) {
        return (rows || []).some(function (row) {
            return getYearValue(row) !== null;
        });
    }

    function normalizeYear(value) {
        if (value == null || !/^\d{2,4}$/.test(String(value).trim())) {
            return null;
        }
        var text = String(value).trim();
        var year = Number(text);
        if (text.length === 2) {
            year += year < 50 ? 2000 : 1900;
        }
        return year;
    }

    function getYearRange(rows) {
        var years = [];
        (rows || []).forEach(function (row) {
            var year = getYearValue(row);
            if (year !== null) {
                years.push(year);
            }
        });
        if (years.length === 0) {
            return null;
        }
        return {
            min: Math.min.apply(Math, years),
            max: Math.max.apply(Math, years)
        };
    }

    function getYearValue(row) {
        return Array.isArray(row) && row.length > 5 ? normalizeYear(row[5]) : null;
    }

    function yearRowWithMetadata(row, year) {
        if (!Array.isArray(row) || row.length < 5 || row.length > 7) {
            throw new Error("Invalid year data row.");
        }
        var season = row.length > 5 ? row[row.length - 1] : null;
        if (row.length === 6 && typeof season === "string" && /^https?:\/\//i.test(season)) {
            season = null;
        }
        if (season != null && [1, 2, 3, 4, 5, 6].indexOf(Number(season)) < 0) {
            throw new Error("Invalid season in year data row.");
        }
        return row.slice(0, 5).concat([String(year), season]);
    }

    function getSeasonValue(row) {
        var code = seasonCode(row);
        if (code === 6) {
            return "Unknown";
        }
        var year = getYearValue(row);
        if (year === null || code === null) {
            return null;
        }
        if (code === 5) {
            return "Winter " + (year + 1);
        }
        var season = seasonGroups.filter(function (item) {
            return item.codes.indexOf(code) >= 0;
        })[0];
        return season ? season.label + " " + year : null;
    }

    function getSeasonSortValue(row) {
        var code = seasonCode(row);
        var year = getYearValue(row);
        if (code === null || code === 6 || year === null) {
            return null;
        }
        return code === 5 ? (year + 1) * 10 + 1 : year * 10 + code;
    }

    function isYearRangeLocked(range) {
        return !range || range.min === range.max;
    }

    function getYearRangeLabel(range) {
        return range.min === range.max ? String(range.min) :
            range.min + " - " + range.max;
    }

    function isYearRangeCollapsed(range) {
        return range.min === range.max;
    }

    function getOverlappingYearHandle(range, direction) {
        if (!isYearRangeCollapsed(range) || range.fullMin === range.fullMax || !direction) {
            return null;
        }
        return direction < 0 ? "min" : "max";
    }

    function updateYearRangeHandle(range, handle, value) {
        if (handle !== "min" && handle !== "max") {
            throw new Error("Unsupported year range handle: " + handle);
        }

        var boundedValue = Math.max(
            range.fullMin,
            Math.min(range.fullMax, Math.round(Number(value)))
        );
        if (handle === "min") {
            return {
                min: Math.min(boundedValue, range.max),
                max: range.max,
                fullMin: range.fullMin,
                fullMax: range.fullMax
            };
        }
        return {
            min: range.min,
            max: Math.max(boundedValue, range.min),
            fullMin: range.fullMin,
            fullMax: range.fullMax
        };
    }

    function getYearRangeTrack(range) {
        var span = range.fullMax - range.fullMin;
        if (span <= 0) {
            return { start: 0, end: 100 };
        }
        return {
            start: ((range.min - range.fullMin) / span) * 100,
            end: ((range.max - range.fullMin) / span) * 100
        };
    }

    function getYearRangeForPage(pageRange, savedRange) {
        if (!pageRange) {
            return null;
        }
        if (!savedRange) {
            return {
                min: pageRange.min,
                max: pageRange.max,
                fullMin: pageRange.min,
                fullMax: pageRange.max
            };
        }

        var min = Math.max(pageRange.min, savedRange.min);
        var max = Math.min(pageRange.max, savedRange.max);
        if (min > max) {
            min = max = savedRange.max < pageRange.min ? pageRange.min : pageRange.max;
        }
        return {
            min: min,
            max: max,
            fullMin: pageRange.min,
            fullMax: pageRange.max
        };
    }

    // Season options
    function seasonCode(row) {
        var code = Array.isArray(row) && row.length > 6 ? Number(row[6]) : NaN;
        return [1, 2, 3, 4, 5, 6].indexOf(code) >= 0 ? code : null;
    }

    function getSeasonKey(row) {
        var code = seasonCode(row);
        if (code === 6) {
            return "unknown";
        }
        var season = seasonGroups.filter(function (item) {
            return item.codes.indexOf(code) >= 0;
        })[0];
        return season ? season.key : null;
    }

    function getSeasonOptions(rows) {
        var codes = (rows || []).map(seasonCode);
        var options = seasonGroups.map(function (season) {
            var available = season.codes.some(function (code) {
                return codes.indexOf(code) >= 0;
            });
            return {
                key: season.key,
                label: season.label,
                codes: season.codes.slice(),
                disabled: !available,
                checked: available
            };
        });
        if (codes.indexOf(6) >= 0) {
            options.push({
                key: "unknown",
                label: "Unknown",
                codes: [6],
                disabled: false,
                checked: true
            });
        }
        return options;
    }

    function getSeasonSelection(options, savedSelection) {
        if (Array.isArray(savedSelection)) {
            return seasonKeys.filter(function (season) {
                return savedSelection.indexOf(season) >= 0;
            });
        }
        return options.filter(function (season) {
            return season.checked;
        }).map(function (season) {
            return season.key;
        });
    }

    // Column selection and sizing
    function getDefaultColumns(tableName) {
        var defaults = ["anime", "type", "artist", "song"];
        if (supportsEpisodeColumn(tableName)) {
            defaults.splice(1, 0, "episode");
        }
        return defaults;
    }

    function supportsEpisodeColumn(tableName) {
        return tableName === "episode" || tableName === "insert";
    }

    function getVisibleColumns(tableName, savedColumns, availableColumns) {
        availableColumns = availableColumns || columnOrder;
        function isAvailable(column) {
            return availableColumns.indexOf(column) >= 0;
        }
        if (Array.isArray(savedColumns)) {
            return columnOrder.filter(function (column) {
                return (column !== "episode" || supportsEpisodeColumn(tableName)) &&
                    isAvailable(column) &&
                    savedColumns.indexOf(column) >= 0;
            });
        }
        if (savedColumns && Array.isArray(savedColumns.visible)) {
            return columnOrder.filter(function (column) {
                if (column === "episode" && !supportsEpisodeColumn(tableName)) {
                    return false;
                }
                if (!isAvailable(column)) {
                    return false;
                }
                if (column === "episode" && savedColumns.episode === null) {
                    return getDefaultColumns(tableName).indexOf(column) >= 0;
                }
                return column === "episode" ?
                    savedColumns.episode === true :
                    savedColumns.visible.indexOf(column) >= 0;
            });
        }
        return getDefaultColumns(tableName);
    }

    function getCombinedColumns(columns, combineAnimeEpisodeType, combineSongArtist) {
        var combined = [];
        columnOrder.forEach(function (column) {
            if (combineAnimeEpisodeType && column === "anime") {
                if (columns.indexOf("anime") >= 0) {
                    combined.push("animeEpisodeType");
                }
                return;
            }
            if (
                combineAnimeEpisodeType &&
                (column === "episode" || column === "type")
            ) {
                return;
            }
            if (combineSongArtist && column === "artist") {
                if (columns.indexOf("song") >= 0) {
                    combined.push("songArtist");
                }
                return;
            }
            if (combineSongArtist && column === "song") {
                return;
            }
            if (columns.indexOf(column) >= 0) {
                combined.push(column);
            }
        });
        return combined;
    }

    function shouldShowColumnSettings(style) {
        return style === "normal";
    }

    function getColumnWidthScale(baseWidth, extraWidth) {
        return baseWidth > 0 ?
            Math.max(0, (baseWidth - extraWidth) / baseWidth) : 1;
    }

    function getColumnBaseWidths(tableName, columns, defaults) {
        var hasEpisodeColumn = supportsEpisodeColumn(tableName) &&
            columns.indexOf("episode") >= 0;
        return {
            anime: hasEpisodeColumn ? defaults.animeWithEpisode : defaults.anime,
            artist: defaults.artist,
            song: defaults.song
        };
    }

    // Filter availability and matching
    function supportsExactMatch(pathname) {
        return /\/(anime|artist)\//i.test(pathname || "");
    }

    function getAvailableSections(dataBySection, filters) {
        return sectionOptions.filter(function (section) {
            return dataBySection &&
                Array.isArray(dataBySection[section]) &&
                dataBySection[section].length > 0 &&
                (!filters || filterRows(dataBySection[section], filters).length > 0);
        });
    }

    function getEnabledSections(dataBySection, selectedSections) {
        selectedSections = selectedSections || [];
        return getAvailableSections(dataBySection).filter(function (section) {
            return selectedSections.indexOf(section) >= 0;
        });
    }

    function getRowsForSections(dataBySection, selectedSections) {
        var rows = [];
        getEnabledSections(dataBySection, selectedSections).forEach(function (section) {
            rows = rows.concat(dataBySection[section]);
        });
        return rows;
    }

    function getAvailableTypes(rows) {
        return typeOptions.filter(function (type) {
            return (rows || []).some(function (row) {
                return row[2] === type;
            });
        });
    }

    function shouldShowFilterOption(available, checked, explicitlyUnchecked) {
        return available || (!checked && explicitlyUnchecked);
    }

    function getFilteredYearRange(dataBySection, selectedSections, filters) {
        filters = filters || {};
        return getYearRange(filterRows(getRowsForSections(dataBySection, selectedSections), {
            types: filters.types,
            query: filters.query,
            exactMatch: filters.exactMatch,
            smartMatch: filters.smartMatch,
            fullWordMatch: filters.fullWordMatch,
            exactTitle: filters.exactTitle,
            exactSearch: filters.exactSearch,
            seasons: filters.seasons
        }));
    }

    function matchesSearch(row, term) {
        if (!term) {
            return true;
        }
        function includes(value) {
            return value != null && String(value).toLowerCase().indexOf(term) >= 0;
        }
        return includes(row[0]) || includes(row[3]) || includes(row[4]) ||
            includes(getSeasonValue(row)) || includes(getYearValue(row));
    }

    function matchesSeason(row, selectedSeasons) {
        if (selectedSeasons == null) {
            return true;
        }
        var season = getSeasonKey(row);
        if (season == null) {
            return true;
        }
        return selectedSeasons.indexOf(season) >= 0;
    }

    function matchesArtistSearch(value, term) {
        var separators = /[,/&+・×()[\]:~-]|(?<![\p{L}\p{N}])(?:(?:feat(?:uring)?|ft)\.|(?:a\.k\.a\.?|inspi'|n'|(?:re-?mix(?:ed)?|mix(?:ed)?)\s+by|(?:feat(?:uring)?|ft|with|meets|loves|hugs|vs|and|w|from|to|adding|presents?|prod|produced\s+by|aka|by|starring|edition|y|wants|ex)\.?)(?![\p{L}\p{N}]))/giu;
        var starts = [0];
        var ends = [value.length];
        var separator;
        while ((separator = separators.exec(value)) !== null) {
            ends.push(separator.index);
            starts.push(separators.lastIndex);
        }

        var fictionJunction = /(?<![\p{L}\p{N}])fictionjunction(?=\s)/giu;
        while (fictionJunction.exec(value) !== null) {
            starts.push(fictionJunction.lastIndex);
            ends.push(fictionJunction.lastIndex);
        }

        var index = value.indexOf(term);
        while (index >= 0) {
            var end = index + term.length;
            if (starts.some(function (start) {
                return start <= index && !value.slice(start, index).trim();
            }) && ends.some(function (boundary) {
                return boundary >= end && !value.slice(end, boundary).trim();
            })) {
                return true;
            }
            index = value.indexOf(term, index + 1);
        }
        return false;
    }

    function matchesSiteSearch(row, search, exact, smart, fullWord) {
        if (!search || !search.query) {
            return true;
        }
        var term = search.caseSensitive ? search.query : search.query.toLowerCase();
        return search.columns.some(function (column) {
            var value = String(row[column] == null ? "" : row[column]);
            if (!search.caseSensitive) {
                value = value.toLowerCase();
            }
            if (exact) {
                return value === term;
            }
            if (smart || fullWord) {
                if (smart && column === 4) {
                    return matchesArtistSearch(value, term);
                }
                var index = value.indexOf(term);
                while (index >= 0) {
                    if (!/(?:\p{L}|\p{N})$/u.test(value.slice(0, index)) &&
                        !/^(?:\p{L}|\p{N})/u.test(value.slice(index + term.length))) {
                        return true;
                    }
                    index = value.indexOf(term, index + 1);
                }
                return false;
            }
            return value.indexOf(term) >= 0 || (column === 4 &&
                term.split(/\s+/).every(function (word) {
                    return value.indexOf(word) >= 0;
                }));
        });
    }

    function filterRows(rows, filters) {
        filters = filters || {};
        var selectedTypes = filters.types || typeOptions;
        var allStandardTypes = typeOptions.every(function (type) {
            return selectedTypes.indexOf(type) >= 0;
        });
        var range = filters.yearRange;
        var term = filters.query ? String(filters.query).trim().toLowerCase() : "";

        return (rows || []).filter(function (row) {
            if (!allStandardTypes && selectedTypes.indexOf(row[2]) < 0) {
                return false;
            }

            if (filters.exactMatch) {
                if (filters.exactSearch && !matchesSiteSearch(row, filters.exactSearch, true)) {
                    return false;
                }
                if (!filters.exactSearch && filters.exactTitle &&
                    row[0] !== filters.exactTitle && row[4] !== filters.exactTitle) {
                    return false;
                }
            }

            if ((filters.smartMatch || filters.fullWordMatch) && filters.exactSearch &&
                !matchesSiteSearch(row, filters.exactSearch, false,
                    filters.smartMatch, filters.fullWordMatch)) {
                return false;
            }

            if (!matchesSearch(row, term)) {
                return false;
            }

            if (range && row.length > 5) {
                var year = normalizeYear(row[5]);
                var isFullRange = year === null &&
                    range.min === range.fullMin &&
                    range.max === range.fullMax;
                if (!isFullRange && (year === null || year < range.min || year > range.max)) {
                    return false;
                }
            }

            return matchesSeason(row, filters.seasons);
        });
    }

    return {
        columnOrder: columnOrder.slice(),
        getDefaultColumns: getDefaultColumns,
        getAvailableSections: getAvailableSections,
        getEnabledSections: getEnabledSections,
        getRowsForSections: getRowsForSections,
        getAvailableTypes: getAvailableTypes,
        shouldShowFilterOption: shouldShowFilterOption,
        getFilteredYearRange: getFilteredYearRange,
        hasSeasonMetadata: hasSeasonMetadata,
        hasYearMetadata: hasYearMetadata,
        getYearValue: getYearValue,
        yearRowWithMetadata: yearRowWithMetadata,
        getSeasonValue: getSeasonValue,
        getSeasonSortValue: getSeasonSortValue,
        getOverlappingYearHandle: getOverlappingYearHandle,
        isYearRangeCollapsed: isYearRangeCollapsed,
        isYearRangeLocked: isYearRangeLocked,
        getYearRangeLabel: getYearRangeLabel,
        getSeasonOptions: getSeasonOptions,
        getSeasonKey: getSeasonKey,
        getSeasonSelection: getSeasonSelection,
        getYearRangeForPage: getYearRangeForPage,
        getVisibleColumns: getVisibleColumns,
        getCombinedColumns: getCombinedColumns,
        getColumnWidthScale: getColumnWidthScale,
        getColumnBaseWidths: getColumnBaseWidths,
        normalizeTableWidth: normalizeTableWidth,
        getTableWidthFromPercent: getTableWidthFromPercent,
        getTableWidthPercent: getTableWidthPercent,
        getYearRange: getYearRange,
        getYearRangeTrack: getYearRangeTrack,
        loadSettings: loadSettings,
        normalizeYear: normalizeYear,
        collectRows: collectRows,
        filterRows: filterRows,
        matchesSiteSearch: matchesSiteSearch,
        saveSetting: saveSetting,
        shouldShowColumnSettings: shouldShowColumnSettings,
        supportsExactMatch: supportsExactMatch,
        updateYearRangeHandle: updateYearRangeHandle,
        sectionOptions: sectionOptions.slice(),
        typeOptions: typeOptions.slice()
    };
})();

if (typeof module !== "undefined" && module.exports) {
    module.exports = ChartFilters;
}

// Chart page state
var dict = {'newAnime': 'anime', 'ongoingAnime': 'ongoing', 'movieSongs': 'movie', 'specialSongs': 'episode', 'insertSongs': 'insert'}
var revDict = {'anime': 'newAnime', 'ongoing': 'ongoingAnime', 'movie': 'movieSongs', 'episode': 'specialSongs', 'insert': 'insertSongs'}
var tableSortStates;
var tablesUsingDefaultSortFallback = new Set();
var filterSettings;
var pageFilterData = {};
var pageHasSeasonMetadata = false;
var pageHasYearMetadata = false;
var pageUnavailableColumns = [];
var pageSeasonData = false;
var pageYearPage = false;
var pageYearFilterAvailable = false;
var exactMatchAvailable = false;
var pageExactMatchLocked = false;
var pageMatchMode;
var selectedColumns = null;
var selectedSeasons = null;
var currentYearRange = null;
var searchQuery = '';
var pageSiteSearch = null;
var tableWidthBase;
var chartRenderScheduled = false;
var chartRenderVersion = 0;
var pendingChartControls = new Set();
var completedChartControls = new Map();

function updateMatchFiltersVisibility() {
    var hasQuickSearch = !!document.querySelector(".quick-data-controls");
    var searchInput = document.getElementById("searchBox");
    var hasSearchText = hasQuickSearch && searchInput && !!searchInput.value.trim();
    $("#matchFilters").prop(
        "hidden",
        !exactMatchAvailable || (hasQuickSearch && !hasSearchText)
    );
    $("#siteSearchCaseSensitiveControl").prop("hidden", !hasSearchText);
}

// Chart initialization and data updates
window.onload=function() {
    if (document.querySelector(".quick-data-controls")) {
        return;
    }
    if ($(".data").length === 0) {
        $(".chart-controls").hide();
        return;
    }

    pageSeasonData = $(".chart-title").attr("data-season-chart") === "true";
    pageExactMatchLocked = $(".chart-title").attr("data-exact-match") === "true";
    var dataElement = $(".data");
    var dataSource = dataElement.attr("data-source");
    var dataYear = dataElement.attr("data-year");
    pageYearPage = !!dataYear;
    pageUnavailableColumns = pageSeasonData ? ["season", "year"] : dataYear ? ["year"] : [];
    if (!dataSource) {
        initializeChart(JSON.parse(dataElement.text()));
        return;
    }
    fetch(dataSource).then(function (response) {
        if (!response.ok) {
            throw new Error("Failed to load " + dataSource + ": " + response.status);
        }
        return response.json();
    }).then(function (data) {
        var valid = data && Object.keys(dict).every(function (section) {
            return Array.isArray(data[section]) && data[section].every(function (row) {
                return Array.isArray(row) && row.length >= 5;
            });
        });
        if (!valid) {
            throw new Error("Invalid chart data from " + dataSource);
        }
        if (dataYear) {
            Object.keys(dict).forEach(function (section) {
                data[section] = data[section].map(function (row) {
                    return ChartFilters.yearRowWithMetadata(row, dataYear);
                });
            });
        }
        initializeChart(data);
    }).catch(function (error) {
        console.error(error);
        $(".chart-controls").hide();
        $("#tableContainer").show();
    });
};

function initializeChart(data) {
    pageFilterData = data;
    initializeSectionFilters(pageFilterData);
    var allRows = ChartFilters.collectRows(pageFilterData);
    pageHasSeasonMetadata = ChartFilters.hasSeasonMetadata(allRows);
    pageHasYearMetadata = ChartFilters.hasYearMetadata(allRows);
    exactMatchAvailable = !!document.querySelector(".quick-data-controls") ||
        ChartFilters.supportsExactMatch(window.location.pathname);
    updateMatchFiltersVisibility();
    var storage = typeof(Storage) !== "undefined" ? localStorage : {};
    tableWidthBase = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--content-max-width-base")
    );
    filterSettings = ChartFilters.loadSettings(storage, tableWidthBase);
    resetDefaultSortStates();
    selectedColumns = filterSettings.columns;
    syncCombinedColumnSelections(false);
    var hasQuickSearch = !!document.querySelector(".quick-data-controls");
    pageMatchMode = pageExactMatchLocked ? "exact" :
        hasQuickSearch ? filterSettings.searchMatchFilter : filterSettings.pageMatchFilter;
    searchQuery = '';

    $("#displayType").val(filterSettings.style);
    $("#darkMode").prop("checked", isDarkMode());
    $("#alternateRows").prop("checked", filterSettings.alternateRows);
    $("#combineAnimeEpisodeType").prop("checked", filterSettings.combineAnimeEpisodeType);
    $("#combineSongArtist").prop("checked", filterSettings.combineSongArtist);
    $("#defaultSortColumn").val(filterSettings.defaultSort.column);
    $("#defaultSortDirection").val(filterSettings.defaultSort.direction);
    var tableWidthPercent = ChartFilters.getTableWidthPercent(
        filterSettings.maxTableWidth, tableWidthBase
    );
    $("#maxTableWidth").val(tableWidthPercent);
    $("#maxTableWidthValue").text(tableWidthPercent + "%");
    $("#pageMatchFilter").val(filterSettings.pageMatchFilter);
    $("#searchMatchFilter").val(filterSettings.searchMatchFilter);
    $("#matchMode option[value='loose']").prop("hidden", !hasQuickSearch)
        .prop("disabled", !hasQuickSearch);
    $("#matchMode").val(pageMatchMode).prop("disabled", pageExactMatchLocked);
    updateColumnSettings();
    updateTableWidth();
    initializeYearFilters(allRows);
    initializeSeasonFilters(allRows);

    $(".chart-controls").show().css("visibility", "visible");
    $("#tableContainer").show();
    renderTables();
}

function setChartData(data, unavailableColumns, seasonData, siteSearch) {
    pageUnavailableColumns = unavailableColumns || [];
    pageSeasonData = !!seasonData;
    pageSiteSearch = siteSearch && siteSearch.query ? siteSearch : null;
    if (!filterSettings) {
        initializeChart(data);
        return;
    }

    pageFilterData = data;
    var allRows = ChartFilters.collectRows(data);
    pageHasSeasonMetadata = ChartFilters.hasSeasonMetadata(allRows);
    pageHasYearMetadata = ChartFilters.hasYearMetadata(allRows);
    Object.keys(tableSortStates).forEach(function (tableName) {
        var state = tableSortStates[tableName];
        if ((state.column === "year" || state.column === "season") &&
            !isColumnAvailable(state.column)) {
            tableSortStates[tableName] = TableSort.getPageDefaultSort(
                filterSettings.defaultSort,
                isColumnAvailable("year"),
                isColumnAvailable("season")
            );
            if (!isColumnAvailable(filterSettings.defaultSort.column)) {
                tablesUsingDefaultSortFallback.add(tableName);
            } else {
                tablesUsingDefaultSortFallback.delete(tableName);
            }
        } else if (tablesUsingDefaultSortFallback.has(tableName) &&
            isColumnAvailable(filterSettings.defaultSort.column)) {
            tableSortStates[tableName] = TableSort.getPageDefaultSort(
                filterSettings.defaultSort,
                isColumnAvailable("year"),
                isColumnAvailable("season")
            );
            tablesUsingDefaultSortFallback.delete(tableName);
        }
    });
    initializeSectionFilters(data);
    filterSettings.seasons = ChartFilters.getSeasonOptions(allRows)
        .filter(function (season) {
            return season.checked &&
                filterSettings.explicitlyUncheckedSeasons.indexOf(season.key) < 0;
        })
        .map(function (season) {
            return season.key;
        });
    updateColumnSettings();
    initializeYearFilters(allRows);
    if (currentYearRange && filterSettings.yearRange) {
        filterSettings.yearRange =
            currentYearRange.min === currentYearRange.fullMin &&
            currentYearRange.max === currentYearRange.fullMax ? null :
                { min: currentYearRange.min, max: currentYearRange.max };
    }
    initializeSeasonFilters(allRows);
    renderTables();
}

// Table sorting controls
$(document).on(
    "click",
    "#anime .table-sort, #ongoing .table-sort, #movie .table-sort, #episode .table-sort, #insert .table-sort",
    function (event) {
        if (isChartControlPending(this, event)) {
            return;
        }
        var tableName = $(this).closest("table").attr("id");
        var column = $(this).attr("data-sort-column");
        TableSort.updateState(tableSortStates, tableName, column);
        tablesUsingDefaultSortFallback.delete(tableName);
        scheduleFilterRender(this);
    }
);

// Filter and settings popovers
$(document).on("click", ".chart-control-toggle", function () {
    var popoverId = $(this).attr("aria-controls");
    var popover = $("#" + popoverId);
    var shouldOpen = popover.prop("hidden");

    unpinSettingsPopover();
    $(".chart-popover").prop("hidden", true);
    $(".chart-control-toggle").attr("aria-expanded", "false");
    if (shouldOpen) {
        popover.prop("hidden", false);
        $(this).attr("aria-expanded", "true");
    }
});

$(document).on("click focusin", function (event) {
    if ($(event.target).closest("#chartControls").length) {
        return;
    }

    unpinSettingsPopover();
    $("#filterPopover, #settingsPopover").prop("hidden", true);
    $("#filterToggle, #settingsToggle").attr("aria-expanded", "false");
});

// Page filter controls
$(document).on("click", '#filterPopover input[type="checkbox"], #settingsPopover input[type="checkbox"]', function (event) {
    if (isChartControlPending(this, event)) {
        event.preventDefault();
    }
});

$(document).on("change", ".type-filter, .section-filter", function () {
    if (this.checked) {
        delete this.dataset.explicitlyUnchecked;
    } else {
        this.dataset.explicitlyUnchecked = "true";
    }
    scheduleFilterRender(this);
});

$(document).on("input", "#tableSearch", function () {
    searchQuery = String($(this).val() || "");
    scheduleFilterRender();
});

$(document).on("input", "#searchBox", updateMatchFiltersVisibility);

$(document).on("change", "#matchMode", function () {
    if (pageExactMatchLocked) {
        $(this).val("exact");
        return;
    }
    pageMatchMode = this.value;
    scheduleFilterRender(this);
});

$(document).on("input change", "#yearMin, #yearMax", function () {
    var min = Number($("#yearMin").val());
    var max = Number($("#yearMax").val());
    if (this.id === "yearMin" && min > max) {
        min = max;
        $("#yearMin").val(min);
    } else if (this.id === "yearMax" && max < min) {
        max = min;
        $("#yearMax").val(max);
    }
    currentYearRange.min = min;
    currentYearRange.max = max;
    filterSettings.yearRange =
        min === currentYearRange.fullMin && max === currentYearRange.fullMax ?
            null : { min: min, max: max };
    $("#yearRangeValue").text(min + " - " + max);
    updateYearRangeTrack();
    scheduleFilterRender();
});

$(document).on("change", ".season-filter", function () {
    var season = this.value;
    var seasonIndex = selectedSeasons.indexOf(season);
    var uncheckedIndex = filterSettings.explicitlyUncheckedSeasons.indexOf(season);
    if (this.checked) {
        if (seasonIndex < 0) {
            selectedSeasons.push(season);
        }
        if (uncheckedIndex >= 0) {
            filterSettings.explicitlyUncheckedSeasons.splice(uncheckedIndex, 1);
        }
        delete this.dataset.explicitlyUnchecked;
    } else {
        if (seasonIndex >= 0) {
            selectedSeasons.splice(seasonIndex, 1);
        }
        if (uncheckedIndex < 0) {
            filterSettings.explicitlyUncheckedSeasons.push(season);
        }
        this.dataset.explicitlyUnchecked = "true";
    }
    filterSettings.seasons = selectedSeasons;
    scheduleFilterRender(this);
});

// Settings controls
$(document).on("change", "#darkMode", function () {
    setDarkMode(this.checked);
    try {
        localStorage.setItem("darkMode", String(this.checked));
        document.getElementById("themeStatus").hidden = true;
    } catch (error) {
        showThemeError("Could not save your dark mode setting. It may not persist.");
    }
});

$(document).on("change", "#displayType", function () {
    filterSettings.style = $(this).val();
    saveSetting("displayType", filterSettings.style);
    updateColumnSettings();
    scheduleFilterRender();
});

$(document).on("change", "#alternateRows", function () {
    filterSettings.alternateRows = $(this).is(":checked");
    saveSetting("alternateRows", String(filterSettings.alternateRows));
    scheduleFilterRender(this);
});

$(document).on("change", "#combineAnimeEpisodeType, #combineSongArtist", function () {
    filterSettings[this.id] = $(this).is(":checked");
    if (filterSettings[this.id]) {
        syncCombinedColumnSelections(true);
    }
    saveSetting(this.id, String(filterSettings[this.id]));
    updateColumnSettings();
    scheduleFilterRender(this);
});

$(document).on("change", "#pageMatchFilter, #searchMatchFilter", function () {
    filterSettings[this.id] = this.value;
    saveSetting(this.id, this.value);
    var hasQuickSearch = !!document.querySelector(".quick-data-controls");
    if (pageExactMatchLocked ||
        (this.id === "searchMatchFilter") !== hasQuickSearch) {
        return;
    }
    pageMatchMode = this.value;
    $("#matchMode").val(pageMatchMode);
    scheduleFilterRender(this);
});

$(document).on("change", ".column-filter:not(:disabled)", function () {
    var checkedColumns = $(".column-filter:checked").map(function () {
        return this.value;
    }).get();
    ["season", "year"].forEach(function (column) {
        var control = $('.column-filter[value="' + column + '"]')[0];
        if (
            control.disabled &&
            selectedColumns &&
            selectedColumns.visible.indexOf(column) >= 0 &&
            checkedColumns.indexOf(column) < 0
        ) {
            checkedColumns.push(column);
        }
    });
    var hasVisibleColumn = checkedColumns.some(function (column) {
        if (!isColumnAvailable(column)) {
            return false;
        }
        if (
            filterSettings.combineAnimeEpisodeType &&
            ["episode", "type"].indexOf(column) >= 0
        ) {
            return false;
        }
        if (
            filterSettings.combineSongArtist &&
            column === "artist"
        ) {
            return false;
        }
        return true;
    });
    if (!hasVisibleColumn && !this.checked) {
        $(this).prop("checked", true);
        return;
    }
    var episodeControl = $('.column-filter[value="episode"]')[0];
    selectedColumns = {
        visible: checkedColumns.filter(function (column) {
            return column !== "episode";
        }),
        episode: episodeControl.indeterminate ? null : episodeControl.checked
    };
    filterSettings.columns = selectedColumns;
    saveSetting("visibleColumns", JSON.stringify(selectedColumns));
    scheduleFilterRender(this);
});

$(document).on("change", "#defaultSortColumn, #defaultSortDirection", function () {
    filterSettings.defaultSort = {
        column: $("#defaultSortColumn").val(),
        direction: $("#defaultSortDirection").val()
    };
    saveSetting("defaultSortColumn", filterSettings.defaultSort.column);
    saveSetting("defaultSortDirection", filterSettings.defaultSort.direction);
    resetDefaultSortStates();
    scheduleFilterRender();
});

function resetDefaultSortStates() {
    tableSortStates = TableSort.createStates(TableSort.getPageDefaultSort(
        filterSettings.defaultSort,
        isColumnAvailable("year"),
        isColumnAvailable("season")
    ));
    tablesUsingDefaultSortFallback = new Set(
        isColumnAvailable(filterSettings.defaultSort.column) ? [] : Object.keys(tableSortStates)
    );
}

$(document).on("input", "#maxTableWidth", function () {
    var tableWidthPercent = Number($(this).val());
    filterSettings.maxTableWidth =
        ChartFilters.getTableWidthFromPercent(tableWidthPercent, tableWidthBase);
    $("#maxTableWidthValue").text(tableWidthPercent + "%");
    pinSettingsPopover();
    updateTableWidth();
});

$(document).on("focus", "#maxTableWidth", function () {
    pinSettingsPopover();
});

$(document).on("change", "#maxTableWidth", function () {
    filterSettings.maxTableWidth =
        ChartFilters.getTableWidthFromPercent($(this).val(), tableWidthBase);
    saveSetting("maxTableWidth", String(filterSettings.maxTableWidth));
    updateTableWidth();
});

// Saved settings and column controls
function saveSetting(key, value) {
    if (typeof(Storage) !== "undefined") {
        ChartFilters.saveSetting(localStorage, key, value);
    }
}

function isColumnAvailable(column) {
    return pageUnavailableColumns.indexOf(column) < 0 &&
        (column !== "year" || pageHasYearMetadata) &&
        (column !== "season" || pageHasSeasonMetadata);
}

function updateColumnSettings() {
    var showColumns = ChartFilters.shouldShowColumnSettings(filterSettings.style);
    $("#columnSettings, #combineColumnSettings").prop("hidden", !showColumns);
    $(".column-filter").each(function () {
        var column = this.value;
        var locked =
            (filterSettings.combineAnimeEpisodeType &&
                ["episode", "type"].indexOf(column) >= 0) ||
            (filterSettings.combineSongArtist && column === "artist");
        this.disabled = locked || !isColumnAvailable(column);
        $(this).closest("label").prop("hidden", false);
        if (locked) {
            this.checked = true;
            this.indeterminate = false;
            return;
        }
        if (column === "episode") {
            this.checked = !!selectedColumns && selectedColumns.episode === true;
            this.indeterminate = !selectedColumns || selectedColumns.episode === null;
        } else {
            this.checked = selectedColumns ?
                selectedColumns.visible.indexOf(column) >= 0 :
                column !== "year" && column !== "season";
            this.indeterminate = false;
        }
    });
    if (pageUnavailableColumns.length && selectedColumns &&
        !ChartFilters.getVisibleColumns("anime", selectedColumns,
            ChartFilters.columnOrder.filter(isColumnAvailable)).length) {
        $('.column-filter[value="anime"]').prop("checked", true);
    }
}

function syncCombinedColumnSelections(createSelection) {
    var lockedColumns = [];
    if (filterSettings.combineAnimeEpisodeType) {
        lockedColumns.push("episode", "type");
    }
    if (filterSettings.combineSongArtist) {
        lockedColumns.push("artist");
    }
    if (!lockedColumns.length) {
        return;
    }

    $(".column-filter").each(function () {
        if (lockedColumns.indexOf(this.value) >= 0) {
            this.checked = true;
            this.indeterminate = false;
        }
    });

    if (!selectedColumns && createSelection) {
        var checkedColumns = $(".column-filter:checked").map(function () {
            return this.value;
        }).get();
        var episodeControl = $('.column-filter[value="episode"]')[0];
        selectedColumns = {
            visible: checkedColumns.filter(function (column) {
                return column !== "episode";
            }),
            episode: episodeControl.indeterminate ? null : episodeControl.checked
        };
    } else if (selectedColumns) {
        var visibleColumns = selectedColumns.visible.slice();
        lockedColumns.forEach(function (column) {
            if (
                column !== "episode" &&
                visibleColumns.indexOf(column) < 0
            ) {
                visibleColumns.push(column);
            }
        });
        selectedColumns = {
            visible: visibleColumns,
            episode: lockedColumns.indexOf("episode") >= 0 ?
                true : selectedColumns.episode
        };
    }

    if (selectedColumns) {
        filterSettings.columns = selectedColumns;
        saveSetting("visibleColumns", JSON.stringify(selectedColumns));
    }
}

// Filter availability
function initializeSectionFilters(dataBySection) {
    var availableSections = ChartFilters.getAvailableSections(dataBySection);
    $(".section-filter").each(function () {
        var available = availableSections.indexOf(this.value) >= 0;
        this.disabled = !available;
        this.checked = available && this.dataset.explicitlyUnchecked !== "true";
        $(this).closest("label").prop("hidden", !available);
    });
}

function updateFilterAvailability() {
    var selectedRows = ChartFilters.getRowsForSections(
        pageFilterData,
        getSelectedSections()
    );
    var typeRows = ChartFilters.filterRows(
        selectedRows,
        getFilterOptionsWithout("types")
    );
    var availableTypes = ChartFilters.getAvailableTypes(typeRows);
    var visibleTypeCount = 0;
    $(".type-filter").each(function () {
        var available = availableTypes.indexOf(this.value) >= 0;
        var explicitlyUnchecked = this.dataset.explicitlyUnchecked === "true";
        var visible = ChartFilters.shouldShowFilterOption(
            available,
            this.checked,
            explicitlyUnchecked
        );
        this.disabled = !available && !explicitlyUnchecked;
        $(this).closest("label").prop("hidden", !visible);
        if (visible) {
            visibleTypeCount += 1;
        }
    });
    $("#typeFilters").prop("hidden", visibleTypeCount === 0);

    var seasonRows = ChartFilters.filterRows(
        selectedRows,
        getFilterOptionsWithout("seasons")
    );
    var availableSeasons = ChartFilters.getSeasonOptions(seasonRows)
        .filter(function (season) {
            return !season.disabled;
        })
        .map(function (season) {
            return season.key;
        });
    var visibleSeasonCount = 0;
    $(".season-filter").each(function () {
        var available = availableSeasons.indexOf(this.value) >= 0;
        var visible = available;
        this.disabled = !available;
        $(this).closest("label").prop("hidden", !visible);
        if (visible) {
            visibleSeasonCount += 1;
        }
    });
    $("#seasonFilters").prop(
        "hidden",
        !pageHasSeasonMetadata || visibleSeasonCount === 0
    );

    var tableFilters = getFilterOptions();
    var availableSections = ChartFilters.getAvailableSections(
        pageFilterData,
        tableFilters
    );
    var visibleSectionCount = 0;
    $(".section-filter").each(function () {
        var available = availableSections.indexOf(this.value) >= 0;
        var explicitlyUnchecked = this.dataset.explicitlyUnchecked === "true";
        var visible = ChartFilters.shouldShowFilterOption(
            available,
            this.checked,
            explicitlyUnchecked
        );
        this.disabled = !available && !explicitlyUnchecked;
        $(this).closest("label").prop("hidden", !visible);
        if (visible) {
            visibleSectionCount += 1;
        }
    });
    $("#sectionFilters").prop("hidden", visibleSectionCount === 0);
}

// Table width and settings popover position
function updateTableWidth() {
    applyTableWidth(filterSettings.maxTableWidth, tableWidthBase);
}

function applyTableWidth(value, baseWidth) {
    var width = ChartFilters.normalizeTableWidth(value, baseWidth);
    if (width === baseWidth) {
        document.documentElement.style.removeProperty("--content-max-width");
        document.documentElement.style.removeProperty("--table-max-width");
        if (document.documentElement.style.length === 0) {
            document.documentElement.removeAttribute("style");
        }
        return;
    }
    width += "px";
    document.documentElement.style.setProperty(
        "--content-max-width",
        width
    );
    document.documentElement.style.setProperty(
        "--table-max-width",
        width
    );
}

function updateTableColumnWidths(tableName, columns) {
    var table = document.getElementById(tableName);
    var rootStyle = getComputedStyle(document.documentElement);
    var baseWidths = ChartFilters.getColumnBaseWidths(tableName, columns, {
        anime: parseFloat(rootStyle.getPropertyValue("--chart-anime-column-width")),
        animeWithEpisode: parseFloat(
            rootStyle.getPropertyValue("--chart-anime-column-width-with-episode")
        ),
        artist: parseFloat(rootStyle.getPropertyValue("--chart-artist-column-width")),
        song: parseFloat(rootStyle.getPropertyValue("--chart-song-column-width"))
    });
    var episodeWidth = columns.indexOf("episode") >= 0 ?
        parseFloat(rootStyle.getPropertyValue("--chart-episode-column-width")) : 0;
    var extraWidth = 0;
    if (columns.indexOf("season") >= 0) {
        extraWidth += parseFloat(rootStyle.getPropertyValue("--chart-season-column-width"));
    }
    if (columns.indexOf("year") >= 0) {
        extraWidth += parseFloat(rootStyle.getPropertyValue("--chart-year-column-width"));
    }
    if (extraWidth === 0) {
        table.style.removeProperty("--anime-column-width");
        table.style.removeProperty("--artist-column-width");
        table.style.removeProperty("--song-column-width");
        if ((tableName === "episode" || tableName === "insert") &&
            columns.indexOf("episode") < 0) {
            table.style.setProperty("--anime-column-width", baseWidths.anime + "%");
        }
        if (table.style.length === 0) {
            table.removeAttribute("style");
        }
        return;
    }

    var scale = ChartFilters.getColumnWidthScale(
        table.getBoundingClientRect().width *
            (baseWidths.anime + episodeWidth + baseWidths.artist + baseWidths.song) / 100,
        extraWidth
    );
    function percent(value) {
        return Math.round(value * 1000000) / 1000000 + "%";
    }

    table.style.setProperty(
        "--anime-column-width",
        percent(Math.max(0, (baseWidths.anime + episodeWidth) * scale - episodeWidth))
    );
    table.style.setProperty("--artist-column-width", percent(baseWidths.artist * scale));
    table.style.setProperty("--song-column-width", percent(baseWidths.song * scale));
}

function pinSettingsPopover() {
    var popover = document.getElementById("settingsPopover");
    if (!popover || popover.hidden || popover.classList.contains("is-width-adjusting")) {
        return;
    }
    var rect = popover.getBoundingClientRect();
    popover.style.setProperty("--pinned-top", rect.top + "px");
    popover.style.setProperty("--pinned-left", rect.left + "px");
    popover.classList.add("is-width-adjusting");
}

function unpinSettingsPopover() {
    var popover = document.getElementById("settingsPopover");
    if (!popover) {
        return;
    }
    popover.classList.remove("is-width-adjusting");
    popover.style.removeProperty("--pinned-top");
    popover.style.removeProperty("--pinned-left");
}

// Year range controls
function initializeYearFilters(rows) {
    var yearRange = ChartFilters.getYearRange(rows);
    var yearControl = document.getElementById("year");
    var seasonControl = document.getElementById("season");
    var fixedQuickYear = !!document.querySelector(".quick-data-controls") &&
        !pageSiteSearch && yearControl && yearControl.value !== "All" &&
        seasonControl && seasonControl.value === "Year";
    pageYearFilterAvailable = !pageYearPage && !fixedQuickYear && !!yearRange &&
        (!pageSeasonData || !ChartFilters.isYearRangeLocked(yearRange));
    if (!pageYearFilterAvailable) {
        currentYearRange = null;
        $("#yearMin, #yearMax").prop("disabled", true);
        $("#yearRangeFilter").prop("hidden", true);
        return;
    }

    $("#yearRangeFilter").prop("hidden", false);
    setYearRangeControls(yearRange);
    var track = document.getElementById("yearRangeSlider");
    track.addEventListener("pointerdown", startOverlappingYearRangeDrag);
    track.addEventListener("pointermove", moveOverlappingYearRangeDrag);
    track.addEventListener("pointerup", finishOverlappingYearRangeDrag);
    track.addEventListener("pointercancel", finishOverlappingYearRangeDrag);
}

function setYearRangeControls(yearRange) {
    currentYearRange = ChartFilters.getYearRangeForPage(
        yearRange,
        filterSettings.yearRange
    );
    var locked = ChartFilters.isYearRangeLocked(yearRange);
    var sliderMin = locked ? 0 : yearRange.min;
    var sliderMax = locked ? 1 : yearRange.max;
    $("#yearMin, #yearMax").attr({
        min: sliderMin,
        max: sliderMax
    });
    $("#yearRangeSlider").prop("hidden", false);
    $("#yearMin").val(locked ? sliderMin : currentYearRange.min).prop("disabled", locked);
    $("#yearMax").val(locked ? sliderMax : currentYearRange.max).prop("disabled", locked);
    $("#yearRangeValue").text(ChartFilters.getYearRangeLabel(currentYearRange));
    updateYearRangeTrack();
}

function updateDefaultYearRange() {
    if (!pageYearFilterAvailable || filterSettings.yearRange) {
        return;
    }

    var yearRange = ChartFilters.getFilteredYearRange(
        pageFilterData,
        getSelectedSections(),
        getFilterOptions()
    );
    if (!yearRange) {
        currentYearRange = null;
        $("#yearMin, #yearMax").prop("disabled", true);
        $("#yearRangeFilter").prop("hidden", true);
        return;
    }

    $("#yearRangeFilter").prop("hidden", false);
    setYearRangeControls(yearRange);
}

function updateYearRangeTrack() {
    var track = document.getElementById("yearRangeSlider");
    var percentages = ChartFilters.getYearRangeTrack(currentYearRange);
    if (ChartFilters.isYearRangeCollapsed(currentYearRange)) {
        track.classList.add("is-overlapping");
    } else {
        track.classList.remove("is-overlapping");
    }
    track.style.setProperty("--range-start", percentages.start + "%");
    track.style.setProperty("--range-end", percentages.end + "%");
}

var overlappingYearRangeDrag = null;

function startOverlappingYearRangeDrag(event) {
    if (!currentYearRange ||
        !ChartFilters.isYearRangeCollapsed(currentYearRange) ||
        currentYearRange.fullMin === currentYearRange.fullMax ||
        event.button !== 0) {
        return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    overlappingYearRangeDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        handle: null
    };
}

function moveOverlappingYearRangeDrag(event) {
    if (!overlappingYearRangeDrag ||
        overlappingYearRangeDrag.pointerId !== event.pointerId) {
        return;
    }

    event.preventDefault();
    var drag = overlappingYearRangeDrag;
    if (!drag.handle) {
        drag.handle = ChartFilters.getOverlappingYearHandle(
            currentYearRange,
            event.clientX - drag.startX
        );
    }
    if (!drag.handle) {
        return;
    }

    var track = event.currentTarget;
    var bounds = track.getBoundingClientRect();
    var thumbRadius = 8;
    var travel = Math.max(1, bounds.width - thumbRadius * 2);
    var position = Math.max(
        0,
        Math.min(1, (event.clientX - bounds.left - thumbRadius) / travel)
    );
    var value = Math.round(
        currentYearRange.fullMin +
        position * (currentYearRange.fullMax - currentYearRange.fullMin)
    );
    var input;
    if (drag.handle === "min") {
        input = document.getElementById("yearMin");
    } else {
        input = document.getElementById("yearMax");
    }
    var nextRange = ChartFilters.updateYearRangeHandle(
        currentYearRange,
        drag.handle,
        value
    );
    input.value = String(nextRange[drag.handle]);
    input.dispatchEvent(new Event("input", { bubbles: true }));
}

function finishOverlappingYearRangeDrag(event) {
    if (!overlappingYearRangeDrag ||
        overlappingYearRangeDrag.pointerId !== event.pointerId) {
        return;
    }

    if (overlappingYearRangeDrag.handle) {
        var input = document.getElementById(
            overlappingYearRangeDrag.handle === "min" ? "yearMin" : "yearMax"
        );
        input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    overlappingYearRangeDrag = null;
}

// Season controls
function initializeSeasonFilters(rows) {
    if (!pageHasSeasonMetadata) {
        selectedSeasons = filterSettings.seasons || [];
        $("#seasonFilters").prop("hidden", true);
        return;
    }

    var options = ChartFilters.getSeasonOptions(rows);
    selectedSeasons = ChartFilters.getSeasonSelection(options, filterSettings.seasons);
    var html = options.map(function (season) {
        var explicitlyUnchecked =
            filterSettings.explicitlyUncheckedSeasons.indexOf(season.key) >= 0;
        return '<label' + (season.disabled ? " hidden" : "") +
            '><input type="checkbox" class="season-filter" value="' +
            season.key + '"' + (selectedSeasons.indexOf(season.key) >= 0 ? " checked" : "") +
            (explicitlyUnchecked ? ' data-explicitly-unchecked="true"' : "") +
            (season.disabled ? " disabled" : "") +
            "> " + season.label + "</label>";
    }).join("");
    $("#seasonFilterOptions").html(html);
    filterSettings.seasons = selectedSeasons;
    $("#seasonFilters").prop("hidden", false);
}

// Active filter selections
function getFilterOptions() {
    var typeSelection = $(".type-filter:checked").map(function () {
        return this.value;
    }).get();
    var isQuickSearch = !!document.querySelector(".quick-data-controls");
    var matchSearch = pageSiteSearch;
    if (!isQuickSearch && exactMatchAvailable) {
        matchSearch = {
            query: $("h1").text().trim(),
            columns: [/\/artist\//i.test(window.location.pathname) ? 4 : 0],
            caseSensitive: true
        };
    }
    return {
        types: typeSelection,
        query: searchQuery,
        exactMatch: exactMatchAvailable && pageMatchMode === "exact",
        smartMatch: exactMatchAvailable && pageMatchMode === "smart",
        fullWordMatch: exactMatchAvailable && pageMatchMode === "word",
        exactSearch: matchSearch,
        yearRange: pageYearFilterAvailable ? filterSettings.yearRange : null,
        seasons: pageHasSeasonMetadata ? selectedSeasons : null
    };
}

function getFilterOptionsWithout(option) {
    var filters = getFilterOptions();
    delete filters[option];
    return filters;
}

function getSelectedSections() {
    return $(".section-filter:checked").map(function () {
        return this.value;
    }).get();
}

// Table rendering
function chartControlKey(control) {
    if (control.classList.contains("table-sort")) {
        return control.closest("table").id + ":" + control.dataset.sortColumn;
    }
    return control;
}

function isChartControlPending(control, event) {
    var key = chartControlKey(control);
    var completedAt = completedChartControls.get(key);
    // Clicks queued during synchronous rendering may be delivered after it finishes.
    return pendingChartControls.has(key) ||
        (completedAt !== undefined && event.originalEvent &&
            event.originalEvent.timeStamp < completedAt);
}

function scheduleFilterRender(control) {
    if (control) {
        pendingChartControls.add(chartControlKey(control));
    }
    if (chartRenderScheduled) {
        return;
    }
    chartRenderScheduled = true;
    var version = ++chartRenderVersion;
    function renderScheduled() {
        if (version !== chartRenderVersion) {
            return;
        }
        chartRenderScheduled = false;
        renderTables();
    }
    if (typeof window.runQuickChartWork === "function") {
        window.runQuickChartWork(renderScheduled);
    } else {
        requestAnimationFrame(function () {
            setTimeout(renderScheduled, 0);
        });
    }
}

function renderTables() {
    if (chartRenderScheduled) {
        chartRenderScheduled = false;
        chartRenderVersion += 1;
    }
    try {
        if (!pageFilterData || Object.keys(pageFilterData).length === 0) {
            return;
        }
        updateDefaultYearRange();
        updateFilterAvailability();
        var filters = getFilterOptions();
        var sections = ChartFilters.getEnabledSections(pageFilterData, getSelectedSections());
        var hasResults = false;
        Object.keys(dict).forEach(function (section) {
            var tableName = dict[section];
            var rows = sections.indexOf(section) >= 0 ? pageFilterData[section] || [] : [];
            rows = ChartFilters.filterRows(rows, filters);
            hasResults = hasResults || rows.length > 0;
            formatTable(rows, tableName);
        });
        $("#chartFilterStatus").prop("hidden",
            hasResults || ChartFilters.collectRows(pageFilterData).length === 0);
    } finally {
        if (pendingChartControls.size) {
            var completedAt = performance.now();
            completedChartControls.clear();
            pendingChartControls.forEach(function (key) {
                completedChartControls.set(key, completedAt);
            });
            pendingChartControls.clear();
        }
    }
}

function formatTable(tableData, tableName) {
    tableData = TableSort.sortRows(tableData, tableSortStates[tableName]);
    var displayType = $("#displayType").val();
    if (
        tableData.length > 0 &&
        $('.section-filter[value="' + revDict[tableName] + '"]').is(":checked")
    ) {
        $("#" + tableName).show();
    }
    $("#" + tableName).toggleClass("alt-row", filterSettings.alternateRows);
    var content = "";
    var availableColumns = ChartFilters.columnOrder.filter(isColumnAvailable);
    var columns = ChartFilters.getVisibleColumns(
        tableName,
        selectedColumns,
        availableColumns
    );
    if (pageUnavailableColumns.length && !columns.length) {
        columns = ["anime"];
    }
    var widthColumns = displayType === "simple" ?
        ChartFilters.getDefaultColumns(tableName) : columns;
    updateTableColumnWidths(tableName, widthColumns);
    var displayColumns = displayType === "normal" ?
        ChartFilters.getCombinedColumns(
            columns,
            filterSettings.combineAnimeEpisodeType,
            filterSettings.combineSongArtist
        ) : columns;

    if (displayType === "normal") {
        $("#" + tableName).toggleClass("ep-col", tableName === "episode" || tableName === "insert");
        content = styleNormalTable(tableData, tableName, displayColumns);
    } else {
        $("#" + tableName).removeClass("ep-col");
        content = styleSimpleTable(tableData, tableName);
    }

    $("#" + tableName + " thead, #" + tableName + " tbody").remove();
    createTableHead(tableName, displayType, TableSort.hasMultipleRows(tableData), displayColumns);
    if (tableData.length > 0) {
        $("#" + tableName).append(content);
        if ($('.section-filter[value="' + revDict[tableName] + '"]').is(":checked")) {
            $("#" + tableName).show();
        } else {
            $("#" + tableName).hide();
        }
    } else {
        $("#" + tableName).hide();
    }
}

function escapeHtml(string) {
    return String(string).replace(/[<>\/]/g, function (s) {
        if (s == '<') {
            return '&lt;';
        } else if (s == '>') {
            return '&gt;';
        } else {
            return s;
        }
    });
}

function getSimpleAnimeCellHtml(data, tableName) {
    var cols = Math.min(data.length, 5);
    var type = data[cols - 3];
    if (tableName === "anime" || tableName === "ongoing") {
        return escapeHtml(data[0]) + " " + type + data[1];
    }
    if (tableName === "episode") {
        return escapeHtml(data[0]) + " EP " + data[1] + " " + type;
    }
    if (tableName === "insert") {
        if (data[1].includes(",") || data[1].includes("-")) {
            return escapeHtml(data[0]) + " (EPs " + data[1] + ")";
        }
        return escapeHtml(data[0]) + " (EP " + data[1] + ")";
    }

    var formattedName = typeof data[0] === "string" ?
        data[0].replace(/\((EP \d+)\)/, "$1") : data[0];
    if (data[1] == null) {
        return escapeHtml(formattedName) + " " + type;
    }
    return escapeHtml(formattedName) + " " + type + data[1];
}

function getSimpleSongArtistCellHtml(data, cols) {
    if (data[cols - 2] == "" && data[cols - 1] == "") {
        return "";
    }
    return '"' + escapeHtml(data[cols - 2]) + '" by ' +
        escapeHtml(data[cols - 1]);
}

function styleNormalTable(tableData, tableName, columns) {
    var fieldPositions = {
        anime: 0,
        artist: 4,
        song: 3
    };
    var content = "";
    var remainingSpans = {};
    var animeGroupRowsRemaining = 0;
    var animeGroupEndIndex = -1;

    tableData.forEach(function (row, index) {
        if (animeGroupRowsRemaining === 0) {
            animeGroupRowsRemaining = getOccurrencess(index, tableData, 0);
            animeGroupEndIndex = index + animeGroupRowsRemaining - 1;
            remainingSpans = {};
            if (index > 0) {
                content += "</tbody>";
            }
            content += "<tbody>";
        }
        animeGroupRowsRemaining -= 1;
        content += "<tr>";
        columns.forEach(function (column) {
            var position = fieldPositions[column];
            var value = column === "animeEpisodeType" || column === "songArtist" ? null :
                column === "episode" ? row[1] :
                column === "type" ? row[2] :
                column === "year" ? ChartFilters.getYearValue(row) :
                column === "season" ? ChartFilters.getSeasonValue(row) :
                row[position];
            var rowspan = "";

            if (Object.prototype.hasOwnProperty.call(fieldPositions, column)) {
                if (remainingSpans[column] > 0) {
                    remainingSpans[column] -= 1;
                    return;
                }
                var span = Math.min(
                    getOccurrencess(index, tableData, position),
                    animeGroupEndIndex - index + 1
                );
                if (span > 1) {
                    remainingSpans[column] = span - 1;
                    rowspan = ' rowspan="' + span + '"';
                }
            }

            var cellContent;
            if (column === "animeEpisodeType") {
                cellContent = getSimpleAnimeCellHtml(row, tableName);
            } else if (column === "songArtist") {
                cellContent = getSimpleSongArtistCellHtml(row, Math.min(row.length, 5));
            } else if (column === "type") {
                cellContent = '<span class="' + escapeHtml(value) + '">' +
                    escapeHtml(value) + "</span>";
            } else {
                if (Array.isArray(value)) {
                    value = value.join(", ");
                }
                cellContent = escapeHtml(value == null ? "" : value);
            }

            content += '<td data-column="' + column + '"' + rowspan + ">" +
                cellContent + "</td>";
        });
        content += "</tr>";
    });
    return content + (tableData.length > 0 ? "</tbody>" : "");
}

function styleSimpleTable(tableData, tableName) {
    var content = '';
    var i = 0;
    var previous = [0];
    if (typeof tableData !== "undefined") {
        tableData.forEach(function(data){
            if (previous[0] == 0) {
                content += "<tbody>";
                var rowSpan = getOccurrencess(i, tableData, 0);
                if (rowSpan > 1) {
                    previous[0] = rowSpan - 1;
                }
            } else {
                previous[0] = previous[0] - 1;
            }
            var cols = Math.min(data.length, 5);
            content += "<tr>";

            content += '<td data-column="animeEpisodeType">' +
                getSimpleAnimeCellHtml(data, tableName) + "</td>";

            content += '<td class="simple-song-artist" data-column="songArtist">' +
                getSimpleSongArtistCellHtml(data, cols) + "</td>";

            content += "</tr>";
            if (previous[0] == 0) {
                content += "</tdbody>";
                previous = [0, 0, 0, 0, 0];
            }
            i++;
        });
    }
    return content;
}

function getOccurrencess(i, data, pos) {
    var occurrences = 1;
    if (i + 1 < data.length) {
        while ((data[i][pos] == data[i+1][pos]) && data[i][pos] != "") {
            occurrences++;
            i++;
            if (i + 1 >= data.length) {
                break;
            }
        }
    }
    return occurrences;
}

function createTableHead(tableName, displayType, allowSorting, columns) {
    var content = "<thead><tr>";
    var state = tableSortStates[tableName];
    var animeLabel = tableName === "ongoing" ? "Ongoing Anime" :
        tableName === "movie" ? "Movie / OVA" :
        tableName === "episode" ? "Single Episode Songs" :
        tableName === "insert" ? "Insert Songs" : "Anime";
    if (displayType === "normal") {
        var labels = {
            anime: animeLabel,
            animeEpisodeType: animeLabel,
            episode: "Ep",
            type: "Type",
            artist: "Artist",
            song: "Song",
            songArtist: "Song & Artist",
            season: "Season",
            year: "Year"
        };
        columns.forEach(function (column) {
            content += TableSort.headerCell(
                labels[column],
                state,
                allowSorting,
                column === "songArtist" ? "songArtist" : null
            );
        });
    } else {
        content += TableSort.headerCell(animeLabel, state, allowSorting);
        content += TableSort.headerCell("Song & Artist", state, allowSorting);
    }
    content += "</tr></thead>";
    $("#" + tableName).append(content);
}

// Table sorting
var TableSort = (function () {
    var columns = {
        anime: 0,
        episode: 1,
        type: 2,
        song: 3,
        artist: 4,
        year: null,
        season: null,
        songArtist: null
    };
    var typeOrder = {
        OP: 1,
        TM: 2,
        ED: 3,
        IN: 4,
        ER: 5
    };

    function getSortColumn(label) {
        var normalized = String(label).trim().toLowerCase().replace(/\s*\/\s*/g, "/");
        if (
            normalized === "anime" ||
            normalized === "ongoing anime" ||
            normalized === "movie/ova" ||
            normalized === "movies/ovas" ||
            normalized === "single episode songs" ||
            normalized === "insert songs"
        ) {
            return "anime";
        }
        if (normalized === "ep" || normalized === "episode") {
            return "episode";
        }
        if (normalized === "type") {
            return "type";
        }
        if (normalized === "season" || normalized === "year") {
            return normalized;
        }
        if (normalized === "song & artist") {
            return "songArtist";
        }
        if (normalized === "artist" || normalized === "song") {
            return normalized;
        }
        return null;
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, function (character) {
            var escaped = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };
            return escaped[character];
        });
    }

    function headerCell(label, state, allowSort, sortColumn) {
        var column = sortColumn || getSortColumn(label);
        var escapedLabel = escapeHtml(label);
        if (!column) {
            return '<th scope="col">' + escapedLabel + "</th>";
        }
        if (allowSort === false) {
            return '<th scope="col" data-column="' + column + '">' + escapedLabel + "</th>";
        }

        var direction = state && state.column === column ? state.direction : null;
        var icon = direction === "asc" ? "fa-sort-asc" :
            direction === "desc" ? "fa-sort-desc" : "fa-sort";
        var sortedClass = direction ? " is-sorted" : "";
        var ariaSort = direction ?
            ' aria-sort="' + (direction === "asc" ? "ascending" : "descending") + '"' :
            "";
        var accessibleLabel = "Sort by " + (column === "anime" ? "Anime" : String(label));
        var iconless = column === "episode" || column === "type";
        var iconlessClass = iconless ? " table-sort-iconless" : "";
        var sortIcon = iconless ? "" :
            '<i class="fa ' + icon + ' table-sort-icon" aria-hidden="true"></i>';

        return '<th scope="col" data-column="' + column + '"' + ariaSort +
            '><button type="button" class="table-sort' +
            sortedClass + iconlessClass + '" ' +
            'data-sort-column="' + column + '" aria-label="' + escapeHtml(accessibleLabel) + '">' +
            "<span>" + escapedLabel + "</span>" + sortIcon + "</button></th>";
    }

    function getPageDefaultSort(defaultSort, pageHasYearMetadata, pageHasSeasonMetadata) {
        defaultSort = defaultSort || { column: "anime", direction: "asc" };
        if (
            (defaultSort.column === "year" && !pageHasYearMetadata) ||
            (defaultSort.column === "season" && !pageHasSeasonMetadata)
        ) {
            return { column: "anime", direction: "asc" };
        }
        return {
            column: defaultSort.column,
            direction: defaultSort.direction
        };
    }

    function createStates(defaultSort) {
        defaultSort = defaultSort || {
            column: "anime",
            direction: "asc"
        };
        var states = {};
        ["anime", "ongoing", "movie", "episode", "insert"].forEach(function (tableName) {
            states[tableName] = {
                column: defaultSort.column,
                direction: defaultSort.direction
            };
        });
        return states;
    }

    function updateState(states, tableName, column) {
        if (!Object.prototype.hasOwnProperty.call(columns, column)) {
            throw new Error("Unsupported table sort column: " + column);
        }

        var current = states[tableName];
        var direction = current && current.column === column && current.direction === "asc" ?
            "desc" : "asc";
        states[tableName] = {
            column: column,
            direction: direction
        };
        return states[tableName];
    }

    function hasMultipleRows(rows) {
        return Array.isArray(rows) && rows.length > 1;
    }

    function compareValues(left, right) {
        if (left === right) {
            return 0;
        }
        if (typeof left === "string" && typeof right === "string") {
            var leftLower = left.toLowerCase();
            var rightLower = right.toLowerCase();
            if (leftLower === rightLower) {
                return 0;
            }
            return leftLower < rightLower ? -1 : 1;
        }
        return left < right ? -1 : 1;
    }

    function compareWithDirection(left, right, direction, compare) {
        var leftBlank = left == null || (typeof left === "string" && left.trim() === "");
        var rightBlank = right == null || (typeof right === "string" && right.trim() === "");
        if (leftBlank || rightBlank) {
            if (leftBlank && rightBlank) {
                return 0;
            }
            return (leftBlank ? 1 : -1) * direction;
        }

        return (compare || compareValues)(left, right) * direction;
    }

    function compareEpisodes(left, right) {
        var leftText = left == null ? "" : String(left);
        var rightText = right == null ? "" : String(right);
        var leftNumber = /^(\d+(?:\.\d+)?)/.exec(leftText);
        var rightNumber = /^(\d+(?:\.\d+)?)/.exec(rightText);

        if (leftNumber && rightNumber) {
            var numberOrder = compareValues(Number(leftNumber[1]), Number(rightNumber[1]));
            if (numberOrder !== 0) {
                return numberOrder;
            }
        }
        return compareValues(leftText, rightText);
    }

    function compareTypes(left, right) {
        var leftOrder = typeOrder[left] || 99;
        var rightOrder = typeOrder[right] || 99;
        var orderDifference = compareValues(leftOrder, rightOrder);
        if (orderDifference === 0 && leftOrder === 99) {
            return compareValues(left, right);
        }
        return orderDifference;
    }

    function getSongArtistText(row) {
        var lastIndex = Math.min(row.length, 5);
        var song = row[lastIndex - 2];
        var artist = row[lastIndex - 1];
        if (song == "" && artist == "") {
            return "";
        }
        return '"' + String(song) + '" by ' + String(artist);
    }

    function getSongType(row) {
        return row[Math.min(row.length, 5) - 3];
    }

    function sortRows(rows, state) {
        if (!Array.isArray(rows)) {
            return rows;
        }

        var column = state && columns[state.column];
        if (
            typeof column !== "number" &&
            (!state || ["songArtist", "season", "year"].indexOf(state.column) < 0)
        ) {
            return rows.slice();
        }

        var direction = state.direction === "desc" ? -1 : 1;
        return rows.map(function (row, index) {
            return { row: row, index: index };
        }).sort(function (left, right) {
            if (state.column === "anime") {
                var animeOrder = compareWithDirection(
                    left.row[0],
                    right.row[0],
                    direction
                );
                if (animeOrder !== 0) {
                    return animeOrder;
                }

                var leftType = typeOrder[getSongType(left.row)] || 99;
                var rightType = typeOrder[getSongType(right.row)] || 99;
                if (leftType !== rightType) {
                    return leftType - rightType;
                }
                return left.index - right.index;
            }

            if (state.column === "type") {
                var leftType = getSongType(left.row);
                var rightType = getSongType(right.row);
                var typeOrderDifference = compareWithDirection(
                    leftType,
                    rightType,
                    direction,
                    compareTypes
                );
                return typeOrderDifference === 0 ?
                    left.index - right.index : typeOrderDifference;
            }

            if (state.column === "episode") {
                var episodeOrder = compareWithDirection(
                    left.row[1],
                    right.row[1],
                    direction,
                    compareEpisodes
                );
                return episodeOrder === 0 ?
                    left.index - right.index : episodeOrder;
            }

            if (state.column === "songArtist") {
                var songArtistOrder = compareWithDirection(
                    getSongArtistText(left.row),
                    getSongArtistText(right.row),
                    direction
                );
                return songArtistOrder === 0 ?
                    left.index - right.index : songArtistOrder;
            }

            if (state.column === "year" || state.column === "season") {
                var leftValue = state.column === "year" ?
                    ChartFilters.getYearValue(left.row) :
                    ChartFilters.getSeasonSortValue(left.row);
                var rightValue = state.column === "year" ?
                    ChartFilters.getYearValue(right.row) :
                    ChartFilters.getSeasonSortValue(right.row);
                var valueOrder = compareWithDirection(leftValue, rightValue, direction);
                return valueOrder === 0 ?
                    left.index - right.index : valueOrder;
            }

            var leftValue = left.row[column];
            var rightValue = right.row[column];
            var valueOrder = compareWithDirection(leftValue, rightValue, direction);
            if (valueOrder === 0) {
                return left.index - right.index;
            }
            return valueOrder;
        }).map(function (item) {
            return item.row;
        });
    }

    return {
        createStates: createStates,
        getSortColumn: getSortColumn,
        getPageDefaultSort: getPageDefaultSort,
        hasMultipleRows: hasMultipleRows,
        headerCell: headerCell,
        sortRows: sortRows,
        updateState: updateState
    };
})();

tableSortStates = TableSort.createStates();
