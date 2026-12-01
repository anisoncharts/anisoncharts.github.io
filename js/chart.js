var dict = {'newAnime': 'table1', 'ongoingAnime': 'table2', 'movieSongs': 'table3', 'specialSongs': 'table4', 'insertSongs': 'table5'}
var revDict = {'table1': 'newAnime', 'table2': 'ongoingAnime', 'table3': 'movieSongs', 'table4': 'specialSongs', 'table5': 'insertSongs'}
var tableSortStates;

window.onload=function() {
	if (typeof(Storage) !== "undefined") {
		var style = document.getElementById("displayType");
		var exact = document.getElementById("exactMatch");

		if (localStorage.displayType !== undefined && style.value) {
			style.value = localStorage.displayType
		}

		if (localStorage.exactMatch !== null && exact !== null) {
			if (localStorage.exactMatch == 'true') {
				exact.checked = true;
			} else {
				exact.checked = false;
			}
			$("#exactMatch").change();
		} else {
			reloadTable('');
		}
	} else {
		reloadTable('');
	}
	$('#tableContainer').show();
}

var searchQuery = '';

$(document).on(
    "click",
    "#table1 .table-sort, #table2 .table-sort, #table3 .table-sort, #table4 .table-sort, #table5 .table-sort",
    function () {
        var tableName = $(this).closest("table").attr("id");
        var column = $(this).attr("data-sort-column");
        TableSort.updateState(tableSortStates, tableName, column);
        formatTable(obj[revDict[tableName]], tableName, searchQuery);
    }
);

$(".show").change(function() {
    if($(this).is(':checked') && ($('#' + dict[this.value] + " tr").length > 1)){
        $('#' + dict[this.value]).show();
    } else {
        $('#' + dict[this.value]).hide();
    }
});

$("#showonly").change(function() {
    var showType = $("#showonly").children("option:selected").val();
    for(var key in dict) {
        formatTable(obj[key], dict[key], searchQuery)
    }
});

$("#exactMatch").change(function() {
	localStorage.exactMatch = $("#exactMatch").is(':checked');
    if ($("#exactMatch").is(':checked') && (window.location.href.indexOf("anime") >= 0 || window.location.href.indexOf("artist") >= 0 )) {
        searchQuery = $("h1").text();
        reloadTable(searchQuery)
    } else {
        reloadTable('')
    }
});


$("#displayType").change(function() {
    var displayType = $(this).children("option:selected").val();
	localStorage.displayType = displayType;
    var selectedYear = $("#year").children("option:selected").val();
    if (selectedYear == 'All') {
        searchQuery = 'SearchEverything';
    }
    for(var key in dict) {
        formatTable(obj[key], dict[key], searchQuery)
    }
});

var obj;
function reloadTable(search) {
    if($(".data").length == 0) {
        try {
            $('.filter-button').hide();
		} catch(err) {
        }
    } else {
        var text = ($('.data').text());
        obj = JSON.parse(text);
        for(var key in dict) {
            formatTable(obj[key], dict[key], search);
        }
    }
}

function formatTable(fullData, tableName, search) {
    var showType = $("#showonly").children("option:selected").val();
    var tableData = [];
    var filteredData = [];
    var identifiers = [" (EP", " (BD", " (DVD", " (LD"];

    if (showType == 'All') {
        tableData = fullData;
    } else {
        if (typeof fullData !== "undefined") {
            fullData.forEach(function(data) {
                cols = Math.min(data.length, 5)
                if (data[[cols - 3]] == showType) {
                    tableData.push(data);
                }
            });
        }
    }
    if (search != '') {
        if (typeof tableData !== "undefined") {
            tableData.forEach(function(data) {
                animeName = asSearchText(data[0]).trim();
                songName = asSearchText(data[3]).trim();
                artistName = asSearchText(data[4]).trim();
                /* removing names from unrelated searches */
                if (window.location.href.indexOf("anime") < 0) {
                    animeName = ''
                }
                if (window.location.href.indexOf("artist") < 0) {
                    artistName = ''
                }
                identifiers.forEach(identifier => {
                    index = animeName.indexOf(identifier);
                    if (index > 0) {
                        animeName = animeName.substring(0, index);
                    }
                });

                songName = ''
                search = search.trim();

                if ($("#exactMatch").is(':checked')) {
                    if (songName == search || animeName == search || artistName == search) {
                        filteredData.push(data);
                    }
                } else {
                    if (songName.toUpperCase().includes(search.toUpperCase()) || animeName.toUpperCase().includes(search.toUpperCase()) || artistName.toUpperCase().includes(search.toUpperCase()) || checkReverseNames(artistName, search)) {
                        filteredData.push(data);
                    } else if (search == "SearchEverything") {
                        filteredData.push(data);
                    }
                }
            });
            tableData = filteredData;
        }
    }

    tableData = TableSort.sortRows(tableData, tableSortStates[tableName]);

    var content = '';

    var displayType = $("#displayType").children("option:selected").val();
    if (displayType == 'normal') {
		$('#table4').addClass('normal');
		$('#table5').addClass('normal');
        content += styleNormalTable(tableData, tableName, search);
    } else if (displayType == 'simple') {
		$('#table4').removeClass('normal');
		$('#table5').removeClass('normal');
        content += styleSimpleTable(tableData, tableName, search);
    }

    $('#' + tableName + ' thead, #' + tableName + ' tbody').remove();
    createTableHead(tableName, displayType, TableSort.hasMultipleRows(tableData));
    if (tableData && tableData.length > 0) {
        $('#' + tableName).append(content);
        if ($('#' + revDict[tableName]).is(":checked")){
            $('#' + tableName).show();
        } else {
            $('#' + tableName).hide();
        }
    } else {
        $('#' + tableName).hide();
    }

}

function checkReverseNames(artistName, search) {
    artistName = asSearchText(artistName).toUpperCase();
    search = search.replace(/\s{2,}/g, ' ');
    searches = search.toUpperCase().split(' ');
    var i = 0
    if (typeof searches !== "undefined") {
        searches.forEach(function(data){
            if (artistName.includes(data)) {
                i++;
            }
        });
    }
    if (i >= searches.length) {
        return true;
    }
    return false;
}

function asSearchText(value) {
    return value == null ? '' : String(value);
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

function styleNormalTable(tableData, tableName, search) {
    content = ''
    var i = 0;
    var previous = [0, 0, 0, 0, 0];
    if (typeof tableData !== "undefined") {
        tableData.forEach(function(data){
            if (previous[0] == 0) {
                content += "<tbody>";
            }
            cols = Math.min(data.length, 5)
            content += "<tr>";
            content += formatEntry(i, tableData, previous, 0);
            if (tableName == 'table4' || tableName == 'table5') {
                content += "<td>" + data[1] + "</td>";
            }
            content += "<td><span class='" + data[cols - 3] + "'>" + data[cols - 3] + "</span></td>"
            content += formatEntry(i, tableData, previous, cols - 1);
            content += formatEntry(i, tableData, previous, cols - 2);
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

function styleSimpleTable(tableData, tableName, search) {
    content = '';
    var i = 0;
    var previous = [0];
    var types = [];
    if (typeof tableData !== "undefined") {
        tableData.forEach(function(data){
            if (previous[0] == 0) {
                content += "<tbody>";
                rowSpan = getOccurrencess(i, tableData, 0);
                if (rowSpan > 1) {
                    previous[0] = rowSpan - 1;
                }
            } else {
                previous[0] = previous[0] - 1;
            }
            cols = Math.min(data.length, 5)
            content += "<tr>";

            var type = data[cols - 3];
            types.push(type);
            var opNumber = countInArray(type, types);

            // anime name
            if (tableName == 'table1' || tableName == 'table2') {
                content += "<td>" + escapeHtml(data[0]) + " " + type + data[1] + "</td>";
            } else if (tableName == 'table4') {
                content += "<td>" + escapeHtml(data[0]) + " EP " + data[1] + " " + type + "</td>";
            } else if (tableName == 'table5') {
                if (data[1].includes(",") || data[1].includes("-")) {
                    content += "<td>" + escapeHtml(data[0]) + " (EPs " + data[1] + ")</td>";
                } else {
                    content += "<td>" + escapeHtml(data[0]) + " (EP " + data[1] + ")</td>";
                }
            } else {
                // Change (EP 1) to EP 1
                if (typeof data[0] === 'string') {
                    formattedname = data[0].replace(/\((EP \d+)\)/, '$1');
                } else {
                    formattedname = data[0]
                }

                if (data[1] == null) {
                    content += "<td>" + escapeHtml(formattedname) + " " + type + "</td>";
                } else {
                    content += "<td>" + escapeHtml(formattedname) + " " + type + data[1] + "</td>";
                }
            }

            // song and aritst
            if (data[cols - 2] == '' && data[cols - 1] == '') {
                content += '<td></td>';
            } else {
                content += '<td>"' + escapeHtml(data[cols - 2]) + '" by ' + escapeHtml(data[cols - 1]) + '</td>';
            }

            content += "</tr>";
            if (previous[0] == 0) {
                content += "</tdbody>";
                previous = [0, 0, 0, 0, 0];
                types = [];
            }
            i++;
        });
    }
    return content;
}

function formatEntry(i, data, previous, pos) {
    content = "";
    if (previous[pos] == 0) {
        rowSpan = getOccurrencess(i, data, pos);
        if (rowSpan > 1) { // ideally should check previous3 first
            content += "<td rowspan='" + rowSpan + "'>" + escapeHtml(data[i][pos]) + "</td>";
            previous[pos] = rowSpan - 1;
        } else {
            content += "<td>" + escapeHtml(data[i][pos]) + "</td>";
        }
    } else {
        content += "<td class='emptytd'></td>";
        previous[pos] = previous[pos] - 1;
    }
    return content;
}

function getOccurrencess(i, data, pos) {
    occurrences = 1;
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

function countInArray(search, array) {
    var count = array.reduce(function(n, val) {
        return n + (val === search);
    }, 0);
    return count;
}

function createTableHead(tableName, displayType, allowSorting) {
    content = '';
    content += '<thead>';
    content += '<tr>';
    var rowNames = {'head0': '', 'head1': '', 'head2': '', 'head3': '', 'head4': ''};
    var tableNames = [];
    if (displayType == 'normal') {
        switch (tableName) {
            case 'table1':
                tableNames.push('Anime', 'Type', 'Artist', 'Song');
                break;
            case 'table2':
                tableNames.push('Ongoing Anime', 'Type', 'Artist', 'Song');
                break;
            case 'table3':
                tableNames.push('Movies / OVAs', 'Type', 'Artist', 'Song');
                break;
            case 'table4':
                tableNames.push('Single Episode Songs', 'Ep', 'Type', 'Artist', 'Song');
                break;
            case 'table5':
                tableNames.push('Insert Songs', 'Ep', 'Type', 'Artist', 'Song');
        }
    } else if (displayType == 'simple') {
        switch (tableName) {
            case 'table1':
                tableNames.push('Anime', 'Song & Artist');
                break;
            case 'table2':
                tableNames.push('Ongoing Anime', 'Song & Artist');
                break;
            case 'table3':
                tableNames.push('Movies / OVAs', 'Song & Artist');
                break;
            case 'table4':
                tableNames.push('Single Episode Songs', 'Song & Artist');
                break;
            case 'table5':
                tableNames.push('Insert Songs', 'Song & Artist');
        }
    }

    var i = 0;
    for(i = 0; i < tableNames.length; i++) {
        rowNames['head' + i] = tableNames[i];
    }
    for(var key in rowNames) {
        if(rowNames[key] != '') {
            content += TableSort.headerCell(
                rowNames[key],
                tableSortStates[tableName],
                allowSorting
            );
        }
    }
    content += '</tr>';
    $('#' + tableName).append(content);
}

function showFilters() {
    $('.filters').slideToggle();
}

var TableSort = (function () {
    var columns = {
        anime: 0,
        episode: 1,
        type: 2,
        song: 3,
        artist: 4,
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

    function headerCell(label, state, allowSort) {
        var column = getSortColumn(label);
        var escapedLabel = escapeHtml(label);
        if (!column || allowSort === false) {
            return '<th scope="col">' + escapedLabel + "</th>";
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

        return '<th scope="col"' + ariaSort + '><button type="button" class="table-sort' +
            sortedClass + iconlessClass + '" ' +
            'data-sort-column="' + column + '" aria-label="' + escapeHtml(accessibleLabel) + '">' +
            "<span>" + escapedLabel + "</span>" + sortIcon + "</button></th>";
    }

    function createStates() {
        var states = {};
        ["table1", "table2", "table3", "table4", "table5"].forEach(function (tableName) {
            states[tableName] = {
                column: "anime",
                direction: "asc"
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
            (!state || state.column !== "songArtist")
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
        hasMultipleRows: hasMultipleRows,
        headerCell: headerCell,
        sortRows: sortRows,
        updateState: updateState
    };
})();

tableSortStates = TableSort.createStates();
