#
# Copyright (C) 2026 JavaZeroo
#
# This is free software, licensed under the MIT License.
#

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-wgpanel
PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=MIT

LUCI_TITLE:=WireGuard peer management panel
LUCI_DESCRIPTION:=Visual WireGuard peer manager: add/delete/re-key peers with \
	QR codes and downloadable configs. Applies changes live via wg set (never \
	restarts the interface) and persists them via uci.
LUCI_DEPENDS:=+rpcd +rpcd-mod-ucode +wireguard-tools +qrencode
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
