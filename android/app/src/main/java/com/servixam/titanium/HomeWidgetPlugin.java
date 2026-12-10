package com.servixam.titanium;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente para el widget de inicio (F13.1).
 *
 * La web (que sí conoce el plan y las sesiones) calcula un snapshot JSON con
 * los siete días de la semana y lo manda aquí. El nativo no puede leer
 * IndexedDB, así que este plugin solo lo guarda y manda repintar el widget.
 */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null || snapshot.trim().isEmpty()) {
            call.reject("Falta el snapshot del widget");
            return;
        }

        getContext()
            .getSharedPreferences(HomeWidgetProvider.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(HomeWidgetProvider.KEY_SNAPSHOT, snapshot)
            .apply();

        HomeWidgetProvider.refrescarTodo(getContext());
        call.resolve();
    }
}
