package com.kairotec.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget pequeno (2x1): só a próxima entrega e quando vence. */
public class KaiWidgetSmall extends AppWidgetProvider {
  @Override
  public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
    for (int id : ids) mgr.updateAppWidget(id, build(ctx));
  }

  static RemoteViews build(Context ctx) {
    RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kai_widget_small);
    String title = "Nada pendente ✿", when = "Kairotec";
    try {
      SharedPreferences p = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
      String raw = p.getString("widget", null);
      if (raw != null) {
        JSONArray items = new JSONObject(raw).optJSONArray("items");
        java.util.Calendar c = java.util.Calendar.getInstance();
        String today = String.format(java.util.Locale.US, "%04d-%02d-%02d", c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH));
        String best = null, bestD = null;
        if (items != null) for (int i = 0; i < items.length(); i++) {
          JSONObject it = items.getJSONObject(i); String d = it.optString("d", "");
          if (!d.isEmpty() && (bestD == null || d.compareTo(bestD) < 0)) { bestD = d; best = it.optString("t"); }
        }
        if (best != null) {
          title = best;
          int diff = (int) Math.round((java.sql.Date.valueOf(bestD).getTime() - java.sql.Date.valueOf(today).getTime()) / 86400000.0);
          when = diff < 0 ? "⚠ atrasada " + (-diff) + "d" : diff == 0 ? "◷ vence hoje" : diff == 1 ? "◷ amanhã" : "◷ em " + diff + " dias";
        }
      }
    } catch (Exception ignored) { }
    v.setTextViewText(R.id.kws_title, title);
    v.setTextViewText(R.id.kws_when, when);
    Intent open = new Intent(ctx, MainActivity.class);
    v.setOnClickPendingIntent(R.id.kws_root, PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    return v;
  }

  public static void refresh(Context ctx) {
    AppWidgetManager m = AppWidgetManager.getInstance(ctx);
    int[] ids = m.getAppWidgetIds(new ComponentName(ctx, KaiWidgetSmall.class));
    for (int id : ids) m.updateAppWidget(id, build(ctx));
  }
}
