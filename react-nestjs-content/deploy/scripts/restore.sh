#!/usr/bin/env bash
# SQLite 快照恢复：从备份目录取出 7 个库文件并覆盖当前数据库，恢复前自动备份现网数据。
# 用法：BACKUP_DIR=/var/backups/cms/2026-01-01 ./deploy/scripts/restore.sh
set -euo pipefail

DATA_DIR="${DATA_DIR:-/data/db}"
BACKUP_DIR="${BACKUP_DIR:?请指定 BACKUP_DIR（包含 auth.db/content.db/... 的目录）}"
STAMP="$(date +%Y%m%d%H%M%S)"

for module in auth content publish media interaction analytics config; do
  if [[ ! -f "${BACKUP_DIR}/${module}.db" ]]; then
    echo "[warn] 缺少 ${BACKUP_DIR}/${module}.db，跳过"
    continue
  fi
  if [[ -f "${DATA_DIR}/${module}.db" ]]; then
    cp "${DATA_DIR}/${module}.db" "${DATA_DIR}/${module}.db.pre-restore-${STAMP}"
  fi
  cp "${BACKUP_DIR}/${module}.db" "${DATA_DIR}/${module}.db"
  echo "[ok] 已恢复 ${module}.db"
done

echo "恢复完成，请重启 cms-server 容器/进程"
