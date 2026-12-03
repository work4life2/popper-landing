#!/usr/bin/env python3
"""Generate site imagery via OpenRouter (through local proxy :9900).
Usage: OPENROUTER_API_KEY=... python3 tools/gen.py <name> <aspect> "<prompt>"
"""
import base64, json, os, re, sys, urllib.request

name, aspect, prompt = sys.argv[1], sys.argv[2], sys.argv[3]
model = os.environ.get("IMG_MODEL", "google/gemini-3-pro-image")
style = ("Cyberpunk, cinematic, high-end, ultra detailed, volumetric neon light, deep near-black background, "
         "dominant electric violet #8A2FFF with cyan #00F0FF and hot magenta accents. "
         "Absolutely no text, no letters, no words, no logos, no watermarks, no UI captions.")
body = {"model": model, "messages": [{"role": "user", "content": f"{prompt} {style}"}],
        "modalities": ["image", "text"], "image_config": {"aspect_ratio": aspect}}
req = urllib.request.Request("https://openrouter.ai/api/v1/chat/completions", data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}", "Content-Type": "application/json"})
opener = urllib.request.build_opener(urllib.request.ProxyHandler({"https": "http://127.0.0.1:9900"}))
data = json.load(opener.open(req, timeout=300))
url = data["choices"][0]["message"]["images"][0]["image_url"]["url"]
m = re.match(r"data:image/(\w+);base64,(.+)", url, re.S)
out = os.path.join(os.path.dirname(__file__), "..", "assets", "img", "raw", f"{name}.{m.group(1).replace('jpeg','jpg')}")
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, "wb").write(base64.b64decode(m.group(2)))
print("ok", out)
