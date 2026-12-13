#!/usr/bin/env bash
# Assemble captured frames into an MP4 suitable for WeChat Moments.
#   bash tools/make-video.sh <frameDir> <outName> [fps]
set -euo pipefail
cd "$(dirname "$0")/.." || exit 1

DIR="${1:-.shots/film-q65}"
OUT="${2:-.shots/absurd-goods-promo}"
FPS="${3:-30}"
FF="tools/_video/node_modules/ffmpeg-static/ffmpeg.exe"

if [ ! -x "$FF" ] && [ ! -f "$FF" ]; then echo "ffmpeg missing at $FF"; exit 1; fi
if [ ! -d "$DIR" ]; then echo "frame dir missing: $DIR"; exit 1; fi

N=$(ls "$DIR"/*.jpg 2>/dev/null | wc -l)
echo "frames: $N  source-dir: $DIR  fps: $FPS"

# Master: high quality, yuv420p for universal player support, faststart for web.
"$FF" -y -hide_banner -loglevel error \
  -framerate "$FPS" -i "$DIR/f%05d.jpg" \
  -vf "scale=in_range=full:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf 18 -profile:v high -level 4.1 \
  -movflags +faststart -an \
  "${OUT}.mp4"

# WeChat-friendly: 720p long edge, smaller file, still crisp on a phone.
"$FF" -y -hide_banner -loglevel error \
  -framerate "$FPS" -i "$DIR/f%05d.jpg" \
  -vf "scale=1280:-2:flags=lanczos,scale=in_range=full:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf 23 -profile:v high -level 4.1 \
  -movflags +faststart -an \
  "${OUT}-wechat.mp4"

ls -la "${OUT}.mp4" "${OUT}-wechat.mp4"
echo
echo "master : $(pwd)/${OUT}.mp4"
echo "wechat : $(pwd)/${OUT}-wechat.mp4"
