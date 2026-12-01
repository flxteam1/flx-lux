#!/bin/sh
set -eu

SHARED_DIR=/mnt/data/lux-share

if [ "$(id -u)" -ne 0 ]; then
    echo "Run this script as root." >&2
    exit 1
fi

if ! id luxbridge >/dev/null 2>&1; then
    echo "The luxbridge service account does not exist." >&2
    exit 1
fi

if [ ! -d "$SHARED_DIR" ]; then
    echo "The shared directory does not exist: $SHARED_DIR" >&2
    exit 1
fi

if ! command -v setfacl >/dev/null 2>&1; then
    echo "setfacl is required to grant access only to the shared directory." >&2
    exit 1
fi

setfacl -Rm u:luxbridge:rwX "$SHARED_DIR"
find "$SHARED_DIR" -type d -exec setfacl -m d:u:luxbridge:rwx {} +

echo "Granted the luxbridge account read/write access only within $SHARED_DIR."
echo "The bridge still filters file types and requires browser confirmation for writes and deletions."
