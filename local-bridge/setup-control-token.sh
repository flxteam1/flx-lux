#!/bin/sh
set -eu

CERT_DIR=/etc/lux-local-bridge
TOKEN_FILE="$CERT_DIR/control.env"
UNIT_FILE=/etc/systemd/system/lux-local-bridge.service
TEMP_FILE=

if [ "$(id -u)" -ne 0 ]; then
    echo "Run this script as root." >&2
    exit 1
fi

if ! getent group luxbridge >/dev/null; then
    echo "The luxbridge system group does not exist." >&2
    exit 1
fi

if [ ! -d "$CERT_DIR" ]; then
    echo "The local bridge certificate directory does not exist." >&2
    exit 1
fi

if [ -e "$TOKEN_FILE" ]; then
    echo "A control token is already configured; refusing to replace it." >&2
    exit 1
fi

if ! grep -Fxq 'EnvironmentFile=-/etc/lux-local-bridge/control.env' "$UNIT_FILE"; then
    echo "Install the updated lux-local-bridge.service with the control.env EnvironmentFile first." >&2
    exit 1
fi

TOKEN=$(python3 -c 'import secrets; print(secrets.token_hex(32))')
umask 027
TEMP_FILE=$(mktemp "$CERT_DIR/control.env.XXXXXX")
trap 'if [ -n "$TEMP_FILE" ]; then rm -f "$TEMP_FILE"; fi' EXIT HUP INT TERM
printf 'LUX_CONTROL_TOKEN=%s\n' "$TOKEN" > "$TEMP_FILE"
chown root:luxbridge "$TEMP_FILE"
chmod 0640 "$TEMP_FILE"
mv "$TEMP_FILE" "$TOKEN_FILE"
TEMP_FILE=

echo "Created a server-control token for bounded, shared-directory file operations. It is not a shell or SSH credential."
echo "Enter this token in the FLX AI local-tools settings on each trusted device:"
printf '%s\n' "$TOKEN"
echo "Then restart the bridge: systemctl restart lux-local-bridge.service"
