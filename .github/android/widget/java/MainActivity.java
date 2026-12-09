package com.kairotec.app;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    keepShared(getIntent());
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    keepShared(intent);
  }

  /** "Compartilhar → Kairotec" em outro app: guarda o texto para a Kai ler (Preferences "shared"). */
  private void keepShared(Intent it) {
    try {
      if (it == null || !Intent.ACTION_SEND.equals(it.getAction())) return;
      String t = it.getStringExtra(Intent.EXTRA_TEXT), s = it.getStringExtra(Intent.EXTRA_SUBJECT);
      if (t == null || t.trim().isEmpty()) return;
      String all = (s != null && !s.trim().isEmpty() && !t.contains(s) ? s.trim() + " — " : "") + t.trim();
      getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).edit().putString("shared", all).apply();
    } catch (Exception ignored) { }
  }

  @Override
  public void onPause() {
    super.onPause();
    try { KaiWidget.refresh(this); KaiWidgetSmall.refresh(this); } catch (Exception ignored) { }
  }
}
