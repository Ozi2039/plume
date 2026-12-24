package com.plume.french;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * Plume : enveloppe WebView autour du site statique embarque dans assets/www.
 *
 * Le clavier est configure sans prediction ni correction automatique.
 * Le champ utilise le type "mot de passe visible" (TYPE_TEXT_VARIATION_VISIBLE_PASSWORD) :
 * la plupart des claviers (Gboard, Samsung, SwiftKey) masquent alors la barre de
 * suggestions et desactivent l'autocorrection. La page HTML ajoute aussi
 * autocorrect="off", spellcheck="false", autocomplete="off".
 *
 * Le bouton "Verifier les mises a jour" de la page appelle PlumeAndroid.verifierMiseAJour() :
 * l'application lit version.json sur le site, telecharge le nouvel APK et lance l'installation.
 */
public class MainActivity extends Activity {

    private static final String ORIGINE = "https://plume.local";
    private static final String URL_VERSION = "https://ozi2039.github.io/plume/version.json";
    private static final String URL_APK = "https://ozi2039.github.io/plume/plume.apk";
    public static final String ACTION_STATUT_INSTALLATION = "com.plume.french.STATUT_INSTALLATION";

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

    /** Objet expose a la page sous le nom window.PlumeAndroid. */
    private class PontAndroid {
        @JavascriptInterface
        public void verifierMiseAJour() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    verifierMiseAJour();
                }
            });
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
        // Toujours lire la version des fichiers embarquee dans l'APK, jamais une ancienne copie en cache.
        reglages.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);
        webView.addJavascriptInterface(new PontAndroid(), "PlumeAndroid");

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
                        Map<String, String> entetes = new HashMap<>();
                        entetes.put("Cache-Control", "no-store");
                        return new WebResourceResponse(type, "utf-8", 200, "OK", entetes, flux);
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

    /* ---------- Mise a jour de l'application ---------- */

    private void toast(final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private int versionInstallee() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private String nomVersionInstallee() {
        try {
            return String.valueOf(getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
        } catch (Exception e) {
            return "?";
        }
    }

    private int lireVersionEnLigne() throws Exception {
        HttpURLConnection connexion = (HttpURLConnection) new URL(URL_VERSION).openConnection();
        connexion.setConnectTimeout(10000);
        connexion.setReadTimeout(10000);
        connexion.setRequestProperty("Cache-Control", "no-cache");
        try {
            int code = connexion.getResponseCode();
            if (code != 200) {
                throw new IOException("HTTP " + code);
            }
            InputStream flux = connexion.getInputStream();
            ByteArrayOutputStream tampon = new ByteArrayOutputStream();
            byte[] bloc = new byte[4096];
            int n;
            while ((n = flux.read(bloc)) != -1) {
                tampon.write(bloc, 0, n);
            }
            flux.close();
            return new JSONObject(tampon.toString("UTF-8")).getInt("versionCode");
        } finally {
            connexion.disconnect();
        }
    }

    private void verifierMiseAJour() {
        Toast.makeText(this, "Recherche d'une mise à jour…", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    final int distante = lireVersionEnLigne();
                    if (distante <= versionInstallee()) {
                        toast("Plume est à jour (version " + nomVersionInstallee() + ").");
                        return;
                    }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            preparerInstallation();
                        }
                    });
                } catch (Exception e) {
                    toast("Vérification impossible. Vérifiez votre connexion Internet.");
                }
            }
        }).start();
    }

    private void preparerInstallation() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this,
                    "Autorisez Plume à installer des applications, puis réessayez.",
                    Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception ignore) {
                // Reglage indisponible sur cet appareil.
            }
            return;
        }
        Toast.makeText(this, "Téléchargement de la mise à jour…", Toast.LENGTH_SHORT).show();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File fichier = new File(getCacheDir(), "plume-update.apk");
                    telechargerApk(fichier);
                    installerApk(fichier);
                } catch (Exception e) {
                    toast("La mise à jour a échoué. Réessayez plus tard.");
                }
            }
        }).start();
    }

    private void telechargerApk(File destination) throws Exception {
        HttpURLConnection connexion = (HttpURLConnection) new URL(URL_APK).openConnection();
        connexion.setConnectTimeout(15000);
        connexion.setReadTimeout(30000);
        connexion.setRequestProperty("Cache-Control", "no-cache");
        try {
            int code = connexion.getResponseCode();
            if (code != 200) {
                throw new IOException("HTTP " + code);
            }
            InputStream flux = connexion.getInputStream();
            FileOutputStream sortie = new FileOutputStream(destination);
            byte[] bloc = new byte[8192];
            int n;
            while ((n = flux.read(bloc)) != -1) {
                sortie.write(bloc, 0, n);
            }
            sortie.close();
            flux.close();
        } finally {
            connexion.disconnect();
        }
    }

    private void installerApk(File fichier) throws Exception {
        PackageInstaller gestion = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        int id = gestion.createSession(params);
        PackageInstaller.Session session = gestion.openSession(id);
        try {
            FileInputStream entree = new FileInputStream(fichier);
            OutputStream sortie = session.openWrite("plume.apk", 0, fichier.length());
            byte[] bloc = new byte[8192];
            int n;
            while ((n = entree.read(bloc)) != -1) {
                sortie.write(bloc, 0, n);
            }
            session.fsync(sortie);
            entree.close();
            sortie.close();
            Intent intention = new Intent(ACTION_STATUT_INSTALLATION).setPackage(getPackageName());
            PendingIntent attente = PendingIntent.getBroadcast(this, id, intention,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            session.commit(attente.getIntentSender());
            toast("Confirmez l'installation pour terminer la mise à jour.");
        } finally {
            session.close();
        }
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
