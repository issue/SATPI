// Small helpers for the pages (fetch based, no jQuery needed).
(function (global) {
	'use strict';

	const parser = new DOMParser();

	// An error for data that is received, but that can not be used (invalid XML/JSON)
	function invalidDataError(message) {
		const error = new Error(message);
		error.invalidData = true;
		return error;
	}

	// Load and parse an XML document, throws when that fails
	async function fetchXML(url) {
		const response = await fetch(url, { cache: 'no-store' });
		if (!response.ok) {
			throw new Error('HTTP ' + response.status);
		}
		const doc = parser.parseFromString(await response.text(), 'application/xml');
		if (doc.getElementsByTagName('parsererror').length > 0) {
			throw invalidDataError('Invalid XML');
		}
		return doc;
	}

	// Load and parse a JSON document, throws when that fails
	async function fetchJSON(url) {
		const response = await fetch(url, { cache: 'no-store' });
		if (!response.ok) {
			throw new Error('HTTP ' + response.status);
		}
		try {
			return JSON.parse(await response.text());
		} catch (e) {
			throw invalidDataError('Invalid JSON');
		}
	}

	// Get the text of a (nested) element, like xmlText(xml, 'appdata', 'uptime'),
	// returns an empty string when it can not be found
	function xmlText(xml, ...path) {
		let node = xml;
		for (const tag of path) {
			node = node ? node.getElementsByTagName(tag)[0] : null;
		}
		return node ? node.textContent : '';
	}

	// Escape text, so it can be placed in HTML
	function escapeHtml(text) {
		return String(text)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	// Show or hide the warning (element 'connectionLost', with a child 'connection-message')
	// about the connection with the server. 'error' is the error when 'ok' is false.
	function showConnection(ok, error) {
		const banner = document.getElementById('connectionLost');
		if (!banner) {
			return;
		}
		banner.hidden = ok;
		const message = banner.querySelector('.connection-message');
		if (message && !ok) {
			message.textContent = (error && error.invalidData) ?
				'The SatPI server sent invalid data (' + error.message + '), it can not be shown.' :
				'No connection to the SatPI server, retrying...';
		}
	}

	// Create a poll function that uses the given loader (fetchXML or fetchJSON).
	// The data is loaded every 'intervalMs' (the next request is only done when the
	// previous one is finished). Polling is paused while the page is hidden.
	// The warning about the connection is shown/hidden automatically.
	//   onData(document)      called with every loaded document
	//   onStatus(ok, error)   optional, called with true/false when the connection state is known
	function createPoll(loader) {
		return function (url, onData, onStatus, intervalMs) {
			const interval = intervalMs || 2000;
			let running = false;
			let timer = null;

			async function run() {
				if (running) {
					return;
				}
				running = true;
				if (timer !== null) {
					clearTimeout(timer);
					timer = null;
				}
				let doc = null;
				let failure = null;
				try {
					doc = await loader(url);
				} catch (e) {
					failure = e;
				}
				if (doc !== null) {
					showConnection(true);
					if (onStatus) {
						onStatus(true);
					}
					try {
						onData(doc);
					} catch (e) {
						console.error(e);
					}
				} else {
					showConnection(false, failure);
					if (onStatus) {
						onStatus(false, failure);
					}
				}
				running = false;
				if (!document.hidden) {
					timer = setTimeout(run, interval);
				}
			}

			document.addEventListener('visibilitychange', function () {
				if (!document.hidden && !running) {
					run();
				}
			});
			run();
		};
	}

	// The pill next to the page title: Live, Offline or Polling
	function liveState(kind, text) {
		const title = document.querySelector('main h1');
		if (!title) {
			return;
		}
		let pill = document.getElementById('liveState');
		if (!pill) {
			pill = document.createElement('span');
			pill.id = 'liveState';
			title.appendChild(pill);
		}
		pill.className = 'pill ' + kind;
		pill.textContent = text;
	}

	// Live updates with Server-Sent Events. Events: xml, log (whole log) and logadd (new lines).
	// 'fallback' is called when the server has no /events, so the page can poll instead.
	function live(handlers, fallback) {
		function poll() {
			liveState('', 'Polling');
			fallback();
		}
		if (typeof EventSource === 'undefined') {
			poll();
			return;
		}
		let source = null;
		let worked = false;
		let stopped = false;
		let lastEvent = 0;
		// only the events this page uses, like 'events/xml' or 'events/log'
		const wanted = Object.keys(handlers).map(function (name) {
			return name === 'logadd' ? 'log' : name;
		}).filter(function (name, i, all) {
			return all.indexOf(name) === i;
		}).join(',');

		function parse(name, text) {
			if (name === 'xml') {
				const doc = parser.parseFromString(text, 'application/xml');
				if (doc.getElementsByTagName('parsererror').length > 0) {
					throw invalidDataError('Invalid XML');
				}
				return doc;
			}
			try {
				return JSON.parse(text);
			} catch (e) {
				throw invalidDataError('Invalid JSON');
			}
		}

		function connect() {
			if (source !== null || stopped || document.hidden) {
				return;
			}
			source = new EventSource('events/' + wanted);
			lastEvent = Date.now();
			// the server sends a ping every 2 seconds, used for the watchdog below
			source.addEventListener('ping', function () {
				lastEvent = Date.now();
			});
			source.addEventListener('open', function () {
				worked = true;
				showConnection(true);
				liveState('ok live', 'Live');
			});
			source.addEventListener('error', function () {
				if (source.readyState !== EventSource.CLOSED) {
					// the browser reconnects by itself
					showConnection(false);
					liveState('bad', 'Offline');
					return;
				}
				source = null;
				if (!worked) {
					stopped = true;
					poll();
					return;
				}
				showConnection(false);
				liveState('bad', 'Offline');
				setTimeout(connect, 2000);
			});
			Object.keys(handlers).forEach(function (name) {
				source.addEventListener(name, function (event) {
					lastEvent = Date.now();
					let data = null;
					try {
						data = parse(name, event.data);
					} catch (e) {
						showConnection(false, e);
						return;
					}
					showConnection(true);
					liveState('ok live', 'Live');
					try {
						handlers[name](data);
					} catch (e) {
						console.error(e);
					}
				});
			});
		}

		// A restart keeps the connection open for a few seconds without data
		setInterval(function () {
			if (source !== null && Date.now() - lastEvent > 5000) {
				source.close();
				source = null;
				showConnection(false);
				liveState('bad', 'Offline');
				connect();
			}
		}, 1000);

		document.addEventListener('visibilitychange', function () {
			if (document.hidden) {
				if (source !== null) {
					source.close();
					source = null;
				}
			} else {
				connect();
			}
		});
		connect();
	}

	// Send the (changed) SatPI.xml to the server. The header is needed, the server does not
	// accept the change of a page of another site (that can not send this header).
	async function postXML(url, xml) {
		const response = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'text/xml', 'X-Requested-With': 'SatPI' },
			body: new XMLSerializer().serializeToString(xml)
		});
		if (!response.ok) {
			throw new Error(response.status === 403 ?
				'The change is not accepted by the SatPI server (403 Forbidden)' : 'HTTP ' + response.status);
		}
	}

	// Set the text of an element, only when it is changed
	function setText(element, text) {
		text = String(text);
		if (element && element.textContent !== text) {
			element.textContent = text;
		}
	}

	// Show a short message at the bottom of the page, 'kind' is 'bad' for an error
	function toast(message, kind) {
		let box = document.querySelector('.toasts');
		if (!box) {
			box = document.createElement('div');
			box.className = 'toasts';
			box.setAttribute('aria-live', 'polite');
			document.body.appendChild(box);
		}
		const item = document.createElement('div');
		item.textContent = message;
		if (kind) {
			item.className = kind;
		}
		box.appendChild(item);
		setTimeout(function () {
			item.remove();
		}, kind === 'bad' ? 6000 : 3000);
	}

	// The streams (frontends) in SatPI.xml, like [{ id: 'stream1', index: '1', node: <stream1> }]
	function streams(xml) {
		const parent = xml.getElementsByTagName('streams')[0];
		if (!parent) {
			return [];
		}
		return Array.from(parent.children).filter(function (child) {
			return /^stream\d+$/.test(child.tagName);
		}).map(function (child) {
			return { id: child.tagName, index: xmlText(child, 'streamindex'), node: child };
		});
	}

	// The state of a stream: 'disabled', 'idle', 'tuning' or 'streaming'. A stream is streaming
	// when 'status' has FE_HAS_LOCK (16), a tuner has 31 then, the streamer only 16.
	function streamState(stream) {
		if (xmlText(stream, 'enable', 'value') === 'false') {
			return 'disabled';
		}
		if (xmlText(stream, 'attached') !== 'yes') {
			return 'idle';
		}
		return (Number(xmlText(stream, 'status')) & 16) !== 0 ? 'streaming' : 'tuning';
	}

	// The CSS class and the text for a stream state
	const STATE_LABEL = {
		disabled: ['bad', 'Disabled'],
		idle: ['', 'Idle'],
		tuning: ['warn', 'Tuning'],
		streaming: ['ok', 'Streaming']
	};

	// The tabs to choose a frontend (element 'tabs'). The tab is also in the URL, like #stream2.
	//   onSelect(id)   called when another frontend is chosen
	//   canLeave()     optional, false when the shown frontend should stay
	function frontendTabs(onSelect, canLeave) {
		const tabs = document.getElementById('tabs');
		let count = -1;
		let current = null;

		function fromHash() {
			let hash = '';
			try {
				hash = decodeURIComponent(location.hash.substring(1)).trim();
			} catch (e) {
				// Invalid URL
			}
			return /^stream\d+$/.test(hash) ? hash : null;
		}

		function mark() {
			tabs.querySelectorAll('button').forEach(function (button) {
				button.setAttribute('aria-selected', button.dataset.stream === current ? 'true' : 'false');
			});
		}

		function select(id) {
			if (!/^stream\d+$/.test(id) || id === current) {
				return;
			}
			if (canLeave && !canLeave()) {
				history.replaceState(null, '', '#' + current);
				return;
			}
			current = id;
			history.replaceState(null, '', '#' + id);
			mark();
			onSelect(id);
		}

		tabs.setAttribute('role', 'tablist');
		tabs.addEventListener('click', function (event) {
			const button = event.target.closest('button[data-stream]');
			if (button) {
				select(button.dataset.stream);
			}
		});
		window.addEventListener('hashchange', function () {
			const id = fromHash();
			if (id !== null) {
				select(id);
			}
		});
		current = fromHash();

		return {
			current: function () {
				return current;
			},
			// Create the tabs (only when the number of frontends is changed) and show their state.
			// Without a frontend in the URL, 'first' (or the first frontend) is shown.
			update: function (xml, first) {
				const list = streams(xml);
				if (list.length !== count) {
					count = list.length;
					tabs.innerHTML = list.map(function (stream) {
						return '<button type="button" role="tab" data-stream="' + stream.id + '"><span class="dot"></span>Frontend ' +
							escapeHtml(stream.index) + '</button>';
					}).join('');
				}
				list.forEach(function (stream) {
					const button = tabs.querySelector('[data-stream="' + stream.id + '"]');
					const label = STATE_LABEL[streamState(stream.node)];
					button.querySelector('.dot').className = 'dot ' + label[0];
					button.title = label[1];
				});
				if (current === null && list.length > 0) {
					current = first || list[0].id;
					onSelect(current);
				}
				mark();
			}
		};
	}

	global.SatPI = {
		fetchXML: fetchXML,
		fetchJSON: fetchJSON,
		xmlText: xmlText,
		escapeHtml: escapeHtml,
		showConnection: showConnection,
		poll: createPoll(fetchXML),
		pollJSON: createPoll(fetchJSON),
		live: live,
		postXML: postXML,
		setText: setText,
		toast: toast,
		streams: streams,
		streamState: streamState,
		STATE_LABEL: STATE_LABEL,
		frontendTabs: frontendTabs
	};
})(window);
