package com.servixam.titanium;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/**
 * Widget de inicio con la sesión de hoy (F13.1).
 *
 * El widget no puede leer IndexedDB, así que la web calcula un snapshot JSON
 * con el plan y las sesiones y lo guarda en SharedPreferences. El snapshot
 * incluye los SIETE días de la semana a propósito: a medianoche el widget
 * cambia de día solo, aunque la app esté cerrada, sin esperar a que la web
 * vuelva a abrirse.
 *
 * Las fechas del snapshot son LOCALES (YYYY-MM-DD). Usar UTC haría que, en
 * España, a las 00:30 el widget siguiera enseñando el entreno del día anterior.
 */
public class HomeWidgetProvider extends AppWidgetProvider {

    /** Preferencias donde la web deja el snapshot (mismas que usa el plugin). */
    public static final String PREFS = "fortixam_home_widget";
    public static final String KEY_SNAPSHOT = "snapshot";
    /** Alarma diaria que repinta el widget al cambiar de día. */
    public static final String ACTION_MEDIANOCHE = "com.servixam.titanium.WIDGET_MEDIANOCHE";

    private static final String RUTA_WIDGET = "fortixam://workout/hoy";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        render(context, appWidgetManager, appWidgetIds);
        programarMedianoche(context);
    }

    @Override
    public void onEnabled(Context context) {
        super.onEnabled(context);
        programarMedianoche(context);
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        cancelarMedianoche(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);

        String accion = intent != null ? intent.getAction() : null;
        if (ACTION_MEDIANOCHE.equals(accion)
            || Intent.ACTION_BOOT_COMPLETED.equals(accion)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(accion)) {
            refrescarTodo(context);
            programarMedianoche(context);
        }
    }

    /** Repinta todos los widgets colocados (lo llama también el plugin web). */
    static void refrescarTodo(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, HomeWidgetProvider.class));
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) {
            return;
        }

        String snapshot = leerSnapshot(context);
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.fortixam_widget);
            pintar(context, views, snapshot);
            manager.updateAppWidget(id, views);
        }
    }

    private static String leerSnapshot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return prefs.getString(KEY_SNAPSHOT, null);
    }

    private static void pintar(Context context, RemoteViews views, String snapshotCrudo) {
        // Valores por defecto: sin snapshot el widget invita a abrir la app.
        String titulo = context.getString(R.string.widget_elige_plan);
        String detalle = context.getString(R.string.widget_sin_plan_detalle);
        boolean hecho = false;
        boolean descanso = true;
        int racha = 0;
        JSONArray dias = new JSONArray();

        try {
            if (snapshotCrudo != null && !snapshotCrudo.trim().isEmpty()) {
                JSONObject snapshot = new JSONObject(snapshotCrudo);

                // La racha se muestra también sin plan: es del usuario, no del
                // plan elegido y no debe desaparecer al quitar el plan.
                racha = snapshot.optInt("racha", 0);

                // `optString("planId", null)` devuelve la cadena "null" cuando el
                // valor es JSONObject.NULL; por eso se comprueba con isNull.
                if (!snapshot.isNull("planId")) {
                    JSONObject semana = snapshot.optJSONObject("semana");
                    JSONObject dia = semana != null
                        ? semana.optJSONObject(String.valueOf(diaSemanaIso()))
                        : null;

                    if (dia != null) {
                        titulo = dia.optString("titulo", titulo);
                        detalle = dia.optString("detalle", detalle);
                        descanso = dia.optBoolean("descanso", true);
                        dias = dia.optJSONArray("dias");
                    }

                    JSONArray completadoDias = snapshot.optJSONArray("completadoDias");
                    String completadoFecha = snapshot.isNull("completadoFecha")
                        ? null
                        : snapshot.optString("completadoFecha", null);

                    // «Hecho hoy» solo tiene sentido en día de entreno y si el
                    // snapshot se hizo hoy: si es de ayer, la fecha no coincide.
                    if (!descanso
                        && completadoFecha != null
                        && completadoFecha.equals(fechaLocalHoy())
                        && contieneAlgunDia(completadoDias, dias)) {
                        hecho = true;
                    }
                }
            }
        } catch (Exception e) {
            // Snapshot corrupto o de una versión futura: mejor el estado por
            // defecto que un widget en blanco o un crash del launcher.
            titulo = context.getString(R.string.widget_elige_plan);
            detalle = context.getString(R.string.widget_sin_plan_detalle);
            hecho = false;
            racha = 0;
        }

        views.setTextViewText(R.id.widget_titulo, titulo);
        views.setTextViewText(R.id.widget_detalle, detalle);
        views.setViewVisibility(R.id.widget_hecho, hecho ? View.VISIBLE : View.GONE);

        String textoRacha = racha > 0
            ? context.getResources().getQuantityString(R.plurals.widget_racha, racha, racha)
            : context.getString(R.string.widget_racha_cero);
        views.setTextViewText(R.id.widget_racha, textoRacha);

        // Toda la tarjeta abre /workout/hoy; Capacitor lo entrega como appUrlOpen.
        Intent abrir = new Intent(Intent.ACTION_VIEW, Uri.parse(RUTA_WIDGET), context, MainActivity.class);
        abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(
            context,
            0,
            abrir,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_raiz, pending);
    }

    /** Día ISO de hoy: lunes=1 … domingo=7 (Calendar da domingo=1). */
    private static int diaSemanaIso() {
        int js = Calendar.getInstance().get(Calendar.DAY_OF_WEEK);
        return js == Calendar.SUNDAY ? 7 : js - 1;
    }

    /** Fecha local de hoy en YYYY-MM-DD (nunca en UTC). */
    private static String fechaLocalHoy() {
        Calendar ahora = Calendar.getInstance();
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            ahora.get(Calendar.YEAR),
            ahora.get(Calendar.MONTH) + 1,
            ahora.get(Calendar.DAY_OF_MONTH)
        );
    }

    /** ¿La lista de completados incluye alguno de los días de hoy? */
    private static boolean contieneAlgunDia(JSONArray completados, JSONArray dias) {
        if (completados == null || dias == null) {
            return false;
        }
        for (int i = 0; i < completados.length(); i += 1) {
            for (int j = 0; j < dias.length(); j += 1) {
                if (completados.optInt(i, Integer.MIN_VALUE)
                    == dias.optInt(j, Integer.MAX_VALUE)) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Programa el repintado para mañana a las 00:02. */
    private static void programarMedianoche(Context context) {
        AlarmManager alarmas = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmas == null) {
            return;
        }

        Calendar manana = Calendar.getInstance();
        manana.add(Calendar.DAY_OF_YEAR, 1);
        manana.set(Calendar.HOUR_OF_DAY, 0);
        manana.set(Calendar.MINUTE, 2);
        manana.set(Calendar.SECOND, 0);
        manana.set(Calendar.MILLISECOND, 0);

        // minSdk 24: setAndAllowWhileIdle existe desde API 23, no hace falta rama.
        alarmas.setAndAllowWhileIdle(
            AlarmManager.RTC_WAKEUP,
            manana.getTimeInMillis(),
            pendingMedianoche(context)
        );
    }

    private static void cancelarMedianoche(Context context) {
        AlarmManager alarmas = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmas != null) {
            alarmas.cancel(pendingMedianoche(context));
        }
    }

    private static PendingIntent pendingMedianoche(Context context) {
        Intent intent = new Intent(context, HomeWidgetProvider.class);
        intent.setAction(ACTION_MEDIANOCHE);
        return PendingIntent.getBroadcast(
            context,
            1,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
