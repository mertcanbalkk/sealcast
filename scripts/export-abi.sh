#!/usr/bin/env bash
# Kontrat değişince çalıştırın: forge build çıktısından web/js/abi.js üretir.
set -euo pipefail
cd "$(dirname "$0")/../contracts"
forge build >/dev/null
node -e '
const a = require("./out/Sealcast.sol/Sealcast.json").abi;
require("fs").writeFileSync("../web/js/abi.js",
  "// Otomatik üretildi: scripts/export-abi.sh. Elle düzenlemeyin.\nexport const SEALCAST_ABI = " + JSON.stringify(a, null, 2) + ";\n");
'
echo "web/js/abi.js güncellendi"
