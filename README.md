# luci-app-wgpanel

A visual WireGuard **peer manager** for OpenWrt/LuCI — add a device, scan the
QR code, done.

Unlike heavier solutions (wg-easy, containers, external panels), this is a
native LuCI app: a small [ucode](https://ucode.mein.io/) rpcd backend plus one
client-side view. No daemon, no database, no Docker — it manages the WireGuard
interface OpenWrt already runs.

## Features

- **One-click peer provisioning** — generates keypair + preshared key, picks a
  free tunnel IP automatically, shows a QR code (SVG) and a downloadable
  `.conf`.
- **Zero-downtime** — every change is applied live with `wg set`; the
  interface is **never restarted**, so existing tunnels (including
  site-to-site links) don't blink.
- **Reboot-safe** — peers are also persisted as `wireguard_<iface>` sections
  in `/etc/config/network` via uci.
- **Live status** — online/offline (last handshake), transfer counters,
  auto-refresh every 10 s.
- **Split or full tunnel** per device, optional per-device DNS.
- **Re-key foreign peers** — peers that already exist on the interface (added
  by hand, no stored private key) can be re-issued a fresh keypair + config
  while keeping their IP.
- **Site-link protection** — any peer whose AllowedIPs route more than single
  `/32` hosts (i.e. a site-to-site/backbone link) is locked: the panel refuses
  to delete or re-key it.
- Config re-download at any time (client private keys are stored in
  `/etc/wgpanel/peers.json`, root-only `0700` directory).
- i18n-ready; ships with Simplified Chinese translation.

## Requirements

- OpenWrt with LuCI (tested on 24.10+ / recent snapshots)
- An existing WireGuard interface (`proto 'wireguard'` in
  `/etc/config/network`) with an IPv4 address
- Packages: `wireguard-tools`, `qrencode`, `rpcd-mod-ucode`

## Install

### Quick (manual copy)

```sh
# on the router
wget -O /tmp/wgpanel.tar.gz https://github.com/JavaZeroo/luci-app-wgpanel/archive/refs/heads/main.tar.gz
mkdir -p /tmp/wgpanel && tar xzf /tmp/wgpanel.tar.gz -C /tmp/wgpanel --strip-components 1
sh /tmp/wgpanel/install.sh
```

### As part of an OpenWrt buildroot

Drop this repo into your LuCI feed (e.g. `feeds/luci/applications/luci-app-wgpanel`)
and select `LuCI → Applications → luci-app-wgpanel` in menuconfig. The
Makefile uses the standard `luci.mk`, so translations are compiled to `.lmo`
automatically.

## Configure

Set the public endpoint clients should connect to (**required**):

```sh
uci set wgpanel.global.endpoint='vpn.example.com:51820'
uci commit wgpanel
```

All options in `/etc/config/wgpanel`:

| Option | Default | Meaning |
|---|---|---|
| `iface` | *(auto)* | WireGuard interface to manage; auto-detects the first `proto 'wireguard'` interface |
| `endpoint` | *(none)* | `host:port` written into exported client configs — required |
| `client_routes` | *(auto)* | comma-separated AllowedIPs for split-tunnel clients; auto = WG subnet + LAN subnet |
| `dns` | *(blank)* | DNS suggested to clients; blank keeps the client's own DNS |
| `keepalive` | `25` | PersistentKeepalive in exported configs |

Then open **LuCI → Services → WireGuard Panel**.

## How it works

- `root/usr/share/rpcd/ucode/wgpanel` — rpcd/ubus backend (`wgpanel` object:
  `status`, `add_peer`, `get_conf`, `del_peer`, `reissue`). Talks to `wg` and
  `uci` directly.
- `htdocs/luci-static/resources/view/wgpanel.js` — the LuCI view.
- Peer metadata (incl. client private keys, so configs stay re-downloadable)
  lives in `/etc/wgpanel/peers.json`.

Adding a peer does two things, in order:

1. `wg set <iface> peer <pub> preshared-key … allowed-ips <ip>/32` — takes
   effect immediately, nothing restarts;
2. `uci set network.wgpeer_panel_<id>=wireguard_<iface> …; uci commit network`
   — so the peer comes back after reboot (rolled back if it fails).

## Security notes

- Actions require a LuCI session with access to the `luci-app-wgpanel` ACL
  group (root by default). Grant read-only accounts only `status`/`get_conf`.
- Client private keys are stored on the router (`/etc/wgpanel`, mode 0700).
  This is a deliberate trade-off so configs/QR codes can be re-shown later —
  the same model wg-easy uses. Delete the file if you prefer not to keep them.
- The QR code / config modal contains the client private key; treat it like a
  password.

## License

[MIT](LICENSE)
