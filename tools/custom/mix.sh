# tools/custom/mix.sh <slug> <track> <start>
set -eo pipefail   # a failed mix must stop here, not make a phone copy of an old final
cd "$(dirname "$0")/../.."; V=shows/$1
.venv/Scripts/python.exe -m pipeline.mix --video $V/out/$1.mp4 --voice $V/voice.mp3 --timeline $V/out/timeline.json --words $V/words.json --music assets/music/$2 --music-start $3 --out $V/out/$1-final.mp4 2>&1 | tr -d '\n' | tail -c 170; echo
ffmpeg -v error -y -i $V/out/$1-final.mp4 -c:v libx264 -crf 24 -maxrate 3500k -bufsize 7000k -preset veryfast -c:a copy $V/out/$1-final-phone.mp4; ls -la $V/out/$1-final*.mp4 | awk '{print $5,$9}'
