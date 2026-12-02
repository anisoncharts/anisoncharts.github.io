// Directory data and page addresses
function buildDirectoryRows(rows, sourceUrl) {
    var fileName = sourceUrl.split('/').pop().replace(/\.json(?:[?#].*)?$/, '');
    var usedUrls = Object.create(null);
    usedUrls['index.html'] = true;

    return rows.reduce(function(result, row) {
        if (typeof row !== 'string') {
            result.push(row);
            return result;
        }
        if (row === '') {
            return result;
        }

        var safeName = row
            .replace(/[^A-Za-z0-9_-]/g, '-')
            .toLowerCase()
            .replace(/-+/g, '-');
        while (safeName.charAt(0) === '_' || safeName.charAt(0) === '-') {
            if (safeName.length > 1) {
                safeName = safeName.slice(1);
            } else {
                break;
            }
        }

        var suffix = 2;
        while (usedUrls[safeName]) {
            safeName += '-' + suffix;
            suffix += 1;
        }
        usedUrls[safeName] = true;

        result.push({
            name: row,
            address: fileName + '/' + safeName
        });
        return result;
    }, []);
}

// Directory table and alphabet filter
$(document).ready(function() {
    var alphabetSearch = '';

    $.fn.dataTable.ext.search.push(function(settings, searchData) {
        if (!alphabetSearch) {
            return true;
        }

        return searchData[0].charAt(0).toUpperCase() === alphabetSearch;
    });

    var tableElement = $('#dataTable');
    var table = tableElement.DataTable({
        ajax: {
            url: tableElement.data('source'),
            cache: true,
            dataSrc: function(rows) {
                return buildDirectoryRows(rows, tableElement.data('source'));
            }
        },
        columns: [{
            data: 'name',
            fnCreatedCell: function(nTd, sData, oData) {
                var link = $('<a/>')
                    .attr('href', '../' + oData.address)
                    .text(oData.name);
                $(nTd).empty().append(link);
            }
        }],
        language: {
            infoFiltered: '(filtered from _MAX_)'
        },
        pageLength: 25
    });

    // Alphabet controls
    var alphabet = $('<div class="alphabet"/>');

    $('<span class="active"/>')
        .data('letter', '')
        .html('All')
        .appendTo(alphabet);

    for (var i = 0; i < 26; i++) {
        var letter = String.fromCharCode(65 + i);

        $('<span/>')
            .data('letter', letter)
            .html(letter)
            .appendTo(alphabet);
    }

    alphabet.insertBefore(table.table().container());

    alphabet.on('click', 'span', function() {
        alphabet.find('.active').removeClass('active');
        $(this).addClass('active');

        alphabetSearch = $(this).data('letter');
        table.draw();
    });
});
