package rw.scolaria.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

/** ScolarIA : l'application affiche le site directement, sans passer par Chrome. */
public class MainActivity extends Activity {
  private static final String HOST = "scolaria-rw.vercel.app";
  private static final String HOME = "https://" + HOST + "/dashboard";
  private static final int FILE_REQUEST = 1;
  private WebView web;
  private ValueCallback<Uri[]> fileCallback;

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setVisibility(View.INVISIBLE); // l'écran de démarrage (logo) reste visible jusqu'à la première page
    setContentView(web);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); // lecture auto des flashcards
    s.setUserAgentString(s.getUserAgentString() + " ScolarIAApp/2");
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_AUTHENTICATION)) {
      // verrouillage par empreinte (WebAuthn) dans l'application
      WebSettingsCompat.setWebAuthenticationSupport(s, WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_APP);
    }
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
        Uri uri = req.getUrl();
        String scheme = uri.getScheme();
        if ("http".equals(scheme) || "https".equals(scheme)) return false; // site et paiement : dans l'appli
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } // tel:, mailto:, applis Mobile Money…
        catch (ActivityNotFoundException ignored) { }
        return true;
      }
      @Override
      public void onPageFinished(WebView view, String url) {
        view.setVisibility(View.VISIBLE);
        CookieManager.getInstance().flush(); // reste connecté après fermeture
      }
      @Override
      public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
        if (req.isForMainFrame()) view.loadUrl("file:///android_asset/offline.html");
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = cb;
        try { startActivityForResult(params.createIntent(), FILE_REQUEST); }
        catch (ActivityNotFoundException e) { fileCallback = null; cb.onReceiveValue(null); }
        return true;
      }
    });

    if (state != null) web.restoreState(state);
    else web.loadUrl(urlFrom(getIntent()));
  }

  private String urlFrom(Intent intent) {
    Uri data = intent != null ? intent.getData() : null;
    if (data != null && HOST.equals(data.getHost())) return data.toString();
    return HOME;
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    if (intent.getData() != null) web.loadUrl(urlFrom(intent));
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    if (requestCode == FILE_REQUEST && fileCallback != null) {
      fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
      fileCallback = null;
      return;
    }
    super.onActivityResult(requestCode, resultCode, data);
  }

  @Override
  protected void onSaveInstanceState(Bundle out) {
    super.onSaveInstanceState(out);
    web.saveState(out);
  }

  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }

  @Override
  protected void onPause() {
    super.onPause();
    CookieManager.getInstance().flush();
  }
}
