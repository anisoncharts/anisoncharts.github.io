function buildDirectoryRows(directory, folder) {
    if (!directory || typeof directory !== 'object' || Array.isArray(directory)) {
        throw new Error('Invalid directory data');
    }
    return Object.keys(directory).map(function(name) {
        var slug = directory[name];
        if (!name || typeof slug !== 'string' || !slug) {
            throw new Error('Invalid slug for ' + name);
        }
        return { name: name, address: folder + '/' + slug };
    });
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
    var sourceUrl = tableElement.data('source');
    var folder = sourceUrl.split('/').pop().replace(/\.json(?:[?#].*)?$/, '');
    function showDirectoryError(error) {
        console.error('Unable to load directory data:', error);
        $('<p role="alert"/>').text('Unable to load directory data.').insertBefore(tableElement);
    }
    var table = tableElement.DataTable({
        ajax: {
            url: sourceUrl,
            cache: true,
            dataSrc: function(directory) {
                try {
                    return buildDirectoryRows(directory, folder);
                } catch (error) {
                    showDirectoryError(error);
                    throw error;
                }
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
