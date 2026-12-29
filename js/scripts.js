/********************** Settings **********************/

// Paste your Google Apps Script web app URL here (it ends in /exec).
// This is NOT the address of the Google Sheet itself.
var RSVP_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyP-6cLJb6Nc-QI881AaIVxOJlBIOyUi68cWHhD5nLNWSghAvYqz-dZuAhKL2uzUAm9OA/exec';

// That script (google-script/Code.gs) looks invites up in the private "guestlist" tab.

$(document).ready(function () {

    /***************** Waypoints ******************/

    $('.wp1').waypoint(function () {
        $('.wp1').addClass('animated fadeInLeft');
    }, {
        offset: '75%'
    });
    $('.wp2').waypoint(function () {
        $('.wp2').addClass('animated fadeInRight');
    }, {
        offset: '75%'
    });
    $('.wp3').waypoint(function () {
        $('.wp3').addClass('animated fadeInLeft');
    }, {
        offset: '75%'
    });
    $('.wp4').waypoint(function () {
        $('.wp4').addClass('animated fadeInRight');
    }, {
        offset: '75%'
    });
    $('.wp5').waypoint(function () {
        $('.wp5').addClass('animated fadeInLeft');
    }, {
        offset: '75%'
    });
    $('.wp6').waypoint(function () {
        $('.wp6').addClass('animated fadeInRight');
    }, {
        offset: '75%'
    });
    $('.wp7').waypoint(function () {
        $('.wp7').addClass('animated fadeInUp');
    }, {
        offset: '75%'
    });
    $('.wp8').waypoint(function () {
        $('.wp8').addClass('animated fadeInLeft');
    }, {
        offset: '75%'
    });
    $('.wp9').waypoint(function () {
        $('.wp9').addClass('animated fadeInRight');
    }, {
        offset: '75%'
    });

    /***************** Initiate Flexslider ******************/
    $('.flexslider').flexslider({
        animation: "slide"
    });

    /***************** Initiate Fancybox ******************/

    $('.single_image').fancybox({
        padding: 4
    });

    $('.fancybox').fancybox({
        padding: 4,
        width: 1000,
        height: 800
    });

    /***************** Tooltips ******************/
    $('[data-toggle="tooltip"]').tooltip();

    /***************** Nav Transformicon ******************/

    /* When user clicks the Icon */
    $('.nav-toggle').click(function () {
        $(this).toggleClass('active');
        $('.header-nav').toggleClass('open');
        event.preventDefault();
    });
    /* When user clicks a link */
    $('.header-nav li a').click(function () {
        $('.nav-toggle').toggleClass('active');
        $('.header-nav').toggleClass('open');

    });

    /***************** Header BG Scroll ******************/

    $(function () {
        $(window).scroll(function () {
            var scroll = $(window).scrollTop();

            if (scroll >= 20) {
                $('section.navigation').addClass('fixed');
                $('header').css({
                    "border-bottom": "none",
                    "padding": "35px 0"
                });
                $('header .member-actions').css({
                    "top": "26px",
                });
                $('header .navicon').css({
                    "top": "34px",
                });
            } else {
                $('section.navigation').removeClass('fixed');
                $('header').css({
                    "border-bottom": "solid 1px rgba(255, 255, 255, 0.2)",
                    "padding": "50px 0"
                });
                $('header .member-actions').css({
                    "top": "41px",
                });
                $('header .navicon').css({
                    "top": "48px",
                });
            }
        });
    });
    /***************** Smooth Scrolling ******************/

    $(function () {

        $('a[href*=#]:not([href=#])').click(function () {
            if (location.pathname.replace(/^\//, '') === this.pathname.replace(/^\//, '') && location.hostname === this.hostname) {

                var target = $(this.hash);
                target = target.length ? target : $('[name=' + this.hash.slice(1) + ']');
                if (target.length) {
                    $('html,body').animate({
                        scrollTop: target.offset().top - 90
                    }, 2000);
                    return false;
                }
            }
        });

    });

    /********************** Toggle Map Content **********************/
    $('.btn-show-map').click(function () {
        $('#map-content').toggleClass('toggle-map-content');
        $('#btn-show-content').toggleClass('toggle-map-content');
    });
    $('#btn-show-content').click(function () {
        $('#map-content').toggleClass('toggle-map-content');
        $('#btn-show-content').toggleClass('toggle-map-content');
    });

    /********************** Add to Calendar **********************/
    var myCalendar = createCalendar({
        options: {
            class: '',
            // You can pass an ID. If you don't, one will be generated for you
            id: ''
        },
        data: {
            // Event title
            title: "Lorem and Ipsum's Wedding",

            // Event start date (2 PM Pacific)
            start: new Date('2027-08-20T14:00:00-07:00'),

            // Event duration (IN MINUTES)
            // duration: 120,

            // You can also choose to set an end time
            // If an end time is set, this will take precedence over duration
            // Placeholder: 10 PM Pacific
            end: new Date('2027-08-20T22:00:00-07:00'),

            // Event Address
            address: 'Saint Gregory the Great Catholic Church, 11451 Blue Cypress Drive, San Diego, CA 92131',

            // Event Description
            description: "Ceremony at 2 PM. Reception at 4 PM at Enchanted Hills Estate, 14213 CA-76, Pala, CA 92059, https://www.enchantedhillsestate.com"
        }
    });

    $('#add-to-cal').html(myCalendar);


    /********************** RSVP **********************/
    var inviteKey = '';

    // Sends one request to the Google script. onError gets a message to show the guest.
    function callScript(data, onSuccess, onError) {
        if (!RSVP_SCRIPT_URL) {
            onError('RSVPs are not open yet.');
            return;
        }
        $.post(RSVP_SCRIPT_URL, data)
            .done(function (res) {
                if (res && res.result === 'success') {
                    onSuccess(res);
                } else {
                    onError((res && res.message) || 'Something went wrong. Please try again.');
                }
            })
            .fail(function () {
                onError('There is some issue with the server. Please try again.');
            });
    }

    function showAlert(wrapper, type, msg) {
        $(wrapper).html(alert_markup(type, '<span class="msg"></span>')).find('.msg').text(msg);
    }

    function setBusy(form, busy) {
        $(form).find('button').prop('disabled', busy);
    }

    function answerSelect(field, label, guest, required) {
        return $('<select class="guest-field">')
            .attr({name: field, 'aria-label': label + ' for ' + guest.name})
            .prop('required', required)
            .append($('<option value="">').text(label + '?' + (required ? ' *' : '')),
                $('<option value="Yes">').text(label + ': Yes'), $('<option value="No">').text(label + ': No'));
    }

    // One row per guest. The first one is the person filling this in, so their answers are required.
    function guestRow(guest, isYou) {
        var row = $('<div class="guest-row">').data('name', guest.name);
        var name = $('<div class="guest-name">').text(guest.name);
        if (guest.replied) {
            name.append('<small>Already replied. New answers replace the old ones.</small>');
        }
        row.append(name,
            answerSelect('reception', 'Reception', guest, isYou),
            answerSelect('wedding', 'Wedding', guest, isYou),
            $('<input class="guest-field" name="dietary" maxlength="500" placeholder="Dietary restrictions">')
                .attr('aria-label', 'Dietary restrictions for ' + guest.name));
        if (isYou) {
            row.append($('<input class="guest-field" type="email" name="contact" placeholder="Your email *" required>')
                .attr('aria-label', 'Your email'));
        } else {
            row.append($('<input class="guest-field" type="email" name="email" placeholder="Or email them">')
                .attr('aria-label', 'Email the invite to ' + guest.name));
            // Either answer for this guest or email them: an email turns the answers off,
            // and once one answer is given the other is required too
            row.on('input change', function () {
                var emailing = !!$.trim(row.find('[name=email]').val());
                var answers = row.find('select, [name=dietary]').prop('disabled', emailing);
                var started = !emailing && answers.filter(function () {
                    return !!$.trim(this.value);
                }).length > 0;
                row.find('select').prop('required', started);
            });
        }
        return row;
    }

    // Step 1: look up the invite, then show everyone on it (or only onlyName)
    function lookup(onlyName) {
        var form = $('#rsvp-form');
        inviteKey = $.trim($('#invite_key').val());
        showAlert('#alert-wrapper', 'info', 'Just a sec! We are finding your invite.');
        setBusy(form, true);
        callScript({action: 'lookup', key: inviteKey}, function (res) {
            setBusy(form, false);
            $('#alert-wrapper, #guest-alert').html('');
            var only = $.grep(res.guests, function (g) {
                return g.name === onlyName;
            });
            var guests = only.length ? only : res.guests;
            $('#guest-form')[0].reset();
            $('#email-hint').toggle(guests.length > 1);
            $('#guest-rows').empty().append($.map(guests, function (g, i) {
                return guestRow(g, i === 0);
            }));
            $('#guest-modal').modal('show');
        }, function (msg) {
            setBusy(form, false);
            showAlert('#alert-wrapper', 'danger', msg);
        });
    }

    $('#rsvp-form').on('submit', function (e) {
        e.preventDefault();
        lookup();
    });

    // Step 2: send everything at once. Guests left blank are skipped.
    $('#guest-form').on('submit', function (e) {
        e.preventDefault();
        var form = $(this), answers = [];
        $('#guest-rows .guest-row').each(function () {
            var row = $(this), answer = {name: row.data('name')};
            var email = $.trim(row.find('[name=email]').val());
            if (email) {
                answer.email = email;
            } else if (row.find('[name=wedding]').val()) {
                $.each(['reception', 'wedding', 'dietary', 'contact'], function (_, field) {
                    answer[field] = row.find('[name=' + field + ']').val();
                });
            } else {
                return;
            }
            answers.push(answer);
        });

        showAlert('#guest-alert', 'info', 'Just a sec! We are saving your RSVP.');
        setBusy(form, true);
        callScript({action: 'submit', key: inviteKey, answers: JSON.stringify(answers)}, function (res) {
            setBusy(form, false);
            $('#not-sent').html('');
            if (res.notSent && res.notSent.length) {
                showAlert('#not-sent', 'warning', "Your RSVP is saved, but we couldn't email the invite to " +
                    res.notSent.join(', ') + '. Please share your invite key with them instead.');
            }
            $('#confirmed').toggle(!!res.confirmed);
            $('#guest-modal').one('hidden.bs.modal', function () {
                $('#rsvp-modal').modal('show');
            }).modal('hide');
        }, function (msg) {
            setBusy(form, false);
            showAlert('#guest-alert', 'danger', msg);
        });
    });

    // Links in emailed invites fill in the key and show only that guest
    function urlParam(name) {
        var match = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
        try {
            return match ? decodeURIComponent(match[1]) : '';
        } catch (err) {
            return '';
        }
    }

    if (urlParam('invite')) {
        $('#invite_key').val(urlParam('invite'));
        lookup(urlParam('guest'));
    }

});

/********************** Extras **********************/

// alert_markup
function alert_markup(alert_type, msg) {
    return '<div class="alert alert-' + alert_type + '" role="alert">' + msg + '<button type="button" class="close" data-dismiss="alert" aria-label="Close"><span>&times;</span></button></div>';
}
