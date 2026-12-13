#!/usr/bin/env bash
# ABSURD GOODS® — full acceptance run. One command, sequential checks.
# Usage: bash tools/accept.sh
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

BASE="http://127.0.0.1:5173"
S=".shots/acc"
mkdir -p "$S" "$S/dl"
rm -f "$S"/dl/*
PASS=0; FAIL=0

run() { node tools/cdp.mjs "$@" 2>&1; }

j() { python -c "
import sys,json
try:
    d=json.load(sys.stdin)
except Exception:
    print('PARSE_FAIL'); raise SystemExit
print(json.dumps({'err':d.get('consoleErrors'),'exc':d.get('exceptions'),'fail':d.get('failedRequests'),'eval':d.get('eval')}, ensure_ascii=False))
"; }

check() { # name, condition(0/1), detail
  if [ "$2" -eq 1 ]; then echo "  PASS  $1  $3"; PASS=$((PASS+1));
  else echo "  FAIL  $1  $3"; FAIL=$((FAIL+1)); fi
}

echo "=== 1. boot + console clean ==="
OUT=$(run --url "$BASE/" --out "$S/01-boot.png" --w 1600 --h 1000 --wait 9000 \
  --eval "JSON.stringify({phase:window.__APP_DEBUG?.phase})")
echo "$OUT" | j
CLEAN=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
ok = not d['consoleErrors'] and not d['exceptions'] and not d['failedRequests']
print(1 if ok else 0)")
check "console clean on boot" "$CLEAN" ""

echo "=== 2. frame rate (12s trace, median — 3s samples are unreliable here) ==="
MED='new Promise(r=>{const d=[];let l=performance.now();const t0=l;const s=()=>{const n=performance.now();d.push(n-l);l=n;if(n-t0<12000)requestAnimationFrame(s);else{d.sort((a,b)=>a-b);r(JSON.stringify({fpsMed:+(1000/d[d.length>>1]).toFixed(1),frames:d.length,p50:+(d[d.length>>1]).toFixed(1)}))}};requestAnimationFrame(s)})'
OUT=$(run --url "$BASE/" --out "$S/02-fps.png" --w 1600 --h 1000 --wait 15000 --eval "$MED")
echo "$OUT" | j
FPS=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
try: print(json.loads(d['eval'][-1])['fpsMed'])
except Exception: print(0)")
FPSOK=$(python -c "print(1 if float('${FPS:-0}')>=38 else 0)")
check "median fps >= 38 at 1600x1000" "$FPSOK" "measured ${FPS}"

echo "=== 3. all nine products pickable ==="
OUT=$(run --url "$BASE/" --out "$S/03-nine.png" --w 1600 --h 1000 --wait 9000 --stepdelay 600 \
  --clickProduct 001 --clickProduct 002 --clickProduct 003 --clickProduct 004 --clickProduct 005 \
  --clickProduct 006 --clickProduct 007 --clickProduct 008 --clickProduct 009 \
  --eval "JSON.stringify({selected:window.__APP_DEBUG?.selected,phase:window.__APP_DEBUG?.phase})")
echo "$OUT" | j
NINE=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
v=d['eval'][-1] if d['eval'] else '{}'
try:
    o=json.loads(v) if isinstance(v,str) else v
    print(1 if o.get('selected')=='009' else 0)
except Exception: print(0)")
check "nine products selectable" "$NINE" "last selected 009"

echo "=== 4. full loop -> campaign -> poster + receipt ==="
OUT=$(run --url "$BASE/" --out "$S/04-campaign.png" --w 1600 --h 1000 --wait 9000 --stepdelay 5000 --dl "$S/dl" \
  --clickProduct 001 --clickSel ".hud__buy" --clickSel ".ag-collect" \
  --clickText "SAVE POSTER" --clickText "SAVE RECEIPT" \
  --eval "JSON.stringify({phase:window.__APP_DEBUG?.phase,campaign:window.__APP_DEBUG?.campaignOpen,collection:window.__APP_DEBUG?.collection,err:window.__APP_DEBUG?.lastError})")
echo "$OUT" | j
CAMP=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
v=d['eval'][-1] if d['eval'] else '{}'
try:
    o=json.loads(v) if isinstance(v,str) else v
    print(1 if o.get('campaign') and o.get('collection')==1 else 0)
except Exception: print(0)")
check "purchase -> campaign" "$CAMP" ""
POSTER=$(ls "$S"/dl/*poster* 2>/dev/null | head -1)
RECEIPT=$(ls "$S"/dl/*receipt* 2>/dev/null | head -1)
check "poster PNG written" "$([ -s "${POSTER:-/nonexistent}" ] && echo 1 || echo 0)" "$(basename "${POSTER:-none}") $(stat -c%s "${POSTER:-/dev/null}" 2>/dev/null || echo 0)B"
check "receipt PNG written" "$([ -s "${RECEIPT:-/nonexistent}" ] && echo 1 || echo 0)" "$(basename "${RECEIPT:-none}") $(stat -c%s "${RECEIPT:-/dev/null}" 2>/dev/null || echo 0)B"

echo "=== 5. panels open (assert transform) ==="
for P in INVENTORY RECEIPTS ABOUT; do
  OUT=$(run --url "$BASE/" --out "$S/05-$P.png" --w 1600 --h 1000 --wait 9000 --stepdelay 2500 \
    --clickText "$P" \
    --eval "(()=>{const p=document.querySelector('.pn[data-on=\"true\"]');if(!p)return JSON.stringify({open:false});const b=p.getBoundingClientRect();return JSON.stringify({open:true,name:p.getAttribute('data-name'),x:Math.round(b.x),w:Math.round(b.width),vw:innerWidth})})()")
  PX=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
v=d['eval'][-1] if d['eval'] else '{}'
try:
    o=json.loads(v) if isinstance(v,str) else v
    ok = o.get('open') and o.get('x',99999) < o.get('vw',0) - 4
    print(1 if ok else 0)
except Exception: print(0)")
  check "panel $P visible on screen" "$PX" ""
done

echo "=== 6. 007 coda ==="
OUT=$(run --url "$BASE/" --out "$S/06-nothing.png" --w 1600 --h 1000 --wait 9000 --stepdelay 5000 \
  --clickProduct 007 --clickSel ".hud__buy" --clickSel ".ag-collect" \
  --eval "JSON.stringify({phase:window.__APP_DEBUG?.phase,coda:!!document.querySelector('[class*=coda]')&&getComputedStyle(document.querySelector('[class*=coda]')).opacity})")
echo "$OUT" | j
CODA=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
v=d['eval'][-1] if d['eval'] else '{}'
try:
    o=json.loads(v) if isinstance(v,str) else v
    print(1 if o.get('coda') and o.get('coda')!='0' else 0)
except Exception: print(0)")
check "007 coda shown" "$CODA" ""

echo "=== 7. mobile 390 ==="
OUT=$(run --url "$BASE/" --out "$S/07-390.png" --w 390 --h 844 --dpr 2 --wait 9000 \
  --eval "JSON.stringify({w:innerWidth,h:innerHeight,docW:document.documentElement.scrollWidth})")
echo "$OUT" | j
MOB=$(echo "$OUT" | python -c "
import sys,json;d=json.load(sys.stdin)
v=d['eval'][-1] if d['eval'] else '{}'
try:
    o=json.loads(v) if isinstance(v,str) else v
    print(1 if o.get('docW',9999) <= o.get('w',0)+1 else 0)
except Exception: print(0)")
check "no horizontal overflow at 390px" "$MOB" ""

echo
echo "================ RESULT: $PASS passed, $FAIL failed ================"
[ "$FAIL" -eq 0 ] && echo "ALL ACCEPTANCE CHECKS PASSED" || echo "SOME CHECKS FAILED — see above"
exit 0
