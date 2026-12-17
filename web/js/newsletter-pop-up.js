/*
 * Newsletter sign-up pop-up
 * A couple of notes:
 *
 * Because we want a pop-up that won't annoy users it will display when:
 * - User has scrolled pass `MIN_SCROLL_DEPTH` in this case 55% of the page.
 * - User has spent at least `SECONDS_AFTER_SCROLL` seconds after scrolling `MIN_SCROLL_DEPTH`.
 * - it won't appear again for SNOOZE_DAYS;
 * 
 * To test it run this on the console and a private window:
 * localStorage.removeItem('mysociety-newsletter-pop-up')
 */

(function () {
    'use strict';

    var CONFIG = {
        STORAGE_KEY: 'mysociety-newsletter-pop-up',
        SECONDS_AFTER_SCROLL: 1,
        MIN_SCROLL_DEPTH: 0.50,   // proportion of the page scrolled past
        SCROLL_IDLE_MS: 0,     // wait for scrolling to stop before showing
        SNOOZE_DAYS: 0
    };

    var popUp = document.querySelector('.js-newsletter-pop-up');
    if (!popUp) { return; }

    var closeButton = popUp.querySelector('.js-newsletter-pop-up-close');
    var form = popUp.querySelector('form');
    var emailInput = form ? form.querySelector('input[type="email"]') : null;

    var timeOk = false;
    var scrollOk = false;
    var isShown = false;
    var isScrolling = false;
    var timerStarted = false;
    var idleTimer;

    function readState() {
        try {
            return JSON.parse(window.localStorage.getItem(CONFIG.STORAGE_KEY)) || null;
        } catch (e) {
            return null;
        }
    }

    function saveState(extra) {
        var state = { t: Date.now() };
        for (var key in extra) {
            if (extra.hasOwnProperty(key)) { state[key] = extra[key]; }
        }
        try {
            window.localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
    }

    function shouldSkip() {
        var state = readState();
        var snoozeMs = CONFIG.SNOOZE_DAYS * 24 * 60 * 60 * 1000;

        if (state && state.subscribed) { return true; }
        if (state && state.t && (Date.now() - state.t) < snoozeMs) { return true; }

        // Check if the user is already subscribed.
        if (/utm_medium=email|utm_source=mailchimp/i.test(window.location.search)) {
            saveState({ subscribed: true });
            return true;
        }

        return false;
    }

    function emit(name) {
        var event;
        try {
            event = new CustomEvent('newsletter-pop-up:' + name);
        } catch (e) {
            event = document.createEvent('CustomEvent');
            event.initCustomEvent('newsletter-pop-up:' + name, false, false, null);
        }
        document.dispatchEvent(event);
    }

    function isShortPage() {
        return document.documentElement.scrollHeight <= window.innerHeight * 1.5;
    }

    // Let's avoid the pop-up from showing if someone is typing.
    function userIsTyping() {
        var el = document.activeElement;
        return el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    }

    // The SECONDS_AFTER_SCROLL wait only starts once the user has scrolled far enough.
    function startTimer() {
        if (timerStarted) { return; }
        timerStarted = true;

        setTimeout(function () {
            timeOk = true;
            maybeShow();
        }, CONFIG.SECONDS_AFTER_SCROLL * 1000);
    }

    function onScroll() {
        var doc = document.documentElement;
        var scrolled = (window.pageYOffset + window.innerHeight) / doc.scrollHeight;

        if (scrolled >= CONFIG.MIN_SCROLL_DEPTH) {
            scrollOk = true;
            startTimer();
        }

        isScrolling = true;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(function () {
            isScrolling = false;
            maybeShow();
        }, CONFIG.SCROLL_IDLE_MS);
    }

    function maybeShow() {
        // Don't display if we are already showing it or the time threshold has not been reached.
        if (isShown || !timeOk) { return; }
        // Don't display if the scrolling distance has not been reached.
        if (!scrollOk) { return; }
        // Don't display while they're mid-scroll, it will be checked again when they stop.
        if (isScrolling) { return; }
        // Don't display if the user is typing
        if (userIsTyping()) { return; }

        show();
    }

    function show() {
        isShown = true;
        window.removeEventListener('scroll', onScroll);

        saveState({});

        popUp.hidden = false;
        popUp.offsetHeight;
        popUp.classList.add('is-visible');

        emit('shown');
    }

    function close(reason) {
        if (!isShown) { return; }
        isShown = false;

        popUp.classList.remove('is-visible');

        var hide = function () { popUp.hidden = true; };
        var reducedMotion = window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (reducedMotion) {
            hide();
        } else {
            popUp.addEventListener('transitionend', function handler(e) {
                if (e.target !== popUp) { return; }
                popUp.removeEventListener('transitionend', handler);
                hide();
            });
            setTimeout(hide, 500);
        }

        if (reason) { emit(reason); }
    }

    function showError(message) {
        clearError();
        var error = document.createElement('p');
        error.className = 'mailchimp-signup__error js-newsletter-pop-up-error';
        error.setAttribute('role', 'alert');
        error.textContent = message;
        form.appendChild(error);
    }

    function clearError() {
        var existing = form.querySelector('.js-newsletter-pop-up-error');
        if (existing) { existing.parentNode.removeChild(existing); }
    }

    function onSubmit(e) {
        var value = emailInput ? emailInput.value.trim() : '';

        if (!value || (emailInput.checkValidity && !emailInput.checkValidity())) {
            e.preventDefault();
            showError('Please enter a valid email address.');
            emailInput.focus();
            return;
        }

        clearError();
        saveState({ subscribed: true });
        emit('submitted');

        setTimeout(function () { close(); }, 300);
    }

    if (shouldSkip()) { return; }

    if (closeButton) {
        closeButton.addEventListener('click', function () { close('closed'); });
    }

    document.addEventListener('keydown', function (e) {
        if (isShown && (e.key === 'Escape' || e.key === 'Esc')) {
            close('closed');
        }
    });

    if (form) {
        form.addEventListener('submit', onSubmit);
        if (emailInput) { emailInput.addEventListener('input', clearError); }
    }

    window.addEventListener('scroll', onScroll, { passive: true });

    // Short pages can't be scrolled far enough, so start the wait straight away.
    if (isShortPage()) {
        scrollOk = true;
        startTimer();
    }
})();
