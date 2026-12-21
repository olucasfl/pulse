#!/usr/bin/env python3
"""Junta os PNGs de .data/fav-*.png em src/app/favicon.ico (passo final de make-icons.cjs)."""
import os
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
imgs = [Image.open(os.path.join(root, ".data", f"fav-{s}.png")).convert("RGBA") for s in (16, 32, 48)]
imgs[2].save(os.path.join(root, "src/app/favicon.ico"), format="ICO", sizes=[(16, 16), (32, 32), (48, 48)], append_images=imgs[:2])
print("favicon.ico ok")
