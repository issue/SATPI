// Light/Dark theme support.
// Load this script in the <head>, so the right theme is set before the page is drawn.
(function () {
	'use strict';

	const KEY = 'satpi-theme';
	const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

	// 'light', 'dark' or 'system' (nothing saved, the theme of the system is used)
	function mode() {
		try {
			const saved = localStorage.getItem(KEY);
			if (saved === 'dark' || saved === 'light') {
				return saved;
			}
		} catch (e) {
			// Storage not available
		}
		return 'system';
	}

	function apply() {
		const m = mode();
		const theme = (m === 'system') ? ((media && media.matches) ? 'dark' : 'light') : m;
		document.documentElement.setAttribute('data-theme', theme);
	}

	function setMode(m) {
		try {
			if (m === 'system') {
				localStorage.removeItem(KEY);
			} else {
				localStorage.setItem(KEY, m);
			}
		} catch (e) {
			// Storage not available, theme is just not remembered
		}
		apply();
	}

	function get() {
		return document.documentElement.getAttribute('data-theme') || 'light';
	}

	apply();

	// Follow the system when it changes its theme
	if (media && media.addEventListener) {
		media.addEventListener('change', apply);
	}

	window.SatPITheme = { get: get, mode: mode, setMode: setMode };
})();
