#!/bin/sh
set -eu

CERT_DIR=/etc/lux-local-bridge
LAN_IP="${1:-192.168.1.10}"
CA_KEY="$CERT_DIR/ca.key"
CA_CERT="$CERT_DIR/ca.crt"
SERVER_KEY="$CERT_DIR/server.key"
SERVER_CSR="$CERT_DIR/server.csr"
SERVER_CERT="$CERT_DIR/server.crt"
EXT_FILE="$CERT_DIR/server.ext"

if [ "$(id -u)" -ne 0 ]; then
    echo "Run this script as root." >&2
    exit 1
fi

if [ -e "$CA_KEY" ] || [ -e "$CA_CERT" ] || [ -e "$SERVER_KEY" ] || [ -e "$SERVER_CERT" ]; then
    echo "A LAN certificate already exists in $CERT_DIR; refusing to overwrite it." >&2
    exit 1
fi

if ! getent group luxbridge >/dev/null; then
    echo "The luxbridge system group does not exist." >&2
    exit 1
fi

install -d -o root -g luxbridge -m 0750 "$CERT_DIR"
trap 'rm -f "$SERVER_CSR" "$EXT_FILE"' EXIT HUP INT TERM

openssl req -x509 -newkey rsa:3072 -nodes \
    -keyout "$CA_KEY" -out "$CA_CERT" -sha256 -days 3650 \
    -subj "/CN=Lux Local Bridge LAN CA" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -addext "subjectKeyIdentifier=hash"

openssl req -new -newkey rsa:2048 -nodes \
    -keyout "$SERVER_KEY" -out "$SERVER_CSR" \
    -subj "/CN=$LAN_IP"

cat > "$EXT_FILE" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectKeyIdentifier=hash
authorityKeyIdentifier=keyid,issuer
subjectAltName=IP:$LAN_IP
EOF

openssl x509 -req -in "$SERVER_CSR" -CA "$CA_CERT" -CAkey "$CA_KEY" \
    -CAcreateserial -out "$SERVER_CERT" -days 825 -sha256 \
    -extfile "$EXT_FILE"

chown root:root "$CA_KEY"
chmod 0600 "$CA_KEY"
chown root:luxbridge "$CA_CERT" "$SERVER_CERT" "$SERVER_KEY"
chmod 0640 "$CA_CERT" "$SERVER_CERT" "$SERVER_KEY"

echo "Created the LAN HTTPS certificate for $LAN_IP."
echo "Install $CA_CERT as a trusted certificate authority on each device."
echo "CA certificate SHA-256 fingerprint:"
openssl x509 -in "$CA_CERT" -noout -fingerprint -sha256
echo "Download the public CA certificate from https://lux.example.com/static/lux-local-bridge-ca.crt"
echo "Then restart lux-local-bridge.service."
