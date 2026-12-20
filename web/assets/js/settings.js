// Values and settings of SatPI.xml in a page. An element with data-path (like "stream1 enable")
// shows that element of SatPI.xml: its text, or an input field when it is a setting. The changed
// settings are only sent with 'Save'.
(function (global) {
	'use strict';

	const IP_FORMAT = /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;

	const FORMATS = {
		// 0x050C is version 5.12
		version: function (value) {
			const v = parseInt(value, 16);
			return isNaN(v) ? value : (v >> 8) + '.' + (v & 0xFF);
		}
	};

	let lastXml = null;
	let savebar = null;
	let saving = false;

	function find(xml, path) {
		try {
			return xml.querySelector(path);
		} catch (e) {
			return null;
		}
	}

	// A direct child element of 'node' with the given name
	function child(node, name) {
		for (let i = 0; i < node.children.length; ++i) {
			if (node.children[i].tagName === name) {
				return node.children[i];
			}
		}
		return null;
	}

	function inputType(node) {
		const type = child(node, 'inputtype');
		return type ? type.textContent : '';
	}

	function controlId(path) {
		return 'input-' + path.trim().replace(/\s+/g, '-');
	}

	// A row with a label and the value or input field of 'path', nothing when it is not in the XML.
	// With 'readonly' a setting is only shown, 'format' is the name of a function in FORMATS.
	function row(label, xml, path, readonly, format) {
		const node = find(xml, path);
		if (!node) {
			return '';
		}
		const input = !readonly && inputType(node) !== '';
		const name = input ? '<label for="' + controlId(path) + '">' + label + '</label>' : '<span>' + label + '</span>';
		return '<div class="field">' + name + '<div data-path="' + path + '"' + (readonly ? ' data-readonly' : '') +
			(format ? ' data-format="' + format + '"' : '') + '></div></div>';
	}

	function createControl(node, path) {
		const type = inputType(node);
		let control;
		if (type === 'checkbox') {
			control = document.createElement('input');
			control.type = 'checkbox';
			control.className = 'switch';
		} else if (type === 'selectionlist') {
			control = document.createElement('select');
			const list = child(node, 'list');
			Array.from(list ? list.children : []).forEach(function (option, index) {
				control.appendChild(new Option(option.textContent, String(index)));
			});
		} else if (type === 'number') {
			control = document.createElement('input');
			control.type = 'number';
			const min = child(node, 'minvalue');
			const max = child(node, 'maxvalue');
			if (min) {
				control.min = min.textContent;
			}
			if (max) {
				control.max = max.textContent;
			}
		} else if (type === 'text' || type === 'ip') {
			control = document.createElement('input');
			control.type = 'text';
		} else {
			return null;
		}
		control.id = controlId(path);
		control.name = path;
		control.dataset.input = type;
		control.addEventListener('input', changed);
		control.addEventListener('change', changed);
		return control;
	}

	function valueOf(control) {
		return control.type === 'checkbox' ? (control.checked ? 'true' : 'false') : control.value;
	}

	function setValue(control, value) {
		if (control.type === 'checkbox') {
			control.checked = value === 'true';
		} else {
			control.value = value;
		}
	}

	function isDirty(control) {
		return valueOf(control) !== control.original;
	}

	function controls() {
		return Array.from(document.querySelectorAll('[data-path]')).map(function (cell) {
			return cell.control;
		}).filter(Boolean);
	}

	function dirtyControls() {
		return controls().filter(isDirty);
	}

	// Is the value of the input field accepted? An invalid field is marked.
	function isValid(control) {
		let valid = true;
		if (control.dataset.input === 'ip') {
			valid = IP_FORMAT.test(control.value);
		} else if (control.dataset.input === 'number') {
			valid = control.value !== '' && control.checkValidity();
		}
		const field = control.closest('.field, td');
		if (field) {
			field.classList.toggle('invalid', !valid);
		}
		return valid;
	}

	// Show the values of 'xml' in all elements with data-path below 'root'
	function update(root, xml) {
		lastXml = xml;
		root.querySelectorAll('[data-path]').forEach(function (cell) {
			const node = find(xml, cell.dataset.path);
			if (!node) {
				SatPI.setText(cell, '');
				return;
			}
			const type = inputType(node);
			const value = type !== '' ? SatPI.xmlText(node, 'value') : node.textContent;
			if (type === '' || cell.hasAttribute('data-readonly')) {
				const format = FORMATS[cell.dataset.format];
				SatPI.setText(cell, format ? format(value) : value);
				return;
			}
			if (!cell.control) {
				const control = createControl(node, cell.dataset.path);
				if (!control) {
					SatPI.setText(cell, value);
					return;
				}
				cell.replaceChildren(control);
				cell.control = control;
				control.original = value;
				setValue(control, value);
			}
			// A field that is changed (or being changed) keeps its value
			const control = cell.control;
			if (!isDirty(control) && control !== document.activeElement) {
				setValue(control, value);
			}
			control.original = value;
		});
		changed();
	}

	// Show the page 'html' in 'root' (only when it is changed and nothing is changed by the user),
	// and show the values of 'xml' in it. 'force' replaces the page also with changed fields.
	function render(root, html, xml, force) {
		if (root.layout !== html && (force || dirtyControls().length === 0)) {
			const open = {};
			root.querySelectorAll('details[data-group]').forEach(function (group) {
				open[group.dataset.group] = group.open;
			});
			root.innerHTML = html;
			root.layout = html;
			root.querySelectorAll('details[data-group]').forEach(function (group) {
				if (group.dataset.group in open) {
					group.open = open[group.dataset.group];
				}
			});
		}
		update(root, xml);
	}

	function createSavebar() {
		savebar = document.createElement('div');
		savebar.className = 'savebar';
		savebar.hidden = true;
		savebar.setAttribute('role', 'status');
		savebar.innerHTML = '<span></span>' +
			'<button type="button" class="btn ghost sm" data-action="discard">Discard</button>' +
			'<button type="button" class="btn primary sm" data-action="save">Save</button>';
		savebar.addEventListener('click', function (event) {
			const button = event.target.closest('button[data-action]');
			if (button && button.dataset.action === 'save') {
				save();
			} else if (button) {
				discard();
			}
		});
		document.body.appendChild(savebar);
	}

	// Mark the changed fields and show how many there are
	function changed() {
		const all = controls();
		let count = 0;
		all.forEach(function (control) {
			const dirty = isDirty(control);
			const field = control.closest('.field, td');
			if (field) {
				field.classList.toggle('dirty', dirty);
				if (!dirty) {
					field.classList.remove('invalid');
				}
			}
			if (dirty) {
				++count;
			}
		});
		if (!savebar) {
			if (count === 0) {
				return;
			}
			createSavebar();
		}
		savebar.hidden = count === 0;
		SatPI.setText(savebar.firstChild, count + (count === 1 ? ' unsaved change' : ' unsaved changes'));
	}

	function discard() {
		dirtyControls().forEach(function (control) {
			setValue(control, control.original);
		});
		changed();
	}

	async function save() {
		const dirty = dirtyControls();
		if (saving || dirty.length === 0 || lastXml === null) {
			return;
		}
		const invalid = dirty.filter(function (control) {
			return !isValid(control);
		});
		if (invalid.length > 0) {
			invalid[0].focus();
			SatPI.toast('Not saved: check the marked field', 'bad');
			return;
		}
		dirty.forEach(function (control) {
			const node = find(lastXml, control.name + ' value');
			if (node) {
				node.textContent = valueOf(control);
			}
		});
		saving = true;
		try {
			await SatPI.postXML('SatPI.xml', lastXml);
			dirty.forEach(function (control) {
				control.original = valueOf(control);
			});
			SatPI.toast(dirty.length === 1 ? 'Saved 1 setting' : 'Saved ' + dirty.length + ' settings');
		} catch (e) {
			SatPI.toast('Not saved: ' + e.message, 'bad');
		}
		saving = false;
		changed();
	}

	// Ask before the changes are lost, true when it is fine to go on
	function confirmLeave() {
		return dirtyControls().length === 0 || window.confirm('Discard the changes that are not saved?');
	}

	window.addEventListener('beforeunload', function (event) {
		if (dirtyControls().length > 0) {
			event.preventDefault();
			event.returnValue = '';
		}
	});

	global.SatPISettings = {
		row: row,
		render: render,
		update: update,
		confirmLeave: confirmLeave
	};
})(window);
