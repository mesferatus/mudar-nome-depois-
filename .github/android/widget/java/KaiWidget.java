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
        hello = o.optString("hello", hello);
        sub = o.optString("sub", sub);
        JSONArray t = o.optJSONArray("tasks");
        StringBuilder b = new StringBuilder();
        if (t != null) for (int i = 0; i < t.length() && i < 5; i++) b.append("○  ").append(t.getString(i)).append('\n');
        list = b.length() > 0 ? b.toString().trim() : "Nada para hoje ✿";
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
