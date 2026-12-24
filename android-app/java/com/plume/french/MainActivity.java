package com.plume.french;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Plume : enveloppe WebView autour du site statique embarque dans assets/www.
 *
 * Le clavier est configure sans prediction ni correction automatique.
 * Le champ utilise le type "mot de passe visible" (TYPE_TEXT_VARIATION_VISIBLE_PASSWORD) :
 * la plupart des claviers (Gboard, Samsung, SwiftKey) masquent alors la barre de
 * suggestions et desactivent l'autocorrection. La page HTML ajoute aussi
 * autocorrect="off", spellcheck="false", autocomplete="off".
 */
public class MainActivity extends Activity {

    private static final String ORIGINE = "https://plume.local";

    private WebView webView;

    /** WebView qui demande au clavier d'ignorer les suggestions et l'autocorrection. */
    private static class SansSuggestionWebView extends WebView {
        SansSuggestionWebView(Context context) {
            super(context);
        }

        @Override
        public InputConnection onCreateInputConnection(EditorInfo outAttrs) {
            InputConnection ic = super.onCreateInputConnection(outAttrs);
            if (outAttrs != null) {
                // Garde le retour a la ligne (zone de texte) et la majuscule en debut de phrase.
                int drapeaux = outAttrs.inputType & (InputType.TYPE_TEXT_FLAG_MULTI_LINE
                        | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
                // Type "mot de passe visible" : pas de masquage, mais les claviers
                // cachent la barre de suggestions et coupent l'autocorrection.
                outAttrs.inputType = InputType.TYPE_CLASS_TEXT
                        | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                        | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                        | drapeaux;
                outAttrs.imeOptions |= EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING;
            }
            return ic;
        }
    }

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new SansSuggestionWebView(this);
        webView.setBackgroundColor(Color.rgb(244, 238, 226));
        // Empeche le service de remplissage automatique d'Android de proposer des mots.
        webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);

        WebSettings reglages = webView.getSettings();
        reglages.setJavaScriptEnabled(true);
        reglages.setDomStorageEnabled(true);
        reglages.setDatabaseEnabled(true);
        reglages.setAllowFileAccess(false);
        reglages.setAllowContentAccess(false);
        reglages.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String base = uri.getScheme() + "://" + uri.getHost();
                if (ORIGINE.equals(base)) {
                    String chemin = uri.getPath();
                    if (chemin == null || chemin.equals("/")) {
                        chemin = "/index.html";
                    }
                    String nom = chemin.substring(1);
                    if (nom.contains("..")) {
                        return reponseVide(404, "Not Found");
                    }
                    try {
                        InputStream flux = getAssets().open("www/" + nom);
                        String type;
                        if (nom.endsWith(".html")) {
                            type = "text/html";
                        } else if (nom.endsWith(".css")) {
                            type = "text/css";
                        } else if (nom.endsWith(".js")) {
                            type = "application/javascript";
                        } else if (nom.endsWith(".png")) {
                            type = "image/png";
                        } else if (nom.endsWith(".svg")) {
                            type = "image/svg+xml";
                        } else {
                            type = "application/octet-stream";
                        }
                        return new WebResourceResponse(type, "utf-8", 200, "OK", null, flux);
                    } catch (IOException e) {
                        return reponseVide(404, "Not Found");
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String base = uri.getScheme() + "://" + uri.getHost();
                if (ORIGINE.equals(base)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignore) {
                    // Aucun navigateur disponible : on reste dans l'application.
                }
                return true;
            }
        });

        setContentView(webView);
        webView.loadUrl(ORIGINE + "/index.html");
    }

    private static WebResourceResponse reponseVide(int code, String raison) {
        return new WebResourceResponse(
                "text/plain", "utf-8", code, raison, null, new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
