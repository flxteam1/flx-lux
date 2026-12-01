#!/bin/bash
# 洛曦本地桥 135：放宽终端与文件限制
# 用法（在服务器上以 root 执行）：bash update-limits-135.sh
set -euo pipefail

SERVER=/opt/lux-local-bridge/server.py
UNIT_CANDIDATES=(/etc/systemd/system/lux-local-bridge.service /lib/systemd/system/lux-local-bridge.service)

if [ "$(id -u)" != "0" ]; then
  echo "请用 root 执行：sudo bash $0" >&2
  exit 1
fi

if [ ! -f "$SERVER" ]; then
  echo "找不到 $SERVER" >&2
  exit 1
fi

STAMP=$(date +%Y%m%d%H%M%S)
cp -a "$SERVER" "$SERVER.bak-$STAMP"
echo "已备份：$SERVER.bak-$STAMP"

sed -i -E \
  -e 's/^MAX_COMMAND_LENGTH = .*/MAX_COMMAND_LENGTH = 8000/' \
  -e 's/^MAX_TERMINAL_OUTPUT_CHARS = .*/MAX_TERMINAL_OUTPUT_CHARS = 24000/' \
  -e 's/^MAX_SCANNED_FILES = .*/MAX_SCANNED_FILES = 20000/' \
  -e 's/^MAX_RESULTS = .*/MAX_RESULTS = 200/' \
  -e 's/^MAX_FILE_BYTES = .*/MAX_FILE_BYTES = 512 * 1024/' \
  -e 's/^MAX_CONTROL_BODY_BYTES = .*/MAX_CONTROL_BODY_BYTES = MAX_FILE_BYTES * 3 + 4096/' \
  -e 's/LUX_TERMINAL_TIMEOUT", "[0-9]+"/LUX_TERMINAL_TIMEOUT", "120"/' \
  "$SERVER"

for UNIT in "${UNIT_CANDIDATES[@]}"; do
  if [ -f "$UNIT" ]; then
    cp -a "$UNIT" "$UNIT.bak-$STAMP"
    sed -i -E 's/^Environment=LUX_TERMINAL_TIMEOUT=.*/Environment=LUX_TERMINAL_TIMEOUT=120/' "$UNIT"
    echo "已更新单元：$UNIT（备份 $UNIT.bak-$STAMP）"
  fi
done

python3 -m py_compile "$SERVER"
echo "语法检查通过"

systemctl daemon-reload
systemctl restart lux-local-bridge
sleep 2
systemctl is-active lux-local-bridge
echo "完成。当前限制："
grep -E '^(MAX_COMMAND_LENGTH|MAX_TERMINAL_OUTPUT_CHARS|MAX_SCANNED_FILES|MAX_RESULTS|MAX_FILE_BYTES|TERMINAL_TIMEOUT_SECONDS)' "$SERVER"