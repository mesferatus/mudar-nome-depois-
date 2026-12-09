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

/** Widget da tela inicial: a Kai + as tarefas de hoje (lidas do que o app salvou em "CapacitorStorage"). */
public class KaiWidget extends AppWidgetProvider {
  @Override
  public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
    for (int id : ids) mgr.updateAppWidget(id, build(ctx));
  }

  static RemoteViews build(Context ctx) {
    RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kai_widget);
    String hello = "Oi! Eu sou a Kai", sub = "Abra o app para ver seu dia", list = "";
    try {
      SharedPreferences p = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
      String raw = p.getString("widget", null);
      if (raw != null) {
        JSONObject o = new JSONObject(raw);
        JSONArray items = o.optJSONArray("items");
        if (items != null) {
          // recalcula sozinho: "hoje" e a saudação mudam mesmo com o app fechado
          java.util.Calendar c = java.util.Calendar.getInstance();
          String today = String.format(java.util.Locale.US, "%04d-%02d-%02d", c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH));
          int h = c.get(java.util.Calendar.HOUR_OF_DAY);
          String name = o.optString("name", "");
          hello = (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + (name.isEmpty() ? "" : ", " + name) + "!";
          StringBuilder b = new StringBuilder(); int n = 0, late = 0;
          JSONArray evs = o.optJSONArray("events");
          if (evs != null) for (int i = 0; i < evs.length(); i++) { JSONObject e = evs.getJSONObject(i); if (today.equals(e.optString("d")) && n < 5) { b.append("◷  ").append(e.optString("s")).append("  ").append(e.optString("t")).append('\n'); n++; } }
          for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.getJSONObject(i); String d = it.optString("d");
            if (d.compareTo(today) <= 0) { if (d.compareTo(today) < 0) late++; if (n < 6) { b.append(d.compareTo(today) < 0 ? "⚠  " : "○  ").append(it.optString("t")).append('\n'); n++; } }
          }
          int total = 0; for (int i = 0; i < items.length(); i++) if (items.getJSONObject(i).optString("d").compareTo(today) <= 0) total++;
          sub = total > 0 ? total + " para hoje" + (late > 0 ? " · " + late + " atrasada" + (late > 1 ? "s" : "") : "") : "Dia livre ✿";
          list = b.length() > 0 ? b.toString().trim() : "Nada para hoje ✿";
        } else {
          hello = o.optString("hello", hello);
          sub = o.optString("sub", sub);
          JSONArray t = o.optJSONArray("tasks");
          StringBuilder b = new StringBuilder();
          if (t != null) for (int i = 0; i < t.length() && i < 5; i++) b.append("○  ").append(t.getString(i)).append('\n');
          list = b.length() > 0 ? b.toString().trim() : "Nada para hoje ✿";
        }
      }
    } catch (Exception ignored) { }
    v.setTextViewText(R.id.kw_hello, hello);
    v.setTextViewText(R.id.kw_sub, sub);
    v.setTextViewText(R.id.kw_list, list);
    Intent open = new Intent(ctx, MainActivity.class);
    PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    v.setOnClickPendingIntent(R.id.kw_root, pi);
    return v;
  }

  /** Chamado pelo app para redesenhar o widget com os dados novos. */
  public static void refresh(Context ctx) {
    AppWidgetManager m = AppWidgetManager.getInstance(ctx);
    int[] ids = m.getAppWidgetIds(new ComponentName(ctx, KaiWidget.class));
    for (int id : ids) m.updateAppWidget(id, build(ctx));
  }
}
