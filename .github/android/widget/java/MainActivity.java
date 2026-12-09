package com.kairotec.app;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onPause() {
    super.onPause();
    try { KaiWidget.refresh(this); } catch (Exception ignored) { }
  }
}
