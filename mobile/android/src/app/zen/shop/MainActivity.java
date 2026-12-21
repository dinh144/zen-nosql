package app.zen.shop;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** Shows the zen site. Only zen and Stripe's checkout open inside the app; every other link opens in the browser. */
public final class MainActivity extends Activity {
  private static final Uri HOME = Uri.parse("https://52.74.10.31.sslip.io/?lang=vi");
  private static final int PICK_PHOTO = 1;
  private WebView web;
  private View offline;
  private ProgressBar progress;
  private ValueCallback<Uri[]> photo;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    FrameLayout root = new FrameLayout(this);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.page));
    root.addView(web);
    progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    root.addView(progress, new FrameLayout.LayoutParams(-1, dp(4), Gravity.TOP));
    root.addView(offline = offlineView());
    root.setBackgroundColor(getColor(R.color.page));
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 30) {
      root.setOnApplyWindowInsetsListener((view, all) -> {
        Insets bars = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
        return WindowInsets.CONSUMED;
      });
      registerBack();
    }

    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if ("https".equals(uri.getScheme()) && (HOME.getHost().equals(uri.getHost()) || "checkout.stripe.com".equals(uri.getHost()))) return false;
        if (request.isForMainFrame() && "https".equals(uri.getScheme())) open(new Intent(Intent.ACTION_VIEW, uri));
        return request.isForMainFrame();
      }
      @Override public void onPageStarted(WebView view, String url, Bitmap icon) { progress.setVisibility(View.VISIBLE); }
      @Override public void onPageFinished(WebView view, String url) { progress.setVisibility(View.GONE); }
      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView view, int value) { progress.setProgress(value); }
      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (photo != null) photo.onReceiveValue(null);
        photo = callback;
        try {
          startActivityForResult(params.createIntent(), PICK_PHOTO);
          return true;
        } catch (ActivityNotFoundException error) {
          photo = null;
          return false;
        }
      }
    });
    if (state == null || web.restoreState(state) == null) web.loadUrl(HOME.toString());
  }

  private void registerBack() {
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
  }

  private void goBack() { if (web.canGoBack()) web.goBack(); else finish(); }
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { goBack(); }

  private View offlineView() {
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setGravity(Gravity.CENTER);
    box.setBackgroundColor(getColor(R.color.page));
    TextView text = new TextView(this);
    text.setText("Chưa kết nối được với zen. Kiểm tra mạng rồi thử lại.");
    text.setTextSize(18);
    text.setGravity(Gravity.CENTER);
    text.setPadding(dp(32), 0, dp(32), dp(16));
    Button retry = new Button(this);
    retry.setText("Thử lại");
    retry.setOnClickListener(view -> { box.setVisibility(View.GONE); web.reload(); });
    box.addView(text);
    box.addView(retry, new LinearLayout.LayoutParams(-2, dp(48)));
    box.setVisibility(View.GONE);
    return box;
  }

  private void open(Intent intent) { try { startActivity(intent); } catch (ActivityNotFoundException ignored) { } }
  private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

  @Override protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request != PICK_PHOTO || photo == null) return;
    photo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
    photo = null;
  }
  @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
