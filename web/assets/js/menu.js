// Shared navigation (a sidebar, a bar at the bottom on small screens).

// The logo in the navigation (a dish with signal waves, the same drawing as
// assets/images/icons/satpi.svg, but without the background and the name).
var SATPI_LOGO =
	'<svg width="23" height="30" viewBox="24 -7 75 98" aria-hidden="true" focusable="false">' +
	'<path d="M50 64 V88 M38 88 H62" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity="0.5"/>' +
	'<g transform="rotate(35 50 50)">' +
	'<path d="M20 50 Q50 84 80 50 Z" fill="#8fb8e6"/>' +
	'<ellipse cx="50" cy="50" rx="30" ry="7" fill="#1f6feb"/>' +
	'<path d="M50 50 V14" fill="none" stroke="#8fb8e6" stroke-width="3" stroke-linecap="round"/>' +
	'<circle cx="50" cy="12" r="4.5" fill="#ffb703"/>' +
	'</g>' +
	'<g fill="none" stroke="#ffb703" stroke-width="4" stroke-linecap="round">' +
	'<path d="M75.90 7.62 A12 12 0 0 1 83.75 17.85"/>' +
	'<path d="M77.96 1.99 A18 18 0 0 1 89.73 17.33" opacity="0.8"/>' +
	'<path d="M80.01 -3.65 A24 24 0 0 1 95.71 16.81" opacity="0.6"/>' +
	'</g>' +
	'</svg>';

// [id, icon (Font Awesome), label, short label (small screens), link]. The items after 'more' are not shown on small screens.
var SATPI_MENU = [
	['index', 'fa-home', 'Home', 'Home', 'index.html'],
	['frontendoverview', 'fa-binoculars', 'Frontend Overview', 'Overview', 'frontendoverview.html'],
	['frontend', 'fa-stream', 'Frontend', 'Frontend', 'frontend.html'],
	['tables', 'fa-table', 'Tables', 'Tables', 'tables.html'],
	['log', 'fa-list-alt', 'Log', 'Log', 'log.html'],
	['config', 'fa-cogs', 'Configure', 'Config', 'config.html'],
	'more',
	['wiki', 'fa-question', 'Wiki', 'Wiki', 'https://github.com/Barracuda09/SATPI/wiki'],
	['contact', 'fa-envelope-open', 'Contact', 'Contact', 'contact.html'],
	['about', 'fa-info-circle', 'About', 'About', 'about.html']
];

function buildmenu() {
	var menu = '<aside class="sidebar">';
	menu += '<a class="brand" href="https://github.com/Barracuda09/SATPI">' + SATPI_LOGO + 'SatPI</a>';
	menu += '<nav class="nav" aria-label="Main">';
	var more = false;
	SATPI_MENU.forEach(function (item) {
		if (item === 'more') {
			more = true;
			menu += '<div class="nav-label more">Help</div>';
			return;
		}
		var external = item[4].indexOf('https://') === 0;
		menu += '<a id="' + item[0] + '" href="' + item[4] + '"' + (more ? ' class="more"' : '') +
			(external ? ' target="_blank" rel="noopener"' : '') + '><span class="fas ' + item[1] + '"></span>' +
			'<span class="long">' + item[2] + '</span><span class="short">' + item[3] + '</span></a>';
	});
	menu += '</nav>';
	menu += '<div class="sidebar-foot">';
	// Only shown on pages that load theme.js (see initThemeSwitch)
	menu += '<div class="theme-switch" id="themeSwitch" role="group" aria-label="Theme" hidden>' +
		'<button type="button" data-mode="system" title="System theme" aria-label="System theme"><span class="fas fa-desktop"></span></button>' +
		'<button type="button" data-mode="light" title="Light theme" aria-label="Light theme"><span class="fas fa-sun"></span></button>' +
		'<button type="button" data-mode="dark" title="Dark theme" aria-label="Dark theme"><span class="fas fa-moon"></span></button>' +
		'</div>';
	menu += '<span id="Copyright"></span>';
	menu += '</div>';
	menu += '</aside>';
	return menu;
}

function initThemeSwitch() {
	var group = document.getElementById('themeSwitch');
	if (!group || !window.SatPITheme) {
		return;
	}
	var buttons = group.querySelectorAll('button');
	var update = function () {
		var mode = window.SatPITheme.mode();
		buttons.forEach(function (button) {
			button.setAttribute('aria-pressed', button.dataset.mode === mode ? 'true' : 'false');
		});
	};
	buttons.forEach(function (button) {
		button.addEventListener('click', function () {
			window.SatPITheme.setMode(button.dataset.mode);
			update();
		});
	});
	group.hidden = false;
	update();
}

function setMenuItemActive(param) {
	document.getElementById('Copyright').textContent =
		'Copyright \xA9 2014 - ' + (new Date().getFullYear()) + ' Marc Postema';
	var link = document.getElementById(param);
	if (link) {
		link.setAttribute('aria-current', 'page');
	}
	initThemeSwitch();
}
