# Plume — French writing checker

A small static website to write in French, spot your mistakes, and fix them yourself.

- You type or paste a French text.
- The site sends it to OpenRouter model `deepseek/deepseek-v4.1-flash-1214`.
- It lists each mistake with its type, the exact extract, what is wrong, and the grammar rule. It never shows the corrected text, so you have to correct it yourself.
- You edit your text in the same field, then click "Repérer mes erreurs" again. The model checks the new version and lists what is still wrong (or any new mistake).
- A daily target of 100 words is tracked in your browser. Correcting a text you already checked does not add its words again.

## API key

The OpenRouter API key is stored only in your browser (local storage on your device). It is sent only to OpenRouter when you click "Repérer mes erreurs". Use the "Clé API" button to add, replace, or delete it. Create a key at https://openrouter.ai/settings/keys.

## Android app

An Android app wraps the same site in a WebView. It disables keyboard suggestions and autocorrect, and keeps the key on the phone.

- Download: https://ozi2039.github.io/plume/plume.apk
- Sources: `android-app/`
- Build: GitHub Actions workflow `.github/workflows/android.yml` runs `bash android-app/build.sh` and publishes `docs/plume.apk`.
- Local build: `JAVA_HOME=<jdk17> ANDROID_SDK_ROOT=<sdk with platforms/android-34 and build-tools/34.0.0> bash android-app/build.sh`

## Local web preview

```sh
python server.py
# open http://localhost:3000
```

## GitHub Pages

The site is in `docs/`. GitHub Pages serves that folder directly. No build step and no server are needed.
