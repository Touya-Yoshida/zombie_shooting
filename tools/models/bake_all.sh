#!/bin/sh
# 全モデルを焼き直す。使い方: sh bake_all.sh PYTHON 出力先
set -e; cd "$(dirname "$0")"
"$1" shrine.py "$2"; "$1" enemies.py "$2"; "$1" hand.py "$2"; "$1" beasts.py "$2"; "$1" heroes.py "$2"
