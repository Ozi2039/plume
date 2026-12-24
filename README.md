# Plume — French writing checker

A small static website to write in French, spot your mistakes, and fix them yourself.

- You type or paste a French text.
- The site sends it to OpenRouter model `deepseek/deepseek-v4.1-flash-1214`.
- It lists each mistake with its type, the exact extract, what is wrong, and the grammar rule. It never shows the corrected text, so you have to correct it yourself.
- A daily target of 100 words is tracked in your browser.

## API key

The OpenRouter API key is stored only in your browser (local storage on your device). It is sent only to OpenRouter when you click "Repérer mes erreurs". Use the "Clé API" button to add, replace, or delete it. Create a key at https://openrouter.ai/settings/keys.

## Local preview

```sh
python server.py
# open http://localhost:3000
```

## GitHub Pages

The site is in `docs/`. GitHub Pages serves that folder directly. No build step and no server are needed.
