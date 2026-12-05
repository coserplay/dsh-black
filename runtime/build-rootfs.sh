#!/usr/bin/env bash
# Build the ARM64 Linux userland that carries the DSH engine.
# Runs on an x86_64 GitHub runner: the rootfs is assembled for arm64 and exercised
# through qemu-aarch64-static, so the same bytes that ship in the APK are the bytes
# that were smoke-tested here.
set -euo pipefail

ROOT=${ROOT:-$PWD/rootfs}
WORK=${WORK:-$PWD/.rootfs-work}
BASE_URL=${BASE_URL:-https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/ubuntu-base-24.04.1-base-arm64.tar.gz}
NODE_URL=${NODE_URL:-https://npmmirror.com/mirrors/node/v24.11.0/node-v24.11.0-linux-arm64.tar.xz}
DSH_VERSION=${DSH_VERSION:-0.2.2-rc.1}

mkdir -p "$WORK" "$ROOT"

echo "== base rootfs =="
if [ ! -s "$WORK/base.tar.gz" ]; then
  curl -fL --retry 3 --retry-delay 2 -o "$WORK/base.tar.gz" "$BASE_URL"
fi
ls -l "$WORK/base.tar.gz"
tar -xzf "$WORK/base.tar.gz" -C "$ROOT"

echo "== node =="
if [ ! -s "$WORK/node.tar.xz" ]; then
  curl -fL --retry 3 --retry-delay 2 -o "$WORK/node.tar.xz" "$NODE_URL"
fi
tar -xJf "$WORK/node.tar.xz" -C "$WORK"
NODE_DIR=$(find "$WORK" -maxdepth 1 -type d -name 'node-v*-linux-arm64' | head -1)
echo "node dir: $NODE_DIR"
mkdir -p "$ROOT/usr/local"
cp -a "$NODE_DIR"/. "$ROOT/usr/local/"
ln -sf /usr/local/bin/node "$ROOT/usr/bin/node"
ln -sf /usr/local/bin/npm "$ROOT/usr/bin/npm"

echo "== qemu =="
cp /usr/bin/qemu-aarch64-static "$ROOT/usr/bin/"
cp /etc/resolv.conf "$ROOT/etc/resolv.conf" || true

echo "== smoke: node under qemu =="
chroot "$ROOT" /usr/bin/qemu-aarch64-static /usr/local/bin/node -v

echo "== dsh engine =="
chroot "$ROOT" /usr/bin/qemu-aarch64-static /bin/sh -c '
  set -e
  export PATH=/usr/local/bin:/usr/bin:/bin
  npm config set registry https://registry.npmmirror.com
  npm install -g @deepseek-ai/dsh@'"$DSH_VERSION"' --omit=dev --no-audit --no-fund
  dsh --version || node -e "console.log(require(\"/usr/local/lib/node_modules/@deepseek-ai/dsh/package.json\").version)"
'

echo "== seal =="
rm -f "$ROOT/usr/bin/qemu-aarch64-static"
printf '%s\n' "$DSH_VERSION" > "$ROOT/etc/dsh-version"
du -sh "$ROOT"
( cd "$ROOT" && tar -czf "$WORK/rootfs.tar.gz" . )
ls -l "$WORK/rootfs.tar.gz"
sha256sum "$WORK/rootfs.tar.gz"
