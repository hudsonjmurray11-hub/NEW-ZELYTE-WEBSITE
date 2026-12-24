#!/bin/zsh
# The tin from nothing: shapes the pouches, drops them in the tin, works out how every point answers light, and hands
# the lot to ../pack.mjs. About ten minutes on an M-series Mac. Everything in between lands in work/ (not in git).
#   ./run.sh            all of it
#   ./run.sh light      only the light (after a change to the tin's shape or plastic)
#   ./run.sh photos     only the product page's three photographs (photos.py, about two minutes)
set -eo pipefail
cd "${0:A:h}"; mkdir -p work
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
b() { "$B" -b --factory-startup -P "$@" 2>&1 | tee -a work/blender.log | grep -E "^T |Error|Traceback|line "; }
if [[ $1 == photos ]]; then
  b photos.py -- "[{\"shot\":\"pouch\",\"out\":\"$PWD/work/pouch.png\",\"px\":1800,\"spp\":160},{\"shot\":\"open\",\"out\":\"$PWD/work/use-mint.png\",\"px\":1800,\"spp\":160},{\"shot\":\"open\",\"out\":\"$PWD/work/use-cherry.png\",\"px\":1800,\"spp\":160,\"flavor\":\"cherry\"}]"
  exec node ../photos.mjs
fi
if [[ $1 != light ]]; then
  p() { b pouch_sim.py -- "$1"; }
  p '{"out":"v1","shot":0,"seed":5,"vol":0.80,"bend":0.06,"frames":60,"nx":72,"ny":32,"gap":0.20,"twist":5}' &
  p '{"out":"v2","shot":0,"seed":11,"vol":0.74,"bend":0.05,"frames":60,"nx":72,"ny":32,"gap":0.19,"twist":-6}' &
  p '{"out":"v3","shot":0,"seed":3,"vol":0.84,"bend":0.04,"frames":60,"nx":72,"ny":32,"gap":0.21,"twist":-4}' &
  p '{"out":"v4","shot":0,"seed":21,"vol":0.78,"bend":0.08,"frames":60,"nx":72,"ny":32,"gap":0.20,"twist":7}' &
  p '{"out":"v5","shot":0,"seed":8,"vol":0.70,"bend":0.05,"frames":60,"nx":72,"ny":32,"gap":0.18,"twist":3}' &
  p '{"out":"hero","shot":0,"seed":7,"vol":0.88,"bend":0.05,"ten":30,"frames":64,"nx":112,"ny":46,"gap":0.235,"twist":16,"q":12}' &
  wait
  /usr/bin/python3 -W ignore pile.py 23 330 pile_a .25
fi
for c in hero lid base full closed; do b bake.py -- $c 384; done
/usr/bin/python3 -W ignore export.py
cp work/tin.json tin.json
node -e 'const z=require("zlib"),f=require("fs"),c=z.constants;f.writeFileSync("tin.raw.br",z.brotliCompressSync(f.readFileSync("work/tin.raw"),{params:{[c.BROTLI_PARAM_QUALITY]:9,[c.BROTLI_PARAM_LGWIN]:24}}))'
echo "now: node ../pack.mjs, node ../posters.mjs"
