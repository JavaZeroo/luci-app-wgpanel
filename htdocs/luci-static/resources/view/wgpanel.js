'use strict';
'require view';
'require rpc';
'require ui';
'require poll';
'require dom';

var callStatus = rpc.declare({
	object: 'wgpanel', method: 'status', expect: { '': {} }
});
var callAdd = rpc.declare({
	object: 'wgpanel', method: 'add_peer',
	params: ['name', 'dns', 'full_tunnel'], expect: { '': {} }
});
var callDel = rpc.declare({
	object: 'wgpanel', method: 'del_peer', params: ['id'], expect: { '': {} }
});
var callConf = rpc.declare({
	object: 'wgpanel', method: 'get_conf', params: ['id'], expect: { '': {} }
});
var callReissue = rpc.declare({
	object: 'wgpanel', method: 'reissue', params: ['pubkey'], expect: { '': {} }
});

function fmtBytes(n) {
	var u = ['B', 'K', 'M', 'G', 'T'];
	for (var i = 0; i < u.length; i++) {
		if (n < 1024)
			return (i ? n.toFixed(1) : n.toFixed(0)) + u[i];
		n /= 1024;
	}
	return n.toFixed(1) + 'P';
}

function fmtAge(epoch, now) {
	if (!epoch) return _('never');
	var d = now - epoch;
	if (d < 60) return _('%ds ago').format(d);
	if (d < 3600) return _('%dm ago').format(Math.floor(d / 60));
	if (d < 86400) return _('%dh ago').format(Math.floor(d / 3600));
	return _('%dd ago').format(Math.floor(d / 86400));
}

function showConfModal(d) {
	if (d.error)
		return ui.addNotification(null, E('p', _('Failed to fetch config: %s').format(d.error)), 'error');
	var dl = 'data:text/plain;charset=utf-8,' + encodeURIComponent(d.config);
	ui.showModal(d.name + ' (' + d.address + ')', [
		E('div', { style: 'text-align:center' },
			E('img', { src: d.qr, style: 'width:240px;background:#fff;padding:6px;border-radius:8px' })),
		E('pre', { style: 'white-space:pre-wrap;font-size:12px;overflow:auto;max-height:260px' }, d.config),
		E('div', { style: 'display:flex;justify-content:flex-end;align-items:center;gap:.5rem;margin-top:.8rem' }, [
			E('a', { class: 'btn cbi-button cbi-button-action', style: 'margin:0', href: dl, download: d.name + '.conf' }, _('⬇ Download .conf')),
			E('button', { class: 'btn cbi-button', style: 'margin:0', click: ui.hideModal }, _('Close'))
		])
	]);
}

return view.extend({
	load: function() {
		return callStatus();
	},

	refresh: function() {
		var self = this;
		return callStatus().then(function(d) {
			var tb = document.getElementById('wgpanel-table');
			if (tb)
				dom.content(tb, self.renderRows(d));
		});
	},

	handleDelete: function(row) {
		var self = this;
		ui.showModal(_('Delete device'), [
			E('p', _('Delete "%s" (%s)? Its config becomes invalid immediately.').format(row.name, row.address)),
			E('div', { style: 'display:flex;justify-content:flex-end;align-items:center;gap:.5rem;margin-top:.8rem' }, [
				E('button', { class: 'btn cbi-button', style: 'margin:0', click: ui.hideModal }, _('Cancel')),
				E('button', {
					class: 'btn cbi-button cbi-button-negative', style: 'margin:0',
					click: function() {
						ui.hideModal();
						callDel(row.id).then(function(r) {
							if (r.error)
								ui.addNotification(null, E('p', _('Delete failed: %s').format(r.error)), 'error');
							return self.refresh();
						});
					}
				}, _('Delete'))
			])
		]);
	},

	handleReissue: function(row) {
		var self = this;
		ui.showModal(_('Regenerate keys'), [
			E('p', _('This peer was added outside the panel, so no private key is stored. A fresh keypair will be issued and a config exported (same IP); the old config becomes invalid immediately. Continue?')),
			E('div', { style: 'display:flex;justify-content:flex-end;align-items:center;gap:.5rem;margin-top:.8rem' }, [
				E('button', { class: 'btn cbi-button', style: 'margin:0', click: ui.hideModal }, _('Cancel')),
				E('button', {
					class: 'btn cbi-button cbi-button-action', style: 'margin:0',
					click: function() {
						ui.hideModal();
						callReissue(row.pubkey).then(function(d) {
							showConfModal(d);
							return self.refresh();
						});
					}
				}, _('Continue'))
			])
		]);
	},

	handleAdd: function() {
		var self = this;
		var name = document.getElementById('wgp-name').value.trim();
		var dns = document.getElementById('wgp-dns').value.trim();
		var full = document.getElementById('wgp-full').checked;
		if (!name)
			return ui.addNotification(null, E('p', _('Please enter a device name')), 'warning');
		ui.showModal(_('Adding…'), [E('p', { class: 'spinning' }, _('Generating keys and applying to the interface'))]);
		callAdd(name, dns, full).then(function(d) {
			ui.hideModal();
			if (d.error)
				return ui.addNotification(null, E('p', _('Add failed: %s').format(d.error)), 'error');
			document.getElementById('wgp-name').value = '';
			showConfModal(d);
			return self.refresh();
		});
	},

	renderRows: function(d) {
		var self = this;
		var rows = (d.peers || []).slice().sort(function(a, b) {
			if (a.online != b.online) return a.online ? -1 : 1;
			return (a.name || '').localeCompare(b.name || '');
		});
		var table = E('table', { class: 'table' }, [
			E('tr', { class: 'tr table-titles' }, [
				E('th', { class: 'th' }, _('Name')),
				E('th', { class: 'th' }, _('Tunnel IP')),
				E('th', { class: 'th' }, _('Status')),
				E('th', { class: 'th' }, _('Last handshake')),
				E('th', { class: 'th' }, _('Traffic ↓/↑')),
				E('th', { class: 'th right' }, _('Actions'))
			])
		]);
		var btnStyle = 'margin:0;padding:.25rem .7rem';
		var tdStyle = 'height:52px;padding-top:.3rem;padding-bottom:.3rem;vertical-align:middle';
		rows.forEach(function(r) {
			var actions;
			if (r.site_link)
				actions = E('span', { style: 'color:#999' }, _('— (site link, locked)'));
			else if (r.manageable)
				actions = E('span', { style: 'display:inline-flex;align-items:center;gap:.4rem' }, [
					E('button', {
						class: 'btn cbi-button cbi-button-neutral', style: btnStyle,
						click: function() { callConf(r.id).then(showConfModal); }
					}, _('Config / QR')),
					E('button', {
						class: 'btn cbi-button cbi-button-negative', style: btnStyle,
						click: function() { self.handleDelete(r); }
					}, _('Delete'))
				]);
			else
				actions = E('button', {
					class: 'btn cbi-button cbi-button-action', style: btnStyle,
					click: function() { self.handleReissue(r); }
				}, _('Issue config (re-key)'));

			table.appendChild(E('tr', { class: 'tr' }, [
				E('td', { class: 'td', style: tdStyle }, r.name + (r.site_link ? ' ★' : '')),
				E('td', { class: 'td', style: tdStyle }, r.address || '—'),
				E('td', { class: 'td', style: tdStyle + (r.online ? ';color:#2ca02c' : ';color:#999') },
					r.online ? _('● online') : _('○ offline')),
				E('td', { class: 'td', style: tdStyle }, fmtAge(r.handshake, d.time)),
				E('td', { class: 'td', style: tdStyle }, fmtBytes(r.rx) + ' / ' + fmtBytes(r.tx)),
				E('td', { class: 'td right', style: tdStyle }, actions)
			]));
		});
		return table;
	},

	render: function(d) {
		var self = this;

		if (d.error)
			return E('div', {}, [
				E('h2', _('WireGuard Panel')),
				E('p', { class: 'alert-message warning' }, d.error)
			]);

		poll.add(function() { return self.refresh(); }, 10);

		var children = [
			E('h2', _('WireGuard Panel') + ' (' + d.iface + ')'),
			E('div', { class: 'cbi-section-descr', style: 'line-height:1.9' },
				_('Hub %s:%s · Endpoint %s · Server pubkey %s… · Split-tunnel routes %s').format(
					d.server_ip, d.listen_port,
					d.endpoint || _('(not set)'),
					(d.server_pub || '').slice(0, 16),
					d.client_routes))
		];

		if (!d.endpoint)
			children.push(E('p', { class: 'alert-message warning' },
				_('No public endpoint configured — exported configs will be unusable. Set it with: uci set wgpanel.global.endpoint="vpn.example.com:51820"; uci commit wgpanel')));

		children.push(
			E('div', { class: 'cbi-section' }, [
				E('div', { style: 'display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;padding:.6rem' }, [
					E('input', { id: 'wgp-name', type: 'text', class: 'cbi-input-text',
						placeholder: _('Device name (e.g. my-phone)'), style: 'width:200px;margin:0' }),
					E('input', { id: 'wgp-dns', type: 'text', class: 'cbi-input-text',
						placeholder: _('DNS (optional, blank = client default)'), value: d.default_dns || '', style: 'width:230px;margin:0' }),
					E('label', { style: 'display:inline-flex;align-items:center;gap:.35rem;margin:0;cursor:pointer' }, [
						E('input', { id: 'wgp-full', type: 'checkbox', style: 'margin:0;flex:none;top:0' }),
						E('span', {}, _('Full tunnel (0.0.0.0/0)'))
					]),
					E('button', {
						class: 'btn cbi-button cbi-button-add', style: 'margin:0',
						click: function() { self.handleAdd(); }
					}, _('➕ Add device'))
				])
			]),
			E('div', { id: 'wgpanel-table' }, this.renderRows(d))
		);

		return E('div', {}, children);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
