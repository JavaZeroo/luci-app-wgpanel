#!/bin/sh
# Manual installer for luci-app-wgpanel — run ON the OpenWrt router from a
# checkout/extract of this repository. For feed-based builds use the Makefile.
set -e

SRC="$(cd "$(dirname "$0")" && pwd)"

echo ">> Installing dependencies (wireguard-tools, qrencode, rpcd-mod-ucode)..."
if command -v apk >/dev/null 2>&1; then
	apk add wireguard-tools qrencode rpcd-mod-ucode || true
else
	opkg update
	opkg install wireguard-tools qrencode rpcd-mod-ucode || true
fi

echo ">> Copying files..."
cp -v "$SRC/root/usr/share/rpcd/ucode/wgpanel"            /usr/share/rpcd/ucode/wgpanel
cp -v "$SRC/root/usr/share/rpcd/acl.d/luci-app-wgpanel.json"  /usr/share/rpcd/acl.d/
cp -v "$SRC/root/usr/share/luci/menu.d/luci-app-wgpanel.json" /usr/share/luci/menu.d/
cp -v "$SRC/htdocs/luci-static/resources/view/wgpanel.js" /www/luci-static/resources/view/wgpanel.js
[ -f /etc/config/wgpanel ] || cp -v "$SRC/root/etc/config/wgpanel" /etc/config/wgpanel

echo ">> Restarting rpcd and clearing the LuCI cache..."
/etc/init.d/rpcd restart
rm -f /tmp/luci-indexcache* /tmp/luci-modulecache/* 2>/dev/null || true

echo ">> Keeping files across sysupgrade..."
for f in /usr/share/rpcd/ucode/wgpanel \
         /usr/share/rpcd/acl.d/luci-app-wgpanel.json \
         /usr/share/luci/menu.d/luci-app-wgpanel.json \
         /www/luci-static/resources/view/wgpanel.js \
         /etc/config/wgpanel /etc/wgpanel; do
	grep -qxF "$f" /etc/sysupgrade.conf 2>/dev/null || echo "$f" >> /etc/sysupgrade.conf
done

echo
echo "Done. Set your public endpoint before adding peers:"
echo "  uci set wgpanel.global.endpoint='vpn.example.com:51820'"
echo "  uci commit wgpanel"
echo "Then open LuCI -> Services -> WireGuard Panel."
